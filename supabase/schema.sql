-- Donguri database schema
-- Run this in the Supabase SQL editor (Project → SQL Editor → New query).
-- Safe to re-run: every statement is idempotent.

-- 1. Profiles -----------------------------------------------------------
-- Public-facing user data, kept separate from `auth.users` (which Supabase
-- manages and you should not modify directly). One row per authenticated
-- user, created automatically on sign-up via the trigger below.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Users can read and update their own profile. Nobody can change their own
-- role through this policy — role changes are restricted below.
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- A trigger (not the policy above) blocks a user from granting themselves
-- admin — see `prevent_role_self_update` below.

-- Admins can view every profile (e.g. for an admin user-management screen).
drop policy if exists "Admins can view all profiles" on public.profiles;
create policy "Admins can view all profiles"
  on public.profiles for select
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin'
    )
  );

-- 2. Auto-create a profile whenever a new user signs up ------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    new.raw_user_meta_data ->> 'full_name'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 3. Keep `updated_at` current --------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 4. Prevent users from promoting themselves to admin ---------------------
-- RLS lets a user update their own row (for name changes, etc.), so this
-- trigger silently blocks role changes made through the normal API. Role
-- changes made from the SQL editor (running as the postgres role) are
-- unaffected.

create or replace function public.prevent_role_self_update()
returns trigger
language plpgsql
as $$
begin
  if new.role is distinct from old.role and auth.role() = 'authenticated' then
    new.role := old.role;
  end if;
  return new;
end;
$$;

drop trigger if exists prevent_role_self_update on public.profiles;
create trigger prevent_role_self_update
  before update on public.profiles
  for each row execute function public.prevent_role_self_update();

-- 5. Promote a user to admin ----------------------------------------------
-- New accounts always start as 'user' (see the trigger above) — there is no
-- public sign-up path to admin. Promote someone manually, after they've
-- signed up, by running:
--
--   update public.profiles set role = 'admin' where email = 'someone@example.com';

-- 6. Courses --------------------------------------------------------------
-- The top-level catalog: each course is one language pair (e.g. English for
-- Japanese speakers, Cantonese for English speakers). A user explicitly
-- enrolls in a course before its language decks/practice become reachable — see
-- `course_enrollments` below. Free for now; a paid tier can be added later
-- without restructuring, since enrollment is already its own table/action.

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  target_language text not null,
  source_language text not null,
  description text,
  position integer not null,
  created_at timestamptz not null default now()
);

alter table public.courses enable row level security;

drop policy if exists "Authenticated users can view courses" on public.courses;
create policy "Authenticated users can view courses"
  on public.courses for select
  using (auth.role() = 'authenticated');

-- 7. Learning content: language decks and words -----------------------------------
-- Shared content, not user-owned, scoped to a course. `path` is 'vocab' or
-- 'grammar' — only 'vocab' has content so far. `term` is the word in the
-- language being learned, `translation` is its meaning in the learner's
-- base language, and `romanization` is an optional pronunciation aid (e.g.
-- Jyutping for Cantonese) — null for languages that don't need one.

create table if not exists public.language_decks (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  path text not null check (path in ('vocab', 'grammar')),
  title text not null,
  position integer not null,
  created_at timestamptz not null default now(),
  unique (course_id, path, position)
);

alter table public.language_decks enable row level security;

drop policy if exists "Authenticated users can view language decks" on public.language_decks;
create policy "Authenticated users can view language decks"
  on public.language_decks for select
  using (auth.role() = 'authenticated');

create table if not exists public.words (
  id uuid primary key default gen_random_uuid(),
  language_deck_id uuid not null references public.language_decks (id) on delete cascade,
  term text not null,
  translation text not null,
  romanization text,
  example_sentence text,
  position integer not null,
  created_at timestamptz not null default now(),
  unique (language_deck_id, position)
);

alter table public.words enable row level security;

drop policy if exists "Authenticated users can view words" on public.words;
create policy "Authenticated users can view words"
  on public.words for select
  using (auth.role() = 'authenticated');

-- 8. Per-user word progress (weighted spaced repetition) -------------------
-- One row per user per word, created the moment a word is first introduced.
-- `box` (1-5) is a mastery level, not a schedule: every not-yet-mastered word
-- is always eligible for review, but lower boxes (new words, or words just
-- answered wrong) are weighted to appear far more often than higher boxes
-- (answered correctly again and again) — see `weightForBox` in `lib/srs.ts`.
-- Wrong answers always reset a word to box 1; box 5 retires it as 'known'.

create table if not exists public.user_word_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  word_id uuid not null references public.words (id) on delete cascade,
  status text not null default 'learning' check (status in ('learning', 'known')),
  box integer not null default 1 check (box between 1 and 5),
  correct_count integer not null default 0,
  incorrect_count integer not null default 0,
  skipped boolean not null default false,
  introduced_at timestamptz not null default now(),
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, word_id)
);

alter table public.user_word_progress enable row level security;

drop policy if exists "Users can view own word progress" on public.user_word_progress;
create policy "Users can view own word progress"
  on public.user_word_progress for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own word progress" on public.user_word_progress;
create policy "Users can insert own word progress"
  on public.user_word_progress for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own word progress" on public.user_word_progress;
create policy "Users can update own word progress"
  on public.user_word_progress for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop trigger if exists set_user_word_progress_updated_at on public.user_word_progress;
create trigger set_user_word_progress_updated_at
  before update on public.user_word_progress
  for each row execute function public.set_updated_at();

-- 9. Course enrollments -----------------------------------------------------
-- "Signing up" for a course. A user can be enrolled in several at once;
-- each course's language decks/practice are only reachable once enrolled. Streaks
-- are tracked per enrollment, not per user — each course is its own
-- independent track, so "practiced today" means "practiced in this course."

create table if not exists public.course_enrollments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  enrolled_at timestamptz not null default now(),
  current_streak integer not null default 0,
  longest_streak integer not null default 0,
  last_activity_date date,
  unique (user_id, course_id)
);

alter table public.course_enrollments enable row level security;

drop policy if exists "Users can view own enrollments" on public.course_enrollments;
create policy "Users can view own enrollments"
  on public.course_enrollments for select
  using (auth.uid() = user_id);

drop policy if exists "Users can create own enrollments" on public.course_enrollments;
create policy "Users can create own enrollments"
  on public.course_enrollments for insert
  with check (auth.uid() = user_id);

-- Safety net: enrollment didn't exist before courses did, so anyone who
-- already has practice progress is auto-enrolled in the course that
-- progress belongs to — a no-op on a fresh database, since no progress
-- rows exist yet.
insert into public.course_enrollments (user_id, course_id)
select distinct uwp.user_id, l.course_id
from public.user_word_progress uwp
join public.words w on w.id = uwp.word_id
join public.language_decks l on l.id = w.language_deck_id
on conflict (user_id, course_id) do nothing;

-- 10. Course catalog seed data ----------------------------------------------

insert into public.courses (slug, title, target_language, source_language, description, position) values
  ('en-for-ja', 'English for Japanese Speakers', 'en', 'ja', 'Build real English vocabulary and grammar, explained for Japanese speakers.', 1),
  ('yue-for-en', 'Cantonese for English Speakers', 'yue', 'en', 'Learn everyday Cantonese vocabulary and grammar, explained for English speakers.', 2)
on conflict (slug) do nothing;

-- 11. English vocabulary seed data ------------------------------------------
-- Idempotent: looked up by (course, path, position) / (language deck, position) so
-- this is safe to re-run and needs no hardcoded UUIDs.

insert into public.language_decks (course_id, path, title, position)
select c.id, 'vocab', l.title, l.position
from public.courses c
cross join (values
  ('Everyday Basics', 1),
  ('Around Town', 2),
  ('Daily Life', 3)
) as l(title, position)
where c.slug = 'en-for-ja'
on conflict (course_id, path, position) do nothing;

insert into public.words (language_deck_id, term, translation, example_sentence, position)
select l.id, w.term, w.translation, w.example_sentence, w.position
from public.language_decks l
join public.courses c on c.id = l.course_id
cross join (values
  ('hello', 'こんにちは', 'Hello, nice to meet you.', 1),
  ('thank you', 'ありがとう', 'Thank you so much for your help.', 2),
  ('please', 'お願いします', 'One coffee, please.', 3),
  ('yes', 'はい', 'Yes, that is correct.', 4),
  ('no', 'いいえ', 'No, thank you.', 5),
  ('sorry', 'すみません', 'Sorry, I am late.', 6),
  ('goodbye', 'さようなら', 'Goodbye, see you tomorrow.', 7),
  ('friend', '友達', 'She is my best friend.', 8),
  ('family', '家族', 'I am going to visit my family.', 9),
  ('name', '名前', 'What is your name?', 10)
) as w(term, translation, example_sentence, position)
where c.slug = 'en-for-ja' and l.path = 'vocab' and l.position = 1
on conflict (language_deck_id, position) do nothing;

insert into public.words (language_deck_id, term, translation, example_sentence, position)
select l.id, w.term, w.translation, w.example_sentence, w.position
from public.language_decks l
join public.courses c on c.id = l.course_id
cross join (values
  ('station', '駅', 'The station is near my house.', 1),
  ('restaurant', 'レストラン', 'Let''s eat at that restaurant.', 2),
  ('hospital', '病院', 'The hospital is open 24 hours.', 3),
  ('school', '学校', 'My children go to school by bus.', 4),
  ('store', 'お店', 'This store sells fresh vegetables.', 5),
  ('money', 'お金', 'I don''t have much money today.', 6),
  ('ticket', '切符', 'I bought a ticket for the train.', 7),
  ('bus', 'バス', 'The bus arrives every ten minutes.', 8),
  ('train', '電車', 'I take the train to work.', 9),
  ('taxi', 'タクシー', 'We took a taxi to the airport.', 10)
) as w(term, translation, example_sentence, position)
where c.slug = 'en-for-ja' and l.path = 'vocab' and l.position = 2
on conflict (language_deck_id, position) do nothing;

insert into public.words (language_deck_id, term, translation, example_sentence, position)
select l.id, w.term, w.translation, w.example_sentence, w.position
from public.language_decks l
join public.courses c on c.id = l.course_id
cross join (values
  ('morning', '朝', 'I drink coffee every morning.', 1),
  ('night', '夜', 'It gets dark early at night.', 2),
  ('water', '水', 'Can I have a glass of water?', 3),
  ('food', '食べ物', 'This food is delicious.', 4),
  ('work', '仕事', 'I have a lot of work today.', 5),
  ('home', '家', 'I want to go home now.', 6),
  ('book', '本', 'She is reading a new book.', 7),
  ('phone', '電話', 'My phone battery is low.', 8),
  ('weather', '天気', 'The weather is nice today.', 9),
  ('time', '時間', 'What time is it now?', 10)
) as w(term, translation, example_sentence, position)
where c.slug = 'en-for-ja' and l.path = 'vocab' and l.position = 3
on conflict (language_deck_id, position) do nothing;

-- 12. Cantonese seed data ---------------------------------------------------
-- A first language deck mirroring the English course's "Everyday Basics" concepts,
-- with Jyutping romanization. Matches "a few words" scope — one language deck, not
-- a full curriculum.

insert into public.language_decks (course_id, path, title, position)
select id, 'vocab', 'Everyday Basics', 1
from public.courses
where slug = 'yue-for-en'
on conflict (course_id, path, position) do nothing;

insert into public.words (language_deck_id, term, translation, romanization, example_sentence, position)
select l.id, w.term, w.translation, w.romanization, w.example_sentence, w.position
from public.language_decks l
join public.courses c on c.id = l.course_id
cross join (values
  ('你好', 'hello', 'nei5 hou2', '你好，你好嗎？', 1),
  ('多謝', 'thank you', 'do1 ze6', '多謝你嘅禮物。', 2),
  ('唔該', 'please / excuse me', 'm4 goi1', '唔該，一杯咖啡。', 3),
  ('係', 'yes', 'hai6', '係，啱嘅。', 4),
  ('唔係', 'no', 'm4 hai6', '唔係，唔該。', 5),
  ('對唔住', 'sorry', 'deoi3 m4 zyu6', '對唔住，我遲到咗。', 6),
  ('拜拜', 'goodbye', 'baai1 baai3', '拜拜，聽日見。', 7),
  ('朋友', 'friend', 'pang4 jau5', '佢係我嘅好朋友。', 8),
  ('家人', 'family', 'gaa1 jan4', '我今日去探我家人。', 9),
  ('名', 'name', 'meng2', '你叫咩名？', 10)
) as w(term, translation, romanization, example_sentence, position)
where c.slug = 'yue-for-en' and l.path = 'vocab' and l.position = 1
on conflict (language_deck_id, position) do nothing;

-- 13. Move streaks from profiles to course_enrollments, drop next_due_at ----
-- Streaks became per-course (see the note on `course_enrollments` above), and
-- `next_due_at` was replaced by weighted sampling (`weightForBox` in
-- `lib/srs.ts`) — every not-yet-mastered word is always eligible, so nothing
-- reads a due date anymore.

alter table public.course_enrollments add column if not exists current_streak integer not null default 0;
alter table public.course_enrollments add column if not exists longest_streak integer not null default 0;
alter table public.course_enrollments add column if not exists last_activity_date date;

-- Carry over any real streak a user already had before it moved per-course,
-- rather than silently resetting it to 0. Guarded so this stays safe to
-- re-run even after `profiles.current_streak` has already been dropped
-- below (a prior run of this same file).
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'current_streak'
  ) then
    update public.course_enrollments ce
    set current_streak = p.current_streak,
        longest_streak = p.longest_streak,
        last_activity_date = p.last_activity_date
    from public.profiles p
    where p.id = ce.user_id
      and ce.current_streak = 0
      and ce.longest_streak = 0
      and ce.last_activity_date is null;
  end if;
end $$;

alter table public.profiles drop column if exists current_streak;
alter table public.profiles drop column if exists longest_streak;
alter table public.profiles drop column if exists last_activity_date;

alter table public.user_word_progress drop column if exists next_due_at;

-- 14. Colours seed data ------------------------------------------------------
-- A "Colours" language deck for each course, idempotent the same way as the other
-- seed sections (looked up by course/path/position, no hardcoded UUIDs).

insert into public.language_decks (course_id, path, title, position)
select id, 'vocab', 'Colours', 4
from public.courses
where slug = 'en-for-ja'
on conflict (course_id, path, position) do nothing;

insert into public.words (language_deck_id, term, translation, example_sentence, position)
select l.id, w.term, w.translation, w.example_sentence, w.position
from public.language_decks l
join public.courses c on c.id = l.course_id
cross join (values
  ('red', '赤', 'She is wearing a red dress.', 1),
  ('orange', 'オレンジ', 'I like the orange sunset.', 2),
  ('yellow', '黄色', 'The taxi is yellow.', 3),
  ('green', '緑', 'The park is full of green trees.', 4),
  ('blue', '青', 'The sky is blue today.', 5),
  ('purple', '紫', 'She painted the wall purple.', 6),
  ('pink', 'ピンク', 'The flowers are pink.', 7),
  ('black', '黒', 'He is wearing a black jacket.', 8),
  ('white', '白', 'The snow is pure white.', 9),
  ('brown', '茶色', 'The dog has brown fur.', 10)
) as w(term, translation, example_sentence, position)
where c.slug = 'en-for-ja' and l.path = 'vocab' and l.position = 4
on conflict (language_deck_id, position) do nothing;

insert into public.language_decks (course_id, path, title, position)
select id, 'vocab', 'Colours', 2
from public.courses
where slug = 'yue-for-en'
on conflict (course_id, path, position) do nothing;

insert into public.words (language_deck_id, term, translation, romanization, example_sentence, position)
select l.id, w.term, w.translation, w.romanization, w.example_sentence, w.position
from public.language_decks l
join public.courses c on c.id = l.course_id
cross join (values
  ('紅色', 'red', 'hung4 sik1', '佢着緊紅色嘅裙。', 1),
  ('橙色', 'orange', 'caang2 sik1', '我鍾意橙色嘅日落。', 2),
  ('黃色', 'yellow', 'wong4 sik1', '架的士係黃色嘅。', 3),
  ('綠色', 'green', 'luk6 sik1', '公園有好多綠色嘅樹。', 4),
  ('藍色', 'blue', 'laam4 sik1', '今日天空好藍。', 5),
  ('紫色', 'purple', 'zi2 sik1', '佢將幅牆油成紫色。', 6),
  ('粉紅色', 'pink', 'fan2 hung4 sik1', '啲花係粉紅色嘅。', 7),
  ('黑色', 'black', 'hak1 sik1', '佢着緊黑色嘅外套。', 8),
  ('白色', 'white', 'baak6 sik1', '啲雪好白。', 9),
  ('啡色', 'brown', 'fe1 sik1', '隻狗嘅毛係啡色嘅。', 10)
) as w(term, translation, romanization, example_sentence, position)
where c.slug = 'yue-for-en' and l.path = 'vocab' and l.position = 2
on conflict (language_deck_id, position) do nothing;

-- 15. New topic vocabulary: greetings, sports, actions, numbers, placements,
--     foods, hobbies (both courses) ---------------------------------------
-- Same idempotent shape as every section above. "Colours" already exists in
-- both courses so it's not repeated here. en-for-ja continues at position 5,
-- yue-for-en at position 3.

insert into public.language_decks (course_id, path, title, position)
select id, 'vocab', l.title, l.position
from public.courses
cross join (values
  ('Greetings', 5),
  ('Sports', 6),
  ('Actions', 7),
  ('Numbers to 10', 8),
  ('Placements', 9),
  ('Foods', 10),
  ('Hobbies', 11)
) as l(title, position)
where public.courses.slug = 'en-for-ja'
on conflict (course_id, path, position) do nothing;

insert into public.language_decks (course_id, path, title, position)
select id, 'vocab', l.title, l.position
from public.courses
cross join (values
  ('Greetings', 3),
  ('Sports', 4),
  ('Actions', 5),
  ('Numbers to 10', 6),
  ('Placements', 7),
  ('Foods', 8),
  ('Hobbies', 9)
) as l(title, position)
where public.courses.slug = 'yue-for-en'
on conflict (course_id, path, position) do nothing;

-- English for Japanese speakers -------------------------------------------

insert into public.words (language_deck_id, term, translation, example_sentence, position)
select l.id, w.term, w.translation, w.example_sentence, w.position
from public.language_decks l
join public.courses c on c.id = l.course_id
cross join (values
  ('good morning', 'おはようございます', 'Good morning! Did you sleep well?', 1),
  ('good evening', 'こんばんは', 'Good evening, everyone.', 2),
  ('good night', 'おやすみなさい', 'Good night, see you tomorrow.', 3),
  ('see you later', 'またね', 'See you later, take care!', 4),
  ('see you tomorrow', 'また明日', 'See you tomorrow at school.', 5),
  ('how are you', 'お元気ですか', 'How are you today?', 6),
  ('I''m fine', '元気です', 'I''m fine, thank you for asking.', 7),
  ('nice to meet you', 'はじめまして', 'Nice to meet you, I''m Tom.', 8),
  ('long time no see', 'お久しぶりです', 'Long time no see! How have you been?', 9),
  ('welcome', 'ようこそ', 'Welcome to our home.', 10),
  ('have a good day', '良い一日を', 'Have a good day at work!', 11),
  ('take care', 'お大事に', 'Take care, and get well soon.', 12)
) as w(term, translation, example_sentence, position)
where c.slug = 'en-for-ja' and l.path = 'vocab' and l.position = 5
on conflict (language_deck_id, position) do nothing;

insert into public.words (language_deck_id, term, translation, example_sentence, position)
select l.id, w.term, w.translation, w.example_sentence, w.position
from public.language_decks l
join public.courses c on c.id = l.course_id
cross join (values
  ('soccer', 'サッカー', 'He plays soccer every weekend.', 1),
  ('baseball', '野球', 'Baseball is very popular in Japan.', 2),
  ('basketball', 'バスケットボール', 'She is good at basketball.', 3),
  ('tennis', 'テニス', 'We watched a tennis match.', 4),
  ('swimming', '水泳', 'Swimming is great exercise.', 5),
  ('running', 'ランニング', 'I go running every morning.', 6),
  ('volleyball', 'バレーボール', 'They played volleyball at the beach.', 7),
  ('golf', 'ゴルフ', 'My father enjoys golf.', 8),
  ('skiing', 'スキー', 'Skiing is fun in winter.', 9),
  ('table tennis', '卓球', 'Table tennis is fast and fun.', 10),
  ('badminton', 'バドミントン', 'Badminton is easy to learn.', 11),
  ('judo', '柔道', 'Judo is a traditional Japanese sport.', 12)
) as w(term, translation, example_sentence, position)
where c.slug = 'en-for-ja' and l.path = 'vocab' and l.position = 6
on conflict (language_deck_id, position) do nothing;

insert into public.words (language_deck_id, term, translation, example_sentence, position)
select l.id, w.term, w.translation, w.example_sentence, w.position
from public.language_decks l
join public.courses c on c.id = l.course_id
cross join (values
  ('eat', '食べる', 'I eat breakfast at seven.', 1),
  ('drink', '飲む', 'Please drink some water.', 2),
  ('run', '走る', 'He runs every morning.', 3),
  ('walk', '歩く', 'We walk to school together.', 4),
  ('sleep', '寝る', 'The baby is sleeping now.', 5),
  ('read', '読む', 'I like to read books.', 6),
  ('write', '書く', 'She writes in her diary.', 7),
  ('speak', '話す', 'Can you speak English?', 8),
  ('listen', '聞く', 'I listen to music every day.', 9),
  ('watch', '見る', 'Let''s watch a movie tonight.', 10),
  ('play', '遊ぶ', 'The kids play in the park.', 11),
  ('study', '勉強する', 'I study Japanese every night.', 12)
) as w(term, translation, example_sentence, position)
where c.slug = 'en-for-ja' and l.path = 'vocab' and l.position = 7
on conflict (language_deck_id, position) do nothing;

insert into public.words (language_deck_id, term, translation, example_sentence, position)
select l.id, w.term, w.translation, w.example_sentence, w.position
from public.language_decks l
join public.courses c on c.id = l.course_id
cross join (values
  ('one', '一', 'I have one brother.', 1),
  ('two', '二', 'She has two cats.', 2),
  ('three', '三', 'There are three books on the table.', 3),
  ('four', '四', 'He is four years old.', 4),
  ('five', '五', 'Five people are waiting.', 5),
  ('six', '六', 'I wake up at six.', 6),
  ('seven', '七', 'We have seven days in a week.', 7),
  ('eight', '八', 'The store closes at eight.', 8),
  ('nine', '九', 'Nine students are absent today.', 9),
  ('ten', '十', 'Ten fingers, ten toes.', 10)
) as w(term, translation, example_sentence, position)
where c.slug = 'en-for-ja' and l.path = 'vocab' and l.position = 8
on conflict (language_deck_id, position) do nothing;

insert into public.words (language_deck_id, term, translation, example_sentence, position)
select l.id, w.term, w.translation, w.example_sentence, w.position
from public.language_decks l
join public.courses c on c.id = l.course_id
cross join (values
  ('next to', '隣に', 'The bank is next to the station.', 1),
  ('left', '左', 'Turn left at the corner.', 2),
  ('right', '右', 'The store is on the right.', 3),
  ('above', '上に', 'The bird flew above the trees.', 4),
  ('below', '下に', 'The cat is below the table.', 5),
  ('in front of', '前に', 'She is standing in front of the door.', 6),
  ('behind', '後ろに', 'The garden is behind the house.', 7),
  ('inside', '中に', 'The keys are inside the bag.', 8),
  ('outside', '外に', 'Let''s eat outside today.', 9),
  ('between', '間に', 'The park is between two buildings.', 10),
  ('near', '近くに', 'The school is near my house.', 11),
  ('far', '遠くに', 'The airport is far from here.', 12)
) as w(term, translation, example_sentence, position)
where c.slug = 'en-for-ja' and l.path = 'vocab' and l.position = 9
on conflict (language_deck_id, position) do nothing;

insert into public.words (language_deck_id, term, translation, example_sentence, position)
select l.id, w.term, w.translation, w.example_sentence, w.position
from public.language_decks l
join public.courses c on c.id = l.course_id
cross join (values
  ('rice', 'ご飯', 'I eat rice every day.', 1),
  ('potato', 'じゃがいも', 'She boiled the potatoes.', 2),
  ('bread', 'パン', 'He bought fresh bread.', 3),
  ('meat', '肉', 'We don''t eat meat on Fridays.', 4),
  ('fish', '魚', 'The fish was delicious.', 5),
  ('vegetable', '野菜', 'Eat more vegetables.', 6),
  ('fruit', '果物', 'Fruit is good for you.', 7),
  ('egg', '卵', 'I had an egg for breakfast.', 8),
  ('milk', '牛乳', 'Please pass the milk.', 9),
  ('cheese', 'チーズ', 'I love cheese on pizza.', 10),
  ('noodles', '麺', 'Noodles are easy to cook.', 11),
  ('soup', 'スープ', 'The soup is still hot.', 12)
) as w(term, translation, example_sentence, position)
where c.slug = 'en-for-ja' and l.path = 'vocab' and l.position = 10
on conflict (language_deck_id, position) do nothing;

insert into public.words (language_deck_id, term, translation, example_sentence, position)
select l.id, w.term, w.translation, w.example_sentence, w.position
from public.language_decks l
join public.courses c on c.id = l.course_id
cross join (values
  ('reading', '読書', 'Reading is my favorite hobby.', 1),
  ('cooking', '料理', 'Cooking relaxes me after work.', 2),
  ('drawing', '絵を描くこと', 'She enjoys drawing in her free time.', 3),
  ('photography', '写真撮影', 'Photography is a fun hobby.', 4),
  ('gardening', 'ガーデニング', 'Gardening keeps him busy on weekends.', 5),
  ('traveling', '旅行', 'Traveling opens your mind.', 6),
  ('singing', '歌うこと', 'Singing makes me happy.', 7),
  ('dancing', 'ダンス', 'Dancing is great exercise.', 8),
  ('fishing', '釣り', 'Fishing is peaceful.', 9),
  ('camping', 'キャンプ', 'We went camping last summer.', 10),
  ('gaming', 'ゲーム', 'Gaming is popular among teens.', 11),
  ('knitting', '編み物', 'Knitting is a relaxing hobby.', 12)
) as w(term, translation, example_sentence, position)
where c.slug = 'en-for-ja' and l.path = 'vocab' and l.position = 11
on conflict (language_deck_id, position) do nothing;

-- Cantonese for English speakers -------------------------------------------

insert into public.words (language_deck_id, term, translation, romanization, example_sentence, position)
select l.id, w.term, w.translation, w.romanization, w.example_sentence, w.position
from public.language_decks l
join public.courses c on c.id = l.course_id
cross join (values
  ('早晨', 'good morning', 'zou2 san4', '早晨，你瞓得好唔好？', 1),
  ('夜晚好', 'good evening', 'je6 maan5 hou2', '夜晚好，各位。', 2),
  ('晚安', 'good night', 'maan5 on1', '晚安，聽日見。', 3),
  ('遲啲見', 'see you later', 'ci4 di1 gin3', '遲啲見，你要保重呀。', 4),
  ('聽日見', 'see you tomorrow', 'ting1 jat6 gin3', '聽日見，返學要早啲。', 5),
  ('你好嗎', 'how are you', 'nei5 hou2 maa3', '你好嗎？今日點呀？', 6),
  ('我幾好', 'I''m fine', 'ngo5 gei2 hou2', '我幾好，多謝關心。', 7),
  ('好高興認識你', 'nice to meet you', 'hou2 gou1 hing3 jing6 sik1 nei5', '好高興認識你，我叫阿明。', 8),
  ('好耐冇見', 'long time no see', 'hou2 noi6 mou5 gin3', '好耐冇見，你最近點呀？', 9),
  ('歡迎', 'welcome', 'fun1 jing4', '歡迎嚟到我屋企。', 10),
  ('祝你今日愉快', 'have a good day', 'zuk1 nei5 gam1 jat6 jyu4 faai3', '返工順利，祝你今日愉快。', 11),
  ('保重', 'take care', 'bou2 zung6', '保重呀，早啲好返。', 12)
) as w(term, translation, romanization, example_sentence, position)
where c.slug = 'yue-for-en' and l.path = 'vocab' and l.position = 3
on conflict (language_deck_id, position) do nothing;

insert into public.words (language_deck_id, term, translation, romanization, example_sentence, position)
select l.id, w.term, w.translation, w.romanization, w.example_sentence, w.position
from public.language_decks l
join public.courses c on c.id = l.course_id
cross join (values
  ('足球', 'soccer', 'zuk1 kau4', '佢每個週末都踢足球。', 1),
  ('棒球', 'baseball', 'paang5 kau4', '棒球喺日本好受歡迎。', 2),
  ('籃球', 'basketball', 'laam4 kau4', '佢打籃球好叻。', 3),
  ('網球', 'tennis', 'mong5 kau4', '我哋睇咗場網球比賽。', 4),
  ('游水', 'swimming', 'jau4 seoi2', '游水係好好嘅運動。', 5),
  ('跑步', 'running', 'paau2 bou6', '我每朝都去跑步。', 6),
  ('排球', 'volleyball', 'paai4 kau4', '佢哋喺沙灘打排球。', 7),
  ('高爾夫球', 'golf', 'gou1 ji5 fu1 kau4', '我爸爸鍾意打高爾夫球。', 8),
  ('滑雪', 'skiing', 'waat6 syut3', '冬天滑雪好好玩。', 9),
  ('乒乓波', 'table tennis', 'bing1 bam1 bo1', '乒乓波又快又好玩。', 10),
  ('羽毛球', 'badminton', 'jyu5 mou4 kau4', '羽毛球好易學。', 11),
  ('柔道', 'judo', 'jau4 dou6', '柔道係日本傳統運動。', 12)
) as w(term, translation, romanization, example_sentence, position)
where c.slug = 'yue-for-en' and l.path = 'vocab' and l.position = 4
on conflict (language_deck_id, position) do nothing;

insert into public.words (language_deck_id, term, translation, romanization, example_sentence, position)
select l.id, w.term, w.translation, w.romanization, w.example_sentence, w.position
from public.language_decks l
join public.courses c on c.id = l.course_id
cross join (values
  ('食', 'eat', 'sik6', '我七點食早餐。', 1),
  ('飲', 'drink', 'jam2', '唔該飲啲水。', 2),
  ('跑', 'run', 'paau2', '佢每朝都跑步。', 3),
  ('行', 'walk', 'haang4', '我哋一齊行去學校。', 4),
  ('瞓覺', 'sleep', 'fan3 gaau3', 'BB而家瞓緊覺。', 5),
  ('睇書', 'read', 'tai2 syu1', '我鍾意睇書。', 6),
  ('寫', 'write', 'se2', '佢寫緊日記。', 7),
  ('講', 'speak', 'gong2', '你識唔識講英文？', 8),
  ('聽', 'listen', 'teng1', '我日日都聽歌。', 9),
  ('睇', 'watch', 'tai2', '今晚一齊睇戲呀。', 10),
  ('玩', 'play', 'waan2', '啲細路喺公園玩。', 11),
  ('讀書', 'study', 'duk6 syu1', '我夜晚都讀緊日文。', 12)
) as w(term, translation, romanization, example_sentence, position)
where c.slug = 'yue-for-en' and l.path = 'vocab' and l.position = 5
on conflict (language_deck_id, position) do nothing;

insert into public.words (language_deck_id, term, translation, romanization, example_sentence, position)
select l.id, w.term, w.translation, w.romanization, w.example_sentence, w.position
from public.language_decks l
join public.courses c on c.id = l.course_id
cross join (values
  ('一', 'one', 'jat1', '而家一點。', 1),
  ('二', 'two', 'ji6', '我住喺二樓。', 2),
  ('三', 'three', 'saam1', '而家三點。', 3),
  ('四', 'four', 'sei3', '佢四歲。', 4),
  ('五', 'five', 'ng5', '而家五點。', 5),
  ('六', 'six', 'luk6', '我六點起身。', 6),
  ('七', 'seven', 'cat1', '一個禮拜有七日。', 7),
  ('八', 'eight', 'baat3', '間鋪八點關門。', 8),
  ('九', 'nine', 'gau2', '九個學生冇嚟。', 9),
  ('十', 'ten', 'sap6', '十隻手指，十隻腳趾。', 10)
) as w(term, translation, romanization, example_sentence, position)
where c.slug = 'yue-for-en' and l.path = 'vocab' and l.position = 6
on conflict (language_deck_id, position) do nothing;

insert into public.words (language_deck_id, term, translation, romanization, example_sentence, position)
select l.id, w.term, w.translation, w.romanization, w.example_sentence, w.position
from public.language_decks l
join public.courses c on c.id = l.course_id
cross join (values
  ('隔籬', 'next to', 'gaak3 lei4', '銀行喺車站隔籬。', 1),
  ('左邊', 'left', 'zo2 bin1', '喺路口轉左。', 2),
  ('右邊', 'right', 'jau6 bin1', '間鋪喺右邊。', 3),
  ('上面', 'above', 'soeng6 min6', '隻雀喺樹上面飛。', 4),
  ('下面', 'below', 'haa6 min6', '隻貓喺枱下面。', 5),
  ('前面', 'in front of', 'cin4 min6', '佢企喺門前面。', 6),
  ('後面', 'behind', 'hau6 min6', '花園喺屋後面。', 7),
  ('入面', 'inside', 'jap6 min6', '鎖匙喺袋入面。', 8),
  ('出面', 'outside', 'ceot1 min6', '今日出面食飯啦。', 9),
  ('中間', 'between', 'zung1 gaan1', '公園喺兩座樓中間。', 10),
  ('附近', 'near', 'fu6 gan6', '學校喺我屋企附近。', 11),
  ('遠', 'far', 'jyun5', '機場離呢度好遠。', 12)
) as w(term, translation, romanization, example_sentence, position)
where c.slug = 'yue-for-en' and l.path = 'vocab' and l.position = 7
on conflict (language_deck_id, position) do nothing;

insert into public.words (language_deck_id, term, translation, romanization, example_sentence, position)
select l.id, w.term, w.translation, w.romanization, w.example_sentence, w.position
from public.language_decks l
join public.courses c on c.id = l.course_id
cross join (values
  ('飯', 'rice', 'faan6', '我日日都食飯。', 1),
  ('薯仔', 'potato', 'syu4 zai2', '佢煲咗啲薯仔。', 2),
  ('麵包', 'bread', 'min6 baau1', '佢買咗新鮮麵包。', 3),
  ('肉', 'meat', 'juk6', '我哋星期五唔食肉。', 4),
  ('魚', 'fish', 'jyu2', '條魚好好味。', 5),
  ('菜', 'vegetable', 'coi3', '多食啲菜啦。', 6),
  ('生果', 'fruit', 'saang1 gwo2', '生果對身體好。', 7),
  ('蛋', 'egg', 'daan2', '我食咗隻蛋做早餐。', 8),
  ('奶', 'milk', 'naai5', '唔該遞返樽奶畀我。', 9),
  ('芝士', 'cheese', 'zi1 si2', '我鍾意薄餅加芝士。', 10),
  ('麵', 'noodles', 'min6', '麵好易煮。', 11),
  ('湯', 'soup', 'tong1', '碗湯仲好熱。', 12)
) as w(term, translation, romanization, example_sentence, position)
where c.slug = 'yue-for-en' and l.path = 'vocab' and l.position = 8
on conflict (language_deck_id, position) do nothing;

insert into public.words (language_deck_id, term, translation, romanization, example_sentence, position)
select l.id, w.term, w.translation, w.romanization, w.example_sentence, w.position
from public.language_decks l
join public.courses c on c.id = l.course_id
cross join (values
  ('睇書', 'reading', 'tai2 syu1', '睇書係我最鍾意嘅興趣。', 1),
  ('煮飯', 'cooking', 'zyu2 faan6', '煮飯令我放鬆。', 2),
  ('畫畫', 'drawing', 'waak6 waa2', '佢得閒鍾意畫畫。', 3),
  ('攝影', 'photography', 'sip3 jing2', '攝影係好好玩嘅興趣。', 4),
  ('種花', 'gardening', 'zung3 faa1', '佢週末鍾意種花。', 5),
  ('旅行', 'traveling', 'leoi5 hang4', '旅行可以開闊眼界。', 6),
  ('唱歌', 'singing', 'coeng3 go1', '唱歌令我開心。', 7),
  ('跳舞', 'dancing', 'tiu3 mou5', '跳舞係好好嘅運動。', 8),
  ('釣魚', 'fishing', 'diu3 jyu2', '釣魚好寧靜。', 9),
  ('露營', 'camping', 'lou6 jing4', '我哋琴年夏天去露營。', 10),
  ('打機', 'gaming', 'daa2 gei1', '打機喺後生仔中間好流行。', 11),
  ('織冷衫', 'knitting', 'zik1 laang1 saam1', '織冷衫係好放鬆嘅興趣。', 12)
) as w(term, translation, romanization, example_sentence, position)
where c.slug = 'yue-for-en' and l.path = 'vocab' and l.position = 9
on conflict (language_deck_id, position) do nothing;

-- 16. Word images (bunny.net) ------------------------------------------------
-- `image_key` is the object path within the `donguri` bunny.net storage zone
-- (e.g. `words/<uuid>.webp`), not a full URL — the CDN URL is built at read
-- time from BUNNY_PULL_ZONE_HOST. Null until an admin uploads a picture for
-- that word; `lib/images.ts` falls back to the legacy filename-convention
-- lookup when it's absent.

alter table public.words add column if not exists image_key text;

-- 17. Active/inactive toggle for courses and words --------------------------
-- Lets an admin hide a course or word from the learner-facing app without
-- deleting it. Defaults to true so every existing row stays visible.

alter table public.courses add column if not exists active boolean not null default true;
alter table public.words add column if not exists active boolean not null default true;

-- 18. Active/inactive toggle for categories (language decks) -----------------------
-- Same purpose as section 17, one level down: hides a whole category from
-- the learner-facing app without deleting it or its words.

alter table public.language_decks add column if not exists active boolean not null default true;

-- 19. Word explanations, forms, and example sentences -----------------------
-- Richer word content for the Learn/Test split: `explanation`/`explanation_ja`
-- are a plain-language definition of the word in each language. `word_forms`
-- holds a word's inflected/conjugated forms (e.g. go/goes/went/gone/going) —
-- generic on purpose (labels are free text set by the admin), so it also
-- covers non-verb inflections without a schema change. `word_examples` holds
-- example sentence pairs; `form_id` optionally ties an example to the form it
-- demonstrates (used to build "type the form" quiz questions from the
-- Japanese side) — null means a general example not tied to one form.

alter table public.words add column if not exists explanation text;
alter table public.words add column if not exists explanation_ja text;

create table if not exists public.word_forms (
  id uuid primary key default gen_random_uuid(),
  word_id uuid not null references public.words (id) on delete cascade,
  label_en text not null,
  label_ja text not null,
  value text not null,
  position integer not null,
  created_at timestamptz not null default now(),
  unique (word_id, position)
);

alter table public.word_forms enable row level security;

drop policy if exists "Authenticated users can view word forms" on public.word_forms;
create policy "Authenticated users can view word forms"
  on public.word_forms for select
  using (auth.role() = 'authenticated');

create table if not exists public.word_examples (
  id uuid primary key default gen_random_uuid(),
  word_id uuid not null references public.words (id) on delete cascade,
  form_id uuid references public.word_forms (id) on delete set null,
  en text not null,
  ja text not null,
  position integer not null,
  created_at timestamptz not null default now(),
  unique (word_id, position)
);

alter table public.word_examples enable row level security;

-- The admin-marked part of each sentence to highlight (bold in the import
-- spreadsheet) — null falls back to automatic matching.
alter table public.word_examples add column if not exists en_highlight text;
alter table public.word_examples add column if not exists ja_highlight text;

drop policy if exists "Authenticated users can view word examples" on public.word_examples;
create policy "Authenticated users can view word examples"
  on public.word_examples for select
  using (auth.role() = 'authenticated');

-- 20. Profile XP and Donguri configuration -----------------------------------
-- `xp` is the learner's total experience points, incremented only by the
-- vocab quiz server actions (+1 per correct answer, +5 bonus for a perfect
-- quiz) — never written from a user-editable form field. `donguri_config` is
-- a free-form JSON settings blob the user can view/edit as raw JSON from
-- their profile page; no fixed shape yet, deliberately generic.

alter table public.profiles add column if not exists xp integer not null default 0;
alter table public.profiles add column if not exists donguri_config jsonb;

-- 21. Friendships (for the friends leaderboard) ------------------------------
-- One-directional: `user_id` added `friend_id` to their own friends list, no
-- acceptance step — just enough for a personal "friends leaderboard"
-- alongside the global top-10. The app queries this through Prisma (which
-- bypasses RLS, same as every other table here), so these policies are a
-- safety net for any future direct Supabase-client access, not something the
-- app currently relies on.

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  friend_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, friend_id)
);

alter table public.friendships enable row level security;

drop policy if exists "Users can view own friendships" on public.friendships;
create policy "Users can view own friendships"
  on public.friendships for select
  using (auth.uid() = user_id);

drop policy if exists "Users can add own friendships" on public.friendships;
create policy "Users can add own friendships"
  on public.friendships for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can remove own friendships" on public.friendships;
create policy "Users can remove own friendships"
  on public.friendships for delete
  using (auth.uid() = user_id);

-- 22. Fractional XP (streak bonus) -------------------------------------------
-- `profiles.xp` becomes a float so the streak bonus can award half-points —
-- a lossless int-to-float widening, existing whole-number totals are
-- unchanged. `last_streak_bonus_date` records the last UTC date this
-- course's streak bonus was awarded, so finishing a second quiz the same
-- day doesn't award it again.

alter table public.profiles alter column xp type double precision using xp::double precision;
alter table public.course_enrollments add column if not exists last_streak_bonus_date date;

-- 23. Hand-authored quiz questions per word -----------------------------------
-- Admin-authored multiple-choice questions, mixed into a word's quiz pool
-- alongside the auto-generated term/translation and fill-in-the-blank
-- questions (see `CUSTOM_QUESTION_CHANCE` in lib/dal.ts) — not a replacement
-- for them. `correct_index` is a 0-based index into `options`.

create table if not exists public.word_quiz_questions (
  id uuid primary key default gen_random_uuid(),
  word_id uuid not null references public.words (id) on delete cascade,
  prompt text not null,
  prompt_ja text,
  options text[] not null,
  correct_index integer not null,
  position integer not null,
  created_at timestamptz not null default now(),
  unique (word_id, position)
);

alter table public.word_quiz_questions enable row level security;

drop policy if exists "Authenticated users can view word quiz questions" on public.word_quiz_questions;
create policy "Authenticated users can view word quiz questions"
  on public.word_quiz_questions for select
  using (auth.role() = 'authenticated');

-- 24. Word categories and word type -------------------------------------------
-- Distinct from a "category" (language deck/deck) elsewhere in this app — this is a
-- cross-deck topical tag with its own admin-managed color (e.g. "Colours" the
-- tag vs. "TOEIC Basic" the deck a coloured word happens to live in), plus a
-- fixed part-of-speech field. Both are nullable and admin-editable per word.

create table if not exists public.word_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  color text not null,
  position integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.word_categories enable row level security;

drop policy if exists "Authenticated users can view word categories" on public.word_categories;
create policy "Authenticated users can view word categories"
  on public.word_categories for select
  using (auth.role() = 'authenticated');

alter table public.words add column if not exists category_id uuid references public.word_categories (id) on delete set null;
alter table public.words add column if not exists word_type text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'words_word_type_check'
  ) then
    alter table public.words add constraint words_word_type_check
      check (word_type is null or word_type in (
        'noun', 'verb', 'adjective', 'adverb', 'pronoun', 'preposition',
        'conjunction', 'interjection', 'phrase', 'numeral', 'particle'
      ));
  end if;
end $$;

-- Seed a starting set of topical categories and classify the existing
-- vocabulary. Matched by term/translation text (not id) so this stays
-- portable across databases, and only fills columns that are still null so a
-- re-run never overwrites an admin's later recategorization.

insert into public.word_categories (name, color, position) values
  ('Greetings & Phrases', '#2563eb', 1),
  ('People & Family', '#9333ea', 2),
  ('Places & Travel', '#0d9488', 3),
  ('Time & Weather', '#0ea5e9', 4),
  ('Colours', '#db2777', 5),
  ('Sports & Exercise', '#16a34a', 6),
  ('Actions & Verbs', '#64748b', 7),
  ('Numbers', '#ca8a04', 8),
  ('Position & Direction', '#4f46e5', 9),
  ('Food & Drink', '#ea580c', 10),
  ('Hobbies', '#e11d48', 11),
  ('Everyday Objects', '#78716c', 12),
  ('Descriptions', '#c026d3', 13)
on conflict (name) do nothing;

with classification (concept, category_name, word_type) as (
  values
    ('above', 'Position & Direction', 'preposition'),
    ('badminton', 'Sports & Exercise', 'noun'),
    ('baseball', 'Sports & Exercise', 'noun'),
    ('basketball', 'Sports & Exercise', 'noun'),
    ('behind', 'Position & Direction', 'preposition'),
    ('below', 'Position & Direction', 'preposition'),
    ('between', 'Position & Direction', 'preposition'),
    ('big', 'Descriptions', 'adjective'),
    ('black', 'Colours', 'adjective'),
    ('blue', 'Colours', 'adjective'),
    ('book', 'Everyday Objects', 'noun'),
    ('bread', 'Food & Drink', 'noun'),
    ('brown', 'Colours', 'adjective'),
    ('bus', 'Places & Travel', 'noun'),
    ('camping', 'Hobbies', 'noun'),
    ('cheese', 'Food & Drink', 'noun'),
    ('cooking', 'Hobbies', 'noun'),
    ('dancing', 'Hobbies', 'noun'),
    ('drawing', 'Hobbies', 'noun'),
    ('drink', 'Actions & Verbs', 'verb'),
    ('eat', 'Actions & Verbs', 'verb'),
    ('egg', 'Food & Drink', 'noun'),
    ('eight', 'Numbers', 'numeral'),
    ('family', 'People & Family', 'noun'),
    ('far', 'Position & Direction', 'adverb'),
    ('fish', 'Food & Drink', 'noun'),
    ('fishing', 'Hobbies', 'noun'),
    ('five', 'Numbers', 'numeral'),
    ('food', 'Food & Drink', 'noun'),
    ('football', 'Sports & Exercise', 'noun'),
    ('four', 'Numbers', 'numeral'),
    ('friend', 'People & Family', 'noun'),
    ('fruit', 'Food & Drink', 'noun'),
    ('gaming', 'Hobbies', 'noun'),
    ('gardening', 'Hobbies', 'noun'),
    ('go', 'Actions & Verbs', 'verb'),
    ('golf', 'Sports & Exercise', 'noun'),
    ('good evening', 'Greetings & Phrases', 'phrase'),
    ('good morning', 'Greetings & Phrases', 'phrase'),
    ('good night', 'Greetings & Phrases', 'phrase'),
    ('goodbye', 'Greetings & Phrases', 'interjection'),
    ('green', 'Colours', 'adjective'),
    ('happy', 'Descriptions', 'adjective'),
    ('have a good day', 'Greetings & Phrases', 'phrase'),
    ('hello', 'Greetings & Phrases', 'interjection'),
    ('home', 'Everyday Objects', 'noun'),
    ('hospital', 'Places & Travel', 'noun'),
    ('hot', 'Descriptions', 'adjective'),
    ('how are you', 'Greetings & Phrases', 'phrase'),
    ('i''m fine', 'Greetings & Phrases', 'phrase'),
    ('in front of', 'Position & Direction', 'preposition'),
    ('inside', 'Position & Direction', 'adverb'),
    ('january', 'Time & Weather', 'noun'),
    ('judo', 'Sports & Exercise', 'noun'),
    ('knitting', 'Hobbies', 'noun'),
    ('left', 'Position & Direction', 'adverb'),
    ('listen', 'Actions & Verbs', 'verb'),
    ('long time no see', 'Greetings & Phrases', 'phrase'),
    ('meat', 'Food & Drink', 'noun'),
    ('milk', 'Food & Drink', 'noun'),
    ('money', 'Everyday Objects', 'noun'),
    ('morning', 'Time & Weather', 'noun'),
    ('name', 'People & Family', 'noun'),
    ('near', 'Position & Direction', 'preposition'),
    ('next to', 'Position & Direction', 'preposition'),
    ('nice to meet you', 'Greetings & Phrases', 'phrase'),
    ('night', 'Time & Weather', 'noun'),
    ('nine', 'Numbers', 'numeral'),
    ('no', 'Greetings & Phrases', 'interjection'),
    ('noodles', 'Food & Drink', 'noun'),
    ('one', 'Numbers', 'numeral'),
    ('orange', 'Colours', 'adjective'),
    ('outside', 'Position & Direction', 'adverb'),
    ('phone', 'Everyday Objects', 'noun'),
    ('photography', 'Hobbies', 'noun'),
    ('pink', 'Colours', 'adjective'),
    ('play', 'Actions & Verbs', 'verb'),
    ('please', 'Greetings & Phrases', 'interjection'),
    ('please / excuse me', 'Greetings & Phrases', 'interjection'),
    ('potato', 'Food & Drink', 'noun'),
    ('purple', 'Colours', 'adjective'),
    ('read', 'Actions & Verbs', 'verb'),
    ('reading', 'Hobbies', 'noun'),
    ('red', 'Colours', 'adjective'),
    ('restaurant', 'Places & Travel', 'noun'),
    ('rice', 'Food & Drink', 'noun'),
    ('right', 'Position & Direction', 'adverb'),
    ('run', 'Actions & Verbs', 'verb'),
    ('running', 'Sports & Exercise', 'noun'),
    ('school', 'Places & Travel', 'noun'),
    ('see you later', 'Greetings & Phrases', 'phrase'),
    ('see you tomorrow', 'Greetings & Phrases', 'phrase'),
    ('seven', 'Numbers', 'numeral'),
    ('singing', 'Hobbies', 'noun'),
    ('six', 'Numbers', 'numeral'),
    ('skiing', 'Sports & Exercise', 'noun'),
    ('sleep', 'Actions & Verbs', 'verb'),
    ('soccer', 'Sports & Exercise', 'noun'),
    ('sorry', 'Greetings & Phrases', 'interjection'),
    ('soup', 'Food & Drink', 'noun'),
    ('speak', 'Actions & Verbs', 'verb'),
    ('station', 'Places & Travel', 'noun'),
    ('store', 'Places & Travel', 'noun'),
    ('study', 'Actions & Verbs', 'verb'),
    ('swimming', 'Sports & Exercise', 'noun'),
    ('table tennis', 'Sports & Exercise', 'noun'),
    ('take care', 'Greetings & Phrases', 'phrase'),
    ('taxi', 'Places & Travel', 'noun'),
    ('ten', 'Numbers', 'numeral'),
    ('tennis', 'Sports & Exercise', 'noun'),
    ('thank you', 'Greetings & Phrases', 'phrase'),
    ('three', 'Numbers', 'numeral'),
    ('ticket', 'Places & Travel', 'noun'),
    ('time', 'Time & Weather', 'noun'),
    ('train', 'Places & Travel', 'noun'),
    ('traveling', 'Hobbies', 'noun'),
    ('two', 'Numbers', 'numeral'),
    ('vegetable', 'Food & Drink', 'noun'),
    ('video', 'Everyday Objects', 'noun'),
    ('volleyball', 'Sports & Exercise', 'noun'),
    ('walk', 'Actions & Verbs', 'verb'),
    ('watch', 'Actions & Verbs', 'verb'),
    ('water', 'Food & Drink', 'noun'),
    ('weather', 'Time & Weather', 'noun'),
    ('welcome', 'Greetings & Phrases', 'interjection'),
    ('white', 'Colours', 'adjective'),
    ('work', 'Everyday Objects', 'noun'),
    ('write', 'Actions & Verbs', 'verb'),
    ('yellow', 'Colours', 'adjective'),
    ('yes', 'Greetings & Phrases', 'interjection'),
    ('you', 'People & Family', 'pronoun')
)
update public.words w
set category_id = coalesce(w.category_id, wc.id),
    word_type = coalesce(w.word_type, c.word_type)
from public.language_decks l, public.courses co, classification c
join public.word_categories wc on wc.name = c.category_name
where w.language_deck_id = l.id
  and l.course_id = co.id
  and (case when co.slug = 'en-for-ja' then lower(trim(w.term)) else lower(trim(w.translation)) end) = c.concept
  and (w.category_id is null or w.word_type is null);

-- 25. Review queue: replace the 1-5 "box" with a 7-stage scheduled review ----
-- The old model (`box` 1-5, weighted-random sampling, see the removed
-- `weightForBox` note in lib/srs.ts's history) never had a real due date —
-- every not-yet-mastered word was always eligible, just weighted. This
-- replaces it with an actual schedule: `stage` (1-7, see the STAGES table in
-- lib/srs.ts) and `next_review_at`, the timestamp a word becomes due. A
-- correct review answer advances one stage (and pushes next_review_at out
-- further); a wrong answer regresses to a specific earlier stage (not always
-- back to 1 — see STAGES.wrongGoesTo in lib/srs.ts). Stage 7 ("Mastered")
-- clears next_review_at and flips status to 'known', same meaning as before.
-- `next_review_at` stays null for a freshly learned word until its first
-- quiz question is answered (see `last_seen_at`) — it isn't due for review
-- until it's actually been quizzed once.

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'user_word_progress' and column_name = 'box'
  ) then
    alter table public.user_word_progress rename column box to stage;
  end if;
end $$;
alter table public.user_word_progress add column if not exists next_review_at timestamptz;

alter table public.user_word_progress drop constraint if exists user_word_progress_box_check;
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'user_word_progress_stage_check'
  ) then
    alter table public.user_word_progress add constraint user_word_progress_stage_check
      check (stage between 1 and 7);
  end if;
end $$;

-- Backfill existing rows into the new model, guarded so this is safe to
-- re-run: mastered words become stage 7 with no due date; words already
-- quizzed at least once (last_seen_at set) carry their box level over
-- (capped at 6, since 7 is reserved for "mastered") and become due
-- immediately, so the new review queue picks them up on its first run
-- rather than losing their place; freshly introduced, never-quizzed words
-- become stage 1 with no due date yet, same as `getLearnQueue` always set.
update public.user_word_progress
set stage = 7, next_review_at = null
where status = 'known' and stage <> 7;

update public.user_word_progress
set stage = least(stage, 6), next_review_at = now()
where status = 'learning' and last_seen_at is not null and next_review_at is null;

update public.user_word_progress
set stage = 1
where status = 'learning' and last_seen_at is null and stage <> 1;

-- 26. Per-user deck activation ------------------------------------------------
-- Which decks currently feed a user's Learn/Test pool (see
-- getActiveDeckIds/getLearnQueueForCourse in lib/dal.ts) — a personal
-- selection, not an admin visibility toggle (that's `language_decks.active`).
-- `active` is a real column, not row presence/absence, so "explicitly
-- deactivated" stays distinguishable from "never touched" even after every
-- deck is turned off (needed so the app only ever lazily auto-activates the
-- first deck once, on a brand-new enrollment). A `path: 'grammar'` language deck is
-- never activated directly, only implicitly via its `path: 'vocab'` sibling
-- (same course + position).

create table if not exists public.user_deck_activations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  language_deck_id uuid not null references public.language_decks (id) on delete cascade,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (user_id, language_deck_id)
);

alter table public.user_deck_activations add column if not exists active boolean not null default true;

alter table public.user_deck_activations enable row level security;

drop policy if exists "Users can view own deck activations" on public.user_deck_activations;
create policy "Users can view own deck activations"
  on public.user_deck_activations for select
  using (auth.uid() = user_id);

drop policy if exists "Users can add own deck activations" on public.user_deck_activations;
create policy "Users can add own deck activations"
  on public.user_deck_activations for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own deck activations" on public.user_deck_activations;
create policy "Users can update own deck activations"
  on public.user_deck_activations for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 27. Deck (language deck) cover photo, subheading and description ------------------
-- Admin-editable presentation fields shown on a deck's card and detail page.
-- `cover_image_key` follows the same convention as `words.image_key` — an
-- object path within the `donguri` bunny.net storage zone, null until an
-- admin uploads one.

alter table public.language_decks add column if not exists cover_image_key text;
alter table public.language_decks add column if not exists subheading text;
alter table public.language_decks add column if not exists description text;

-- 28. Deck (language deck) background and primary colors -----------------------------
-- Admin-editable hex colors, same free-form convention as
-- `word_categories.color` — validated at the app layer (see
-- CategoryFieldsSchema in lib/definitions.ts), not with a DB check
-- constraint. Not wired into any rendering yet; stored for a later UI pass.

alter table public.language_decks add column if not exists bg_color text;
alter table public.language_decks add column if not exists primary_color text;

-- 29. Split profile name into first/last name -----------------------------
-- The sign-up form now collects first and last name separately instead of
-- one free-text name box. `full_name` stays (app-maintained, kept as
-- `${firstName} ${lastName}`) since it's still what most of the app reads
-- for display — this just adds the two new columns behind it and teaches
-- the auto-create trigger to populate them from the same auth metadata
-- signup already passes as `full_name`.

alter table public.profiles add column if not exists first_name text;
alter table public.profiles add column if not exists last_name text;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, first_name, last_name)
  values (
    new.id,
    new.email,
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'first_name',
    new.raw_user_meta_data ->> 'last_name'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- 30. Daily challenge attempts ------------------------------------------------
-- One row per attempt of the (currently stub) daily challenge — capped at 3
-- per user per course per UTC day, enforced in the app layer (see
-- completeDailyChallenge in lib/actions/daily-challenge.ts), not with a DB
-- constraint, since the cap is a product rule that may change. `challenge_date`
-- is stored explicitly (rather than derived from `created_at`) so "how many
-- today" is a plain equality filter regardless of query-time timezone,
-- matching the `last_activity_date` convention on `course_enrollments`.

create table if not exists public.daily_challenge_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  challenge_date date not null,
  created_at timestamptz not null default now()
);

create index if not exists daily_challenge_attempts_user_course_date_idx
  on public.daily_challenge_attempts (user_id, course_id, challenge_date);

alter table public.daily_challenge_attempts enable row level security;

drop policy if exists "Users can view own daily challenge attempts" on public.daily_challenge_attempts;
create policy "Users can view own daily challenge attempts"
  on public.daily_challenge_attempts for select
  using (auth.uid() = user_id);

drop policy if exists "Users can create own daily challenge attempts" on public.daily_challenge_attempts;
create policy "Users can create own daily challenge attempts"
  on public.daily_challenge_attempts for insert
  with check (auth.uid() = user_id);

-- 31. Deck tags -----------------------------------------------------------
-- Short, free-text tags an admin can attach to a deck (e.g. "Beginner",
-- "JLPT N5") — shown as small badges on the deck cards learners browse.
-- A plain array column, not a normalized/shared table like word_categories:
-- these are per-deck labels, not a reusable cross-deck taxonomy with its
-- own admin-managed color.

alter table public.language_decks add column if not exists tags text[] not null default '{}';

-- 32. Alternative accepted spellings per word ---------------------------------
-- Extra typed-answer variants a learner's answer is also checked against
-- (see matchesTypedAnswer in lib/actions/vocab.ts) — e.g. "3" or "三"
-- alongside "Three" — in addition to the word's own term/translation/
-- romanization, regardless of which side (term or translation) is being
-- typed for that question.

create table if not exists public.word_alternate_answers (
  id uuid primary key default gen_random_uuid(),
  word_id uuid not null references public.words (id) on delete cascade,
  value text not null,
  position integer not null,
  created_at timestamptz not null default now(),
  unique (word_id, position)
);

alter table public.word_alternate_answers enable row level security;

drop policy if exists "Authenticated users can view word alternate answers" on public.word_alternate_answers;
create policy "Authenticated users can view word alternate answers"
  on public.word_alternate_answers for select
  using (auth.role() = 'authenticated');

-- 33. Move vocab/grammar path from decks to words ------------------------------
-- A deck's content is a mixture of vocab words and grammar points, not
-- purely one or the other — `path` moves from language_decks (one type per
-- deck, with a same-position "grammar sibling" deck standing in for mixed
-- content — see section 7's note, now stale) to words (each word its own
-- type). Turned out not to be the no-op section 7's "only 'vocab' has
-- content so far" note implied: two courses already had a real
-- "Basic Grammar" deck sharing a position with a "Basic Vocabulary" deck,
-- each with real words and learner progress — so this also has to merge
-- every such pair into one deck before the structural change below, or the
-- new `(course_id, position)` uniqueness (replacing the old
-- `(course_id, path, position)`, since decks no longer carry a path to pair
-- on) would reject the duplicate position outright.

-- 33a. Add words.path and backfill it from the current deck, while decks
-- still carry it — must run before the merge below (33b), which deletes any
-- grammar deck that shares a position with a vocab deck; once that row is
-- gone, there's no longer anywhere to read its words' correct path from.

alter table public.words
  add column if not exists path text not null default 'vocab' check (path in ('vocab', 'grammar'));

update public.words w
set path = l.path
from public.language_decks l
where w.language_deck_id = l.id and l.path = 'grammar';

-- 33b. Merge same-position vocab/grammar deck pairs into one deck — the
-- vocab deck survives (ties broken by id); every other deck at that
-- position has its words moved in (each word's `path`, set in 33a above,
-- travels with it — repositioned after the survivor's current max word
-- position, preserving their relative order) and its per-user activation
-- state OR'd into the survivor's (so merging never silently turns off
-- content a learner had enabled), then the leftover deck row is deleted
-- (cascading its own now-empty activation rows away).

do $$
declare
  grp record;
  survivor_id uuid;
  loser_id uuid;
  max_word_position int;
begin
  for grp in
    select course_id, position
    from public.language_decks
    group by course_id, position
    having count(*) > 1
  loop
    select id into survivor_id
    from public.language_decks
    where course_id = grp.course_id and position = grp.position
    order by (path <> 'vocab'), id
    limit 1;

    for loser_id in
      select id
      from public.language_decks
      where course_id = grp.course_id and position = grp.position and id <> survivor_id
    loop
      select coalesce(max(position), 0) into max_word_position
      from public.words
      where language_deck_id = survivor_id;

      with ranked as (
        select id, row_number() over (order by position) as rn
        from public.words
        where language_deck_id = loser_id
      )
      update public.words w
      set language_deck_id = survivor_id,
          position = max_word_position + ranked.rn
      from ranked
      where w.id = ranked.id;

      insert into public.user_deck_activations (user_id, language_deck_id, active)
      select uda.user_id, survivor_id, uda.active
      from public.user_deck_activations uda
      where uda.language_deck_id = loser_id
      on conflict (user_id, language_deck_id)
      do update set active = public.user_deck_activations.active or excluded.active;

      delete from public.language_decks where id = loser_id;
    end loop;
  end loop;
end $$;

-- 33c. Drop path from language_decks, now that every word carries its own —
-- looked up dynamically (not by a hardcoded name) since it was created in
-- section 7 as an unnamed inline `unique (...)`, so Postgres chose its name.

do $$
declare
  deck_path_unique_constraint text;
begin
  select tc.constraint_name into deck_path_unique_constraint
  from information_schema.table_constraints tc
  join information_schema.key_column_usage kcu on kcu.constraint_name = tc.constraint_name
    and kcu.table_schema = tc.table_schema
  where tc.table_schema = 'public'
    and tc.table_name = 'language_decks'
    and tc.constraint_type = 'UNIQUE'
    and kcu.column_name = 'path'
  limit 1;

  if deck_path_unique_constraint is not null then
    execute format('alter table public.language_decks drop constraint %I', deck_path_unique_constraint);
  end if;
end $$;

alter table public.language_decks
  add constraint language_decks_course_id_position_key unique (course_id, position);

alter table public.language_decks drop column if exists path;

-- 34. XP history ----------------------------------------------------------------
-- One row per XP award (see awardXp in lib/actions/vocab.ts and
-- completeDailyChallenge in lib/actions/daily-challenge.ts), alongside the
-- running total on `profiles.xp` — so "XP earned this week" (the course
-- home stat tile and the weekly leaderboard) can be summed over a date
-- range. Awards made before this table existed aren't backfilled, so
-- weekly totals only count from the moment it was created.

create table if not exists public.xp_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  amount double precision not null,
  created_at timestamptz not null default now()
);

create index if not exists xp_events_created_at_user_idx
  on public.xp_events (created_at, user_id);

alter table public.xp_events enable row level security;

drop policy if exists "Users can view own xp events" on public.xp_events;
create policy "Users can view own xp events"
  on public.xp_events for select
  using (auth.uid() = user_id);

-- 35. Review history -------------------------------------------------------------
-- One row per answer given in the scheduled review queue (see recordAnswer
-- in lib/actions/vocab.ts). `user_word_progress.last_seen_at` only keeps the
-- latest review, so without this a word reviewed on Monday and again on
-- Tuesday would lose Monday — this is what the activity chart's "Review"
-- series, the review-accuracy stat and the streak's "reviewed today" days
-- are counted from. Not backfilled.

create table if not exists public.review_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  word_id uuid not null references public.words (id) on delete cascade,
  correct boolean not null,
  created_at timestamptz not null default now()
);

create index if not exists review_events_user_created_at_idx
  on public.review_events (user_id, created_at);

alter table public.review_events enable row level security;

drop policy if exists "Users can view own review events" on public.review_events;
create policy "Users can view own review events"
  on public.review_events for select
  using (auth.uid() = user_id);

-- 36. Daily challenge results ------------------------------------------------------
-- What each finished daily-challenge attempt scored (see
-- sendDailyChallengeMessage in lib/actions/daily-challenge.ts), so the
-- end-of-day summary can show XP earned and review the day's sentences
-- after a reload. Scores and the message are null on attempts made before
-- these columns existed; they aren't backfilled.

alter table public.daily_challenge_attempts
  add column if not exists xp_earned integer not null default 0,
  add column if not exists target_terms text[] not null default '{}',
  add column if not exists message text,
  add column if not exists grammar_score smallint,
  add column if not exists naturalness_score smallint,
  add column if not exists relevance_score smallint,
  add column if not exists complexity_score smallint,
  add column if not exists summary jsonb;

-- 37. Subscriptions -----------------------------------------------------------------
-- One row per user who has ever started Stripe Checkout: their Stripe
-- customer, and a copy of their current subscription's state, kept in sync
-- by the Stripe webhook (app/api/stripe/webhook/route.ts → syncStripeCustomer
-- in lib/billing.ts). Access to /dashboard content depends on `status` (see
-- hasActiveAccess), so this lives in its own table rather than on
-- `profiles`: users can update their own profile row through Supabase, and
-- must never be able to write this one. Read-only for the owner; only the
-- server (Prisma, which bypasses RLS) writes it.

create table if not exists public.subscriptions (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  stripe_customer_id text not null unique,
  stripe_subscription_id text unique,
  status text,
  price_id text,
  trial_end timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  -- Set once any subscription with a trial has existed, so a second
  -- Checkout doesn't hand out another free trial.
  trial_used boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.subscriptions enable row level security;

drop policy if exists "Users can view own subscription" on public.subscriptions;
create policy "Users can view own subscription"
  on public.subscriptions for select
  using (auth.uid() = user_id);

-- 38. Example sentence romanization ---------------------------------------------
-- A pronunciation aid for an example sentence, the same idea as
-- `words.romanization` but for the whole sentence (e.g. Jyutping for a
-- Cantonese example). Optional — only courses whose target script isn't
-- Latin need it.

alter table public.word_examples add column if not exists romanization text;

-- 39. Usernames -------------------------------------------------------------------
-- A public handle, shown on the leaderboards in place of the user's real
-- name. Chosen once — on the sign-up form, or on /onboarding for OAuth
-- sign-ups and accounts from before this existed — and never changed after.
-- Stored lowercase, so uniqueness is case-insensitive; the app normalises
-- input the same way (see UsernameSchema in lib/definitions.ts).

alter table public.profiles add column if not exists username text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'profiles_username_key'
  ) then
    alter table public.profiles
      add constraint profiles_username_key unique (username);
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'profiles_username_format'
  ) then
    alter table public.profiles
      add constraint profiles_username_format
      check (username ~ '^[a-z0-9_]{3,20}$');
  end if;
end;
$$;

-- RLS lets a user update their own row through the Supabase API, so — like
-- `prevent_role_self_update` above — a trigger stops them changing a
-- username once it's set. Changes from the SQL editor (postgres role) still
-- work, for support renames.

create or replace function public.prevent_username_self_update()
returns trigger
language plpgsql
as $$
begin
  if old.username is not null
    and new.username is distinct from old.username
    and auth.role() = 'authenticated' then
    new.username := old.username;
  end if;
  return new;
end;
$$;

drop trigger if exists prevent_username_self_update on public.profiles;
create trigger prevent_username_self_update
  before update on public.profiles
  for each row execute function public.prevent_username_self_update();

-- 40. Badges -------------------------------------------------------------------------
-- Admin-made badges a learner earns by reaching a milestone (see
-- lib/badges.ts): an image, a name, and a metric + threshold — e.g.
-- words_learnt ≥ 100, or streak_days ≥ 14. Awarded when the learner next
-- lands on the dashboard or a course page after a session, and celebrated
-- there once (`user_badges.seen_at`).
--
-- `award_existing` is the admin's choice at creation: true gives the badge
-- to everyone who already qualifies; false records those users as
-- 'skipped' in user_badges, so only learners who reach it afterwards earn
-- it. Writes all go through the server (Prisma, which bypasses RLS).

create table if not exists public.badges (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  image_key text not null,
  metric text not null,
  threshold integer not null,
  active boolean not null default true,
  award_existing boolean not null default false,
  created_at timestamptz not null default now(),
  constraint badges_metric_check check (
    metric in ('xp', 'words_learnt', 'words_mastered', 'streak_days', 'reviews_done', 'challenges_done')
  ),
  constraint badges_threshold_check check (threshold > 0)
);

create table if not exists public.user_badges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  badge_id uuid not null references public.badges (id) on delete cascade,
  -- 'awarded', or 'skipped' for users who already qualified when the badge
  -- was made without award_existing — they never get it.
  status text not null default 'awarded',
  awarded_at timestamptz not null default now(),
  -- When its celebration was shown; null until then.
  seen_at timestamptz,
  constraint user_badges_status_check check (status in ('awarded', 'skipped')),
  constraint user_badges_user_badge_key unique (user_id, badge_id)
);

alter table public.badges enable row level security;
alter table public.user_badges enable row level security;

drop policy if exists "Signed-in users can view badges" on public.badges;
create policy "Signed-in users can view badges"
  on public.badges for select
  to authenticated
  using (true);

drop policy if exists "Users can view own badges" on public.user_badges;
create policy "Users can view own badges"
  on public.user_badges for select
  using (auth.uid() = user_id);

-- 41. Course badges and timescales ---------------------------------------------------
-- `course_id`: a badge for one course only counts activity in that course,
-- and shows on that course's page; null means every course (and XP, which
-- isn't recorded per course, is only offered for those).
-- `timescale`: null counts all time; 'day' or 'week' means reaching the
-- target within one UTC day or one Monday-to-Sunday UTC week — e.g. "learn
-- 10 words in a day". Not offered for streaks, which are already about
-- days, or for mastered words, since when a word was mastered isn't kept.
-- Both are chosen when the badge is made and fixed after.

alter table public.badges
  add column if not exists course_id uuid references public.courses (id) on delete cascade,
  add column if not exists timescale text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'badges_timescale_check') then
    alter table public.badges
      add constraint badges_timescale_check check (timescale in ('day', 'week'));
  end if;
end;
$$;

create index if not exists badges_course_id_idx on public.badges (course_id);

-- 42. Skipped daily challenges -----------------------------------------------------
-- A learner can skip a challenge that's too hard (see skipDailyChallenge in
-- lib/actions/daily-challenge.ts). It still uses up that attempt — so the
-- next one is the day's next challenge, and its target isn't picked again
-- that day — but earns nothing and isn't counted as doing a challenge:
-- streaks, the activity chart, "challenges completed" badges and the
-- end-of-day review all leave skipped attempts out.

alter table public.daily_challenge_attempts
  add column if not exists skipped boolean not null default false;

-- 43. Hidden profiles ------------------------------------------------------------------
-- Every learner has a profile page at /user/<username> showing
-- their username, XP, XP this week, when they were last active and their
-- badges — never their real name. `profile_hidden`, set from account
-- settings, keeps it to themselves: anyone else gets a 404, and the
-- leaderboards stop linking to it.

alter table public.profiles
  add column if not exists profile_hidden boolean not null default false;

-- 44. Daily challenge XP badges --------------------------------------------------------
-- A badge for the most daily challenge XP earned in one UTC day (three chats
-- of up to 6 XP each, so 18 a day per course) — e.g. 3, 6, 12, 15 and 18 XP
-- tiers. Always counted within one day: the admin form locks the timescale
-- and the badge is saved with timescale 'day' (see fixedTimescale in
-- lib/badge-metrics.ts).

alter table public.badges drop constraint if exists badges_metric_check;
alter table public.badges
  add constraint badges_metric_check check (
    metric in ('xp', 'words_learnt', 'words_mastered', 'streak_days', 'reviews_done', 'challenges_done', 'challenge_xp')
  );

-- 45. Unenrolling ----------------------------------------------------------------------
-- A learner can leave a course from the course list and come back later
-- with everything intact. Leaving only stamps unenrolled_at — the row (and
-- with it the course's streak) stays, as does everything kept per word or
-- per user: user_word_progress, review_events, deck activations, daily
-- challenge attempts. Enrolling again clears it. Enrolled-course queries
-- filter on unenrolled_at is null (see lib/dal.ts).

alter table public.course_enrollments
  add column if not exists unenrolled_at timestamptz;

-- 46. Badge XP rewards ------------------------------------------------------------------
-- `xp_reward`: extra XP a learner gets when they earn the badge, set on the
-- admin badges page (0 for none). Changing it only affects future awards.
-- `xp_awarded` on user_badges: what that learner actually got, so the
-- celebration shows the right amount even if the reward was changed since.
-- The XP goes on the profile's total and into xp_events, like any other XP
-- (see awardEarnedBadges in lib/badges.ts).

alter table public.badges
  add column if not exists xp_reward integer not null default 0;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'badges_xp_reward_check') then
    alter table public.badges
      add constraint badges_xp_reward_check check (xp_reward >= 0);
  end if;
end;
$$;

alter table public.user_badges
  add column if not exists xp_awarded integer not null default 0;

-- 47. Basic 1 review stage -------------------------------------------------------------
-- A quick first review 15 minutes after a word is learnt ("Basic 1"), before
-- the 4-hour one. It's the new stage 1, so every existing stage moves up one
-- (Beginner 1 is now 2 … Mastered is now 8) and stored stages are shifted
-- to keep their meaning — see STAGES in lib/srs.ts. Words already learnt
-- keep their next review time; only new words get the 15-minute review.
-- Runs once: the shift only happens while the old 1-7 check is in place.

do $$
begin
  if exists (
    select 1 from pg_constraint
    where conname = 'user_word_progress_stage_check'
      and pg_get_constraintdef(oid) like '%7%'
  ) then
    alter table public.user_word_progress drop constraint user_word_progress_stage_check;
    update public.user_word_progress set stage = stage + 1;
    alter table public.user_word_progress add constraint user_word_progress_stage_check
      check (stage between 1 and 8);
  end if;
end;
$$;

-- 48. Native language, email preferences and the weekly crown -------------------------
-- `native_language`: what the learner speaks ('en', 'ja' or 'other'), asked
-- on sign-up/onboarding and editable in account settings. Null for accounts
-- from before it was asked.
-- `email_overtaken`: whether they get the "regain your crown" email when
-- someone takes their #1 spot on the weekly XP leaderboard (on unless
-- turned off in account settings). `overtaken_emailed_at` caps that email
-- at one a day.
-- `weekly_leader`: a single row remembering who was last #1 on the weekly
-- leaderboard, so a change of leader can be spotted (see
-- lib/weekly-crown.ts). Server-only — RLS on with no policies.

alter table public.profiles
  add column if not exists native_language text,
  add column if not exists email_overtaken boolean not null default true,
  add column if not exists overtaken_emailed_at timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_native_language_check') then
    alter table public.profiles
      add constraint profiles_native_language_check check (native_language in ('en', 'ja', 'other'));
  end if;
end;
$$;

create table if not exists public.weekly_leader (
  id integer primary key default 1 check (id = 1),
  user_id uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.weekly_leader enable row level security;

-- 49. Course greetings and motivations -------------------------------------------------
-- The course page's greeting, per course, in the language being learnt —
-- with a romanization line where the course has one (Jyutping for
-- Cantonese). Keys: hello, welcome, welcome_back, morning, afternoon,
-- evening; "{name}" is replaced with the learner's first name. One is
-- picked at random (the time-of-day one by the clock) — see
-- components/dashboard/greeting.tsx.
-- `motivations`: the line under it, in the course's audience language
-- (source_language), one picked at random.

alter table public.courses
  add column if not exists greetings jsonb,
  add column if not exists motivations jsonb;

update public.courses set
  greetings = '{
    "hello":        {"text": "你好，{name}！",     "romanization": "nei5 hou2, {name}!"},
    "welcome":      {"text": "歡迎你，{name}！",   "romanization": "fun1 jing4 nei5, {name}!"},
    "welcome_back": {"text": "歡迎返嚟，{name}！", "romanization": "fun1 jing4 faan1 lai4, {name}!"},
    "morning":      {"text": "早晨，{name}！",     "romanization": "zou2 san4, {name}!"},
    "afternoon":    {"text": "午安，{name}！",     "romanization": "ng5 on1, {name}!"},
    "evening":      {"text": "晚安，{name}！",     "romanization": "maan5 on1, {name}!"}
  }'::jsonb,
  motivations = '[
    "Every small step is still an adventure.",
    "Go at your own pace — it all adds up.",
    "Today''s step leads to tomorrow''s.",
    "Your goal is getting closer every day.",
    "You''re doing brilliantly!"
  ]'::jsonb
where slug = 'yue-for-en';

update public.courses set
  greetings = '{
    "hello":        {"text": "Hello, {name}"},
    "welcome":      {"text": "Welcome, {name}"},
    "welcome_back": {"text": "Welcome back, {name}"},
    "morning":      {"text": "Good morning, {name}"},
    "afternoon":    {"text": "Good afternoon, {name}"},
    "evening":      {"text": "Good evening, {name}"}
  }'::jsonb,
  motivations = '[
    "小さな一歩も、ちゃんと冒険だよ。",
    "ゆっくり、自分のペースでやろう。",
    "今日の一歩が、明日へつながるよ。",
    "目標は、だんだん近づいてるよ。",
    "君はすごい！"
  ]'::jsonb
where slug = 'en-for-ja';

-- 50. Guest learners --------------------------------------------------------------------
-- Visitors can start learning straight from the home page without an
-- account: the app signs them in with a Supabase *anonymous* user (enable
-- "Anonymous sign-ins" under Authentication → Sign In / Providers). Their
-- profile is flagged `is_guest` — kept off leaderboards and the weekly
-- crown, and capped at 9 learnt items (see lib/access.ts). When they sign
-- up or log in, lib/guest-merge.ts moves their progress onto the real
-- account and deletes the guest. Anonymous users have no email, so the
-- auto-create trigger stores '' rather than violating `email not null`.

alter table public.profiles add column if not exists is_guest boolean not null default false;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, first_name, last_name, is_guest)
  values (
    new.id,
    coalesce(new.email, ''),
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'first_name',
    new.raw_user_meta_data ->> 'last_name',
    coalesce(new.is_anonymous, false)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- 51. French for English speakers -------------------------------------------------------
-- A third course. Like Cantonese, the target-language side of word_examples
-- is the `ja` column and English is `en`; there's no romanization. Content
-- lives in supabase/seeds/ (fr-general.sql for the first deck).

insert into public.courses (slug, title, target_language, source_language, description, position) values
  ('fr-for-en', 'French for English Speakers', 'fr', 'en', 'Build natural, idiomatic French vocabulary and grammar, explained for English speakers.', 3)
on conflict (slug) do nothing;

update public.courses set
  greetings = '{
    "hello":        {"text": "Salut, {name} !"},
    "welcome":      {"text": "Bienvenue, {name} !"},
    "welcome_back": {"text": "Bon retour, {name} !"},
    "morning":      {"text": "Bonjour, {name} !"},
    "afternoon":    {"text": "Bon après-midi, {name} !"},
    "evening":      {"text": "Bonsoir, {name} !"}
  }'::jsonb,
  motivations = '[
    "Every small step is still an adventure.",
    "Go at your own pace — it all adds up.",
    "Today''s step leads to tomorrow''s.",
    "Your goal is getting closer every day.",
    "You''re doing brilliantly!"
  ]'::jsonb
where slug = 'fr-for-en';

-- 52. Course level -----------------------------------------------------------------------
-- The level a learner picks when they enroll in a course — beginner,
-- intermediate or advanced. It sets how Charles Duck talks to them in the
-- daily challenge (see levelProfile in lib/daily-challenge.ts). Existing
-- enrollments become beginner, which is how Charles has always talked.

alter table public.course_enrollments
  add column if not exists level text not null default 'beginner';

alter table public.course_enrollments
  drop constraint if exists course_enrollments_level_check;
alter table public.course_enrollments
  add constraint course_enrollments_level_check check (level in ('beginner', 'intermediate', 'advanced'));

-- 53. Flagged lessons -------------------------------------------------------------------
-- A learner can flag a word or grammar point (from a review) to come back
-- to its lesson later; flagged ones are listed on the course page. Kept on
-- the learner's own progress row — every reviewed word has one — and null
-- when not flagged. When it was flagged orders the list, newest first.

alter table public.user_word_progress add column if not exists flagged_at timestamptz;

create index if not exists user_word_progress_flagged_idx
  on public.user_word_progress (user_id, flagged_at desc)
  where flagged_at is not null;

-- 54. Learning reason -------------------------------------------------------------------
-- `learning_reason`: why the learner is learning — making friends, travel,
-- work and so on — asked on sign-up/onboarding and editable on the profile
-- page. Null for accounts from before it was asked. Kept in step with
-- LEARNING_REASONS in lib/definitions.ts.

alter table public.profiles add column if not exists learning_reason text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_learning_reason_check') then
    alter table public.profiles
      add constraint profiles_learning_reason_check check (
        learning_reason in (
          'friends', 'travel', 'work', 'study', 'living_abroad', 'culture', 'family', 'fun', 'other'
        )
      );
  end if;
end;
$$;

-- 55. Welcome tour ----------------------------------------------------------------------
-- `tour_seen_at`: when the learner finished or dismissed the course page's
-- welcome tour (components/tour/app-tour.tsx). Null until then, which is
-- what starts it automatically; it can always be taken again from the
-- course page.

alter table public.profiles add column if not exists tour_seen_at timestamptz;

-- 56. Irregular verbs and a secondary word type ------------------------------------------
-- 'irregular_verb' joins the word types, and a word can have a second type
-- alongside its first (e.g. irregular verb + phrase), set from the admin
-- word form or the spreadsheet's "Secondary word type" column and shown on
-- the lesson. Kept in step with WORD_TYPES in lib/definitions.ts.

alter table public.words drop constraint if exists words_word_type_check;
alter table public.words add constraint words_word_type_check
  check (word_type is null or word_type in (
        'noun', 'verb', 'irregular_verb', 'adjective', 'adverb', 'pronoun', 'preposition',
        'conjunction', 'interjection', 'phrase', 'numeral', 'particle'
      ));

alter table public.words add column if not exists secondary_word_type text;

alter table public.words drop constraint if exists words_secondary_word_type_check;
alter table public.words add constraint words_secondary_word_type_check
  check (secondary_word_type is null or secondary_word_type in (
        'noun', 'verb', 'irregular_verb', 'adjective', 'adverb', 'pronoun', 'preposition',
        'conjunction', 'interjection', 'phrase', 'numeral', 'particle'
      ));

-- 57. Testers -----------------------------------------------------------------------------
-- A third role, 'tester': full learning access (like a member, with no
-- subscription) but none of an admin's abilities — every admin check is
-- `role = 'admin'`. Admins assign it from /dashboard/admin/users; the admin
-- role itself is still only ever set here, in the SQL editor (see section 1).
-- The original check was declared inline on the table, so Postgres named it
-- profiles_role_check.

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('user', 'tester', 'admin'));

-- 58. World map and rooms ------------------------------------------------------------------
-- A learner's world map (/dashboard/courses/<slug>/world): countries the
-- admin has set up light up on it, and opening one plays a few slides
-- (text and an image each). At the end they pick one of that country's
-- items — PNG images — to keep, and can come back for another they don't
-- own yet. Their items live in their room (/dashboard/courses/<slug>/room),
-- shared across courses, where they drag each one into place.
--
-- `map_key` is the country's key in lib/world-map.json (its ISO 3166-1
-- numeric code, or its name for the few without one). An item's x and y
-- are fractions (0–1) of the room's width and height, at its centre; z is
-- its layer (higher in front), kept as a real coordinate in case rooms
-- go 3D. The room's background is one admin-uploaded image (world_room,
-- a single row). Writes all go through the server (Prisma, which bypasses
-- RLS).

create table if not exists public.world_countries (
  id uuid primary key default gen_random_uuid(),
  map_key text not null unique,
  name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.world_country_slides (
  id uuid primary key default gen_random_uuid(),
  country_id uuid not null references public.world_countries (id) on delete cascade,
  position integer not null default 0,
  title text,
  body text not null default '',
  image_key text,
  created_at timestamptz not null default now()
);
create index if not exists world_country_slides_country_idx
  on public.world_country_slides (country_id, position);

create table if not exists public.world_items (
  id uuid primary key default gen_random_uuid(),
  country_id uuid not null references public.world_countries (id) on delete cascade,
  name text not null,
  image_key text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists world_items_country_idx on public.world_items (country_id);

create table if not exists public.user_world_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  item_id uuid not null references public.world_items (id) on delete cascade,
  x double precision not null default 0.5,
  y double precision not null default 0.5,
  z double precision not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_world_items_user_item_key unique (user_id, item_id)
);

create table if not exists public.world_room (
  id integer primary key default 1,
  background_key text,
  updated_at timestamptz not null default now(),
  constraint world_room_single_row check (id = 1)
);

alter table public.world_countries enable row level security;
alter table public.world_country_slides enable row level security;
alter table public.world_items enable row level security;
alter table public.user_world_items enable row level security;
alter table public.world_room enable row level security;

drop policy if exists "Signed-in users can view world countries" on public.world_countries;
create policy "Signed-in users can view world countries"
  on public.world_countries for select to authenticated using (true);

drop policy if exists "Signed-in users can view world slides" on public.world_country_slides;
create policy "Signed-in users can view world slides"
  on public.world_country_slides for select to authenticated using (true);

drop policy if exists "Signed-in users can view world items" on public.world_items;
create policy "Signed-in users can view world items"
  on public.world_items for select to authenticated using (true);

drop policy if exists "Users can view own world items" on public.user_world_items;
create policy "Users can view own world items"
  on public.user_world_items for select using (auth.uid() = user_id);

drop policy if exists "Signed-in users can view the world room" on public.world_room;
create policy "Signed-in users can view the world room"
  on public.world_room for select to authenticated using (true);

-- 59. Word pronunciation recordings ------------------------------------------------------
-- Optional recordings of a word (or grammar pattern) being said, one in a
-- female voice and one in a male voice, uploaded from the admin word form
-- to bunny.net (see lib/bunny.ts). Wherever the word itself is spoken —
-- the learn card, the learn-complete list, quiz and review questions — the
-- learner gets a button per recording; with neither, the browser's
-- read-through is used as before. Example sentences always use the
-- read-through.

alter table public.words add column if not exists audio_female_key text;
alter table public.words add column if not exists audio_male_key text;

-- 60. New follower emails ------------------------------------------------------------------
-- An email when someone follows you (see lib/emails/new-follower.ts and
-- `follow` in lib/actions/friends.ts) — on unless turned off in account
-- settings' email notifications, alongside the leaderboard crown email.

alter table public.profiles add column if not exists email_followed boolean not null default true;

-- 61. Linked words ---------------------------------------------------------------------------
-- Words worth meeting close together ("a" and "an", 這 and 嗰), set on the
-- admin word form or the spreadsheet's "Linked words" column. Stored one
-- way (the word whose row lists the link), read both ways: once a learner
-- learns one, the others it's linked to come up in their next learn batch,
-- or the same one (see getLearnQueueForCourse in lib/dal.ts).

create table if not exists public.word_links (
  word_id uuid not null references public.words (id) on delete cascade,
  linked_word_id uuid not null references public.words (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (word_id, linked_word_id),
  constraint word_links_not_self check (word_id <> linked_word_id)
);

create index if not exists word_links_linked_word_id_idx on public.word_links (linked_word_id);

alter table public.word_links enable row level security;

drop policy if exists "Authenticated users can view word links" on public.word_links;
create policy "Authenticated users can view word links"
  on public.word_links for select
  using (auth.role() = 'authenticated');

-- 62. Test decks ----------------------------------------------------------------------------
-- A flag for decks kept to try things out that will never go live. Only
-- admins see them, anywhere — everyone else's deck lists, learn, quiz,
-- review and daily challenge leave them out (see lib/deck-visibility.ts) —
-- and the admin course page lists them apart from the live decks.

alter table public.language_decks add column if not exists is_test boolean not null default false;

-- 63. Example sentence recordings -----------------------------------------------------------
-- Like a word's own recordings (section 59): each example sentence can have
-- one in a female voice and one in a male voice, of the sentence in the
-- language being learnt. Recorded from the admin deck page's recording
-- window (see RecordDeckAudio) and uploaded to bunny.net.

alter table public.word_examples add column if not exists audio_female_key text;
alter table public.word_examples add column if not exists audio_male_key text;

-- 64. Word listens --------------------------------------------------------------------------
-- How often learners have listened to each word: its female recording, its
-- male recording, or the browser's read-through (when it has no
-- recordings). Counted on every press of a listen button for the word
-- itself — the learn card, quiz and review prompts, the learn-complete
-- tiles (see app/api/listens) — and shown on the admin deck page.

alter table public.words add column if not exists listens_female integer not null default 0;
alter table public.words add column if not exists listens_male integer not null default 0;
alter table public.words add column if not exists listens_speech integer not null default 0;

-- 65. UK and US spellings -------------------------------------------------------------------
-- The course content is written in UK spelling. `words.us_spelling` is a
-- word's US spelling where it differs ("color" for "colour"), set on the
-- admin word form or the spreadsheet's "US spelling" column; null where
-- the two are the same.
-- `profiles.spelling_preference`: which one the learner sees ('uk' or
-- 'us'), asked on sign-up/onboarding, by a one-off prompt for accounts
-- from before it was asked (null until they answer), and editable in
-- account settings. Either spelling is accepted when typed (see
-- lib/spelling.ts).

alter table public.words add column if not exists us_spelling text;
alter table public.profiles add column if not exists spelling_preference text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_spelling_preference_check') then
    alter table public.profiles
      add constraint profiles_spelling_preference_check check (spelling_preference in ('uk', 'us'));
  end if;
end;
$$;

-- 66. Starter decks -------------------------------------------------------------------------
-- The three words a visitor learns from "Get started" on the home page,
-- before they're asked to sign up (see lib/access.ts). One per course at
-- most, kept out of every deck list — it's only ever served to guests, by
-- the learn queue (see getLearnQueueForCourse) — and only its first three
-- words (by position) are ever taught.

alter table public.language_decks add column if not exists is_starter boolean not null default false;
create unique index if not exists language_decks_one_starter_per_course
  on public.language_decks (course_id) where is_starter;

-- 67. Determiner word type ----------------------------------------------------------------
-- 'determiner' (this, every, some, a…) joins the word types, for both the
-- first and secondary type. Kept in step with WORD_TYPES in lib/options.ts.

alter table public.words drop constraint if exists words_word_type_check;
alter table public.words add constraint words_word_type_check
  check (word_type is null or word_type in (
        'noun', 'verb', 'irregular_verb', 'adjective', 'adverb', 'pronoun', 'determiner', 'preposition',
        'conjunction', 'interjection', 'phrase', 'numeral', 'particle'
      ));

alter table public.words drop constraint if exists words_secondary_word_type_check;
alter table public.words add constraint words_secondary_word_type_check
  check (secondary_word_type is null or secondary_word_type in (
        'noun', 'verb', 'irregular_verb', 'adjective', 'adverb', 'pronoun', 'determiner', 'preposition',
        'conjunction', 'interjection', 'phrase', 'numeral', 'particle'
      ));

-- 68. Uncountable noun word type ----------------------------------------------------------
-- 'uncountable_noun' (water, advice, information…) joins the word types, for
-- both the first and secondary type. Kept in step with WORD_TYPES in
-- lib/options.ts.

alter table public.words drop constraint if exists words_word_type_check;
alter table public.words add constraint words_word_type_check
  check (word_type is null or word_type in (
        'noun', 'uncountable_noun', 'verb', 'irregular_verb', 'adjective', 'adverb', 'pronoun', 'determiner',
        'preposition', 'conjunction', 'interjection', 'phrase', 'numeral', 'particle'
      ));

alter table public.words drop constraint if exists words_secondary_word_type_check;
alter table public.words add constraint words_secondary_word_type_check
  check (secondary_word_type is null or secondary_word_type in (
        'noun', 'uncountable_noun', 'verb', 'irregular_verb', 'adjective', 'adverb', 'pronoun', 'determiner',
        'preposition', 'conjunction', 'interjection', 'phrase', 'numeral', 'particle'
      ));

-- 69. Deck study time ---------------------------------------------------------------------
-- How long each learner spends on each deck, per UTC day and per kind of
-- session: 'learn' (lesson cards), 'test' (the post-learn quiz) or 'review'
-- (the scheduled review queue). Sessions mix decks, so time goes to the deck
-- of whichever word is on screen. Only counted while the tab is visible and
-- the learner has done something in the last two minutes (see
-- lib/study-time.ts); the browser sends it in small batches to
-- app/api/study-time, which adds to the day's row. Kept when progress is
-- reset — it's a record of time spent, not progress.

create table if not exists public.deck_study_time (
  user_id uuid not null references public.profiles (id) on delete cascade,
  language_deck_id uuid not null references public.language_decks (id) on delete cascade,
  day date not null,
  mode text not null check (mode in ('learn', 'test', 'review')),
  seconds integer not null default 0 check (seconds >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, language_deck_id, day, mode)
);

create index if not exists deck_study_time_deck_day_idx
  on public.deck_study_time (language_deck_id, day);

alter table public.deck_study_time enable row level security;

drop policy if exists "Users can view own deck study time" on public.deck_study_time;
create policy "Users can view own deck study time"
  on public.deck_study_time for select
  using (auth.uid() = user_id);

-- 70. Daily challenge study time ----------------------------------------------------------
-- How long each learner spends chatting with Charles Duck in the daily
-- challenge, per course and UTC day — the whole chat, including reading his
-- feedback, but not the end-of-day summary. Counted the same way as
-- deck_study_time (section 69): only while the tab is visible and the
-- learner has done something in the last two minutes. Together the two make
-- up the "hours spent learning" in the header.

create table if not exists public.challenge_study_time (
  user_id uuid not null references public.profiles (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  day date not null,
  seconds integer not null default 0 check (seconds >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, course_id, day)
);

alter table public.challenge_study_time enable row level security;

drop policy if exists "Users can view own challenge study time" on public.challenge_study_time;
create policy "Users can view own challenge study time"
  on public.challenge_study_time for select
  using (auth.uid() = user_id);

-- 71. Monthly study time ------------------------------------------------------------------
-- Time spent per learner, per deck, per month (the first of the month in
-- `month`), summed from the daily rows in deck_study_time (section 69) and
-- challenge_study_time (section 70) — a view, so the monthly figures can't
-- drift from the daily ones. Charles Duck chats aren't tied to a deck: their
-- rows have mode 'challenge' and a null language_deck_id, with the course
-- they were in. Filter on user_id, month and/or language_deck_id, e.g.
--   select month, sum(seconds) / 3600.0 as hours from study_time_monthly
--   where user_id = '…' group by month order by month;
-- security_invoker, so the tables' row level security still applies to
-- anyone reading it through the API (learners only see their own rows).

create or replace view public.study_time_monthly
with (security_invoker = true) as
select
  t.user_id,
  date_trunc('month', t.day)::date as month,
  d.course_id,
  t.language_deck_id,
  t.mode,
  sum(t.seconds)::int as seconds
from public.deck_study_time t
join public.language_decks d on d.id = t.language_deck_id
group by t.user_id, date_trunc('month', t.day), d.course_id, t.language_deck_id, t.mode
union all
select
  c.user_id,
  date_trunc('month', c.day)::date,
  c.course_id,
  null,
  'challenge',
  sum(c.seconds)::int
from public.challenge_study_time c
group by c.user_id, date_trunc('month', c.day), c.course_id;

-- 72. Recording flags ---------------------------------------------------------------------
-- An admin recording a deck's audio can flag a word or example sentence that
-- reads oddly — likely to be rewritten or removed. Flagged ones are left out
-- of recording sessions (see getDeckRecordingItems) and listed on the admin
-- "Flagged for recording" page until they're unflagged. Any recording they
-- already have is kept.

alter table public.words add column if not exists recording_flagged_at timestamptz;
alter table public.word_examples add column if not exists recording_flagged_at timestamptz;

-- 73. Upcoming decks ----------------------------------------------------------------------
-- A deck that's going live but isn't finished yet (words, pictures or
-- recordings still to do). Like a test deck, only admins see it in the app;
-- unlike one, it's meant to go live — the admin course page lists live,
-- upcoming and test decks separately, each with how ready its media is.
-- A deck is one or the other, never both.

alter table public.language_decks
  add column if not exists is_upcoming boolean not null default false;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'language_decks_upcoming_or_test_check') then
    alter table public.language_decks
      add constraint language_decks_upcoming_or_test_check check (not (is_upcoming and is_test));
  end if;
end;
$$;

-- 74. Avatar clothing ---------------------------------------------------------------------
-- Donguri's look is built from clothing layered over the mascot, replacing
-- the old one-picture-per-costume accessories (which lived only in
-- profiles.donguri_config and lib/levels.ts).
--
-- avatar_levels: the XP each level starts at, and how many clothing items
-- reaching it lets a learner choose — edited on the admin "Avatar" page.
-- A learner's level is how many levels' xp_required their XP has reached.
--
-- avatar_items: each piece of clothing — its type (`slot`), the level it's
-- available from, its image (on bunny.net), and where it sits on the
-- mascot: `x`/`y` its centre as fractions of the mascot's width/height,
-- `scale` its size as a fraction of the mascot's width. Hidden (`active`
-- false) ones can't be chosen any more; learners who own them keep them.
--
-- user_avatar_items: what each learner owns — chosen with their level's
-- picks from items at or below their level — and whether they're wearing
-- it. One worn item per slot, and a full_body item instead of a top and
-- bottoms (enforced by lib/actions/donguri.ts).

create table if not exists public.avatar_levels (
  level integer primary key check (level >= 1),
  xp_required numeric not null check (xp_required >= 0),
  picks integer not null default 1 check (picks >= 0)
);

insert into public.avatar_levels (level, xp_required, picks) values
  (1, 10, 1), (2, 50, 1), (3, 120, 1), (4, 250, 1), (5, 400, 1)
on conflict (level) do nothing;

create table if not exists public.avatar_items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slot text not null check (slot in ('head', 'eyes', 'nose', 'mouth', 'top', 'bottoms', 'feet', 'full_body')),
  level integer not null default 1 check (level >= 1),
  image_key text not null,
  x double precision not null default 0.5,
  y double precision not null default 0.5,
  scale double precision not null default 0.4 check (scale > 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_avatar_items (
  user_id uuid not null references public.profiles (id) on delete cascade,
  item_id uuid not null references public.avatar_items (id) on delete cascade,
  worn boolean not null default false,
  acquired_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

create index if not exists user_avatar_items_worn_idx
  on public.user_avatar_items (user_id) where worn;

alter table public.avatar_levels enable row level security;
alter table public.avatar_items enable row level security;
alter table public.user_avatar_items enable row level security;

drop policy if exists "Anyone can view avatar levels" on public.avatar_levels;
create policy "Anyone can view avatar levels" on public.avatar_levels for select using (true);
drop policy if exists "Anyone can view avatar items" on public.avatar_items;
create policy "Anyone can view avatar items" on public.avatar_items for select using (true);
drop policy if exists "Users can view own avatar items" on public.user_avatar_items;
create policy "Users can view own avatar items" on public.user_avatar_items for select using (auth.uid() = user_id);

-- The old accessories are retired: their keys come out of every profile's
-- donguri_config, and each learner's current level is recorded as already
-- celebrated, so nobody gets a level-up pop-up for a level they reached
-- before this — they choose their clothing from the profile page instead.
update public.profiles p
set donguri_config =
  (coalesce(p.donguri_config, '{}'::jsonb) - 'unlockedAccessories' - 'equippedAccessory' - 'canChooseOutfit')
  || jsonb_build_object('celebratedLevel', (select count(*) from public.avatar_levels l where l.xp_required <= p.xp))
where jsonb_typeof(p.donguri_config) = 'object'
  and p.donguri_config ?| array['unlockedAccessories', 'equippedAccessory', 'canChooseOutfit'];

-- 75. Belt clothing type ------------------------------------------------------------------
-- A belt, drawn over the top, bottoms or full-body item, and worn with any
-- of them (see AVATAR_SLOTS in lib/levels.ts).

alter table public.avatar_items drop constraint if exists avatar_items_slot_check;
alter table public.avatar_items
  add constraint avatar_items_slot_check
  check (slot in ('head', 'eyes', 'nose', 'mouth', 'top', 'bottoms', 'belt', 'feet', 'full_body'));

-- 76. Flipping clothing -------------------------------------------------------------------
-- Draws an item's picture mirrored left to right, around its own centre — so
-- one picture can face either way (set on the admin "Avatar" page).

alter table public.avatar_items add column if not exists flip boolean not null default false;

-- 77. Flipping clothing vertically --------------------------------------------------------
-- Like `flip` (section 76, left to right), but upside down — around the
-- item's own centre. Either or both.

alter table public.avatar_items add column if not exists flip_vertical boolean not null default false;

-- 78. Clothing stacking order -------------------------------------------------------------
-- Where an item sits in the stack: 0 or more is drawn over Donguri, below 0
-- behind it (a cape, wings, a tail). Higher numbers go on top; items with
-- the same number keep the usual order by type (see AVATAR_SLOTS in
-- lib/levels.ts).

alter table public.avatar_items add column if not exists stack_order integer not null default 0;
alter table public.avatar_items drop constraint if exists avatar_items_stack_order_check;
alter table public.avatar_items
  add constraint avatar_items_stack_order_check check (stack_order between -10 and 10);

-- 79. Deck tier and level -----------------------------------------------------------------
-- How the deck library's Explore tab sorts decks: `tier` 'core' (the main
-- decks for a level) or 'extra' (optional ones to explore more), and
-- `level` 1–9 — shown as TOEIC 100–900 on English courses, "Level 1–9"
-- elsewhere (see deckLevelLabel in lib/options.ts). Null level: not sorted
-- into one yet. Every existing deck starts as core. (`level` became
-- `levels` in section 80.)

alter table public.language_decks add column if not exists tier text not null default 'core';
alter table public.language_decks drop constraint if exists language_decks_tier_check;
alter table public.language_decks
  add constraint language_decks_tier_check check (tier in ('core', 'extra'));
alter table public.language_decks add column if not exists level smallint;
alter table public.language_decks drop constraint if exists language_decks_level_check;
alter table public.language_decks
  add constraint language_decks_level_check check (level is null or level between 1 and 9);

-- 80. A deck across several levels --------------------------------------------------------
-- Replaces section 79's single `level` with `levels`, so one deck can be
-- listed under more than one level in the deck library (e.g. TOEIC 200 and
-- 300). Empty: not sorted into a level yet. Each 1–9, as before.

alter table public.language_decks add column if not exists levels smallint[] not null default '{}';
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'language_decks' and column_name = 'level') then
    update public.language_decks set levels = array[level] where level is not null and levels = '{}';
    alter table public.language_decks drop column level;
  end if;
end $$;
alter table public.language_decks drop constraint if exists language_decks_levels_check;
alter table public.language_decks
  add constraint language_decks_levels_check check (levels <@ array[1, 2, 3, 4, 5, 6, 7, 8, 9]::smallint[]);

-- 81. Daily challenge conversations (version 2, on trial) -------------------------------
-- A longer daily chat with Charles Duck built around a topic and a few
-- learnt words, alongside the original three-attempt challenge (which stays
-- the default while this is tested — see the version tabs on the daily
-- challenge page). One conversation per learner, course and UTC day. The
-- server keeps the whole chat (`turns`), so a learner can leave and come
-- back to it. Finishing one also saves a daily_challenge_attempts row with
-- version 2, so streaks, badges, XP history and the end-of-day summary see
-- it like any other challenge.

alter table public.daily_challenge_attempts
  add column if not exists version smallint not null default 1;

create table if not exists public.challenge_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  challenge_date date not null,
  -- The topic, target words, focus and difficulty it was planned with.
  plan jsonb not null,
  -- Every message, Charles's and the learner's, with each reply's check.
  turns jsonb not null default '[]'::jsonb,
  -- How many steps of help the learner asked for, in all.
  help_used smallint not null default 0,
  status text not null default 'active' check (status in ('active', 'finished')),
  -- The end-of-chat report card, once finished.
  report jsonb,
  attempt_id uuid references public.daily_challenge_attempts (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (user_id, course_id, challenge_date)
);

alter table public.challenge_conversations enable row level security;

drop policy if exists "Users can view own challenge conversations" on public.challenge_conversations;
create policy "Users can view own challenge conversations"
  on public.challenge_conversations for select
  using (auth.uid() = user_id);

-- Small, harmless things Charles has learnt about a learner in their chats
-- ("has a sister called Mai", "likes ramen"), so he can follow up next
-- time. Learners can see and clear them from the conversation page.
create table if not exists public.learner_facts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  fact text not null check (char_length(fact) between 1 and 200),
  created_at timestamptz not null default now()
);

create index if not exists learner_facts_user_course_idx
  on public.learner_facts (user_id, course_id, created_at desc);

alter table public.learner_facts enable row level security;

drop policy if exists "Users can view own learner facts" on public.learner_facts;
create policy "Users can view own learner facts"
  on public.learner_facts for select
  using (auth.uid() = user_id);

-- Sentences a learner kept from their conversations — one of their own, or
-- a more natural version from the report — to look back on.
create table if not exists public.saved_sentences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  text text not null check (char_length(text) between 1 and 500),
  romanization text,
  translation text,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists saved_sentences_user_course_idx
  on public.saved_sentences (user_id, course_id, created_at desc);

alter table public.saved_sentences enable row level security;

drop policy if exists "Users can view own saved sentences" on public.saved_sentences;
create policy "Users can view own saved sentences"
  on public.saved_sentences for select
  using (auth.uid() = user_id);

-- 82. Proper noun word type ---------------------------------------------------------------
-- 'proper_noun' (London, Monday, Japan…) joins the word types, for both the
-- first and secondary type. Kept in step with WORD_TYPES in lib/options.ts.

alter table public.words drop constraint if exists words_word_type_check;
alter table public.words add constraint words_word_type_check
  check (word_type is null or word_type in (
        'noun', 'uncountable_noun', 'proper_noun', 'verb', 'irregular_verb', 'adjective', 'adverb', 'pronoun',
        'determiner', 'preposition', 'conjunction', 'interjection', 'phrase', 'numeral', 'particle'
      ));

alter table public.words drop constraint if exists words_secondary_word_type_check;
alter table public.words add constraint words_secondary_word_type_check
  check (secondary_word_type is null or secondary_word_type in (
        'noun', 'uncountable_noun', 'proper_noun', 'verb', 'irregular_verb', 'adjective', 'adverb', 'pronoun',
        'determiner', 'preposition', 'conjunction', 'interjection', 'phrase', 'numeral', 'particle'
      ));

-- 83. TOEIC level and study time ------------------------------------------------------------
-- Asked on sign-up and onboarding (see TOEIC_LEVELS and STUDY_TIMES in
-- lib/options.ts). `toeic_level`: where the learner thinks they are, as a
-- CEFR band ('a1' … 'c1', shown with its TOEIC score range) or 'not_sure'.
-- `study_time`: when they'd rather study. Both null for accounts from
-- before they were asked.

alter table public.profiles add column if not exists toeic_level text;
alter table public.profiles add column if not exists study_time text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_toeic_level_check') then
    alter table public.profiles
      add constraint profiles_toeic_level_check
      check (toeic_level in ('a1', 'a2', 'b1', 'b2', 'c1', 'not_sure'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_study_time_check') then
    alter table public.profiles
      add constraint profiles_study_time_check
      check (study_time in ('morning', 'lunchtime', 'afternoon', 'evening', 'late_night', 'varies'));
  end if;
end;
$$;

-- 84. Several learning reasons ------------------------------------------------------------
-- `learning_reasons`: every reason the learner picked on sign-up/onboarding
-- or the profile page — they can choose more than one now. Empty for
-- accounts from before it was asked. `learning_reason` (section 54) is
-- kept, holding the first of them, for what reads a single reason (the
-- daily challenge's setting, older deployments). Kept in step with
-- LEARNING_REASONS in lib/options.ts.

alter table public.profiles add column if not exists learning_reasons text[] not null default '{}';

update public.profiles
set learning_reasons = array[learning_reason]
where learning_reason is not null and learning_reasons = '{}';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_learning_reasons_check') then
    alter table public.profiles
      add constraint profiles_learning_reasons_check check (
        learning_reasons <@ array[
          'friends', 'travel', 'work', 'study', 'living_abroad', 'culture', 'family', 'fun', 'other'
        ]::text[]
      );
  end if;
end;
$$;

-- 85. Several study times -----------------------------------------------------------------
-- `study_times`: every time of day the learner said they'd like to study
-- (sign-up/onboarding) — they can pick more than one now. Empty for
-- accounts from before it was asked. `study_time` (section 83) is kept,
-- holding the first of them, for deployments that still read one. Kept in
-- step with STUDY_TIMES in lib/options.ts.

alter table public.profiles add column if not exists study_times text[] not null default '{}';

update public.profiles
set study_times = array[study_time]
where study_time is not null and study_times = '{}';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_study_times_check') then
    alter table public.profiles
      add constraint profiles_study_times_check check (
        study_times <@ array['morning', 'lunchtime', 'afternoon', 'evening', 'late_night', 'varies']::text[]
      );
  end if;
end;
$$;

-- 86. Voice recorders ---------------------------------------------------------------------
-- Who recorded each pronunciation. `voice_recorders` is the list of names
-- admins pick from in the recording window (see RecordDeckAudio), added to
-- as new people record. `recordings` ties a recording's bunny.net key (as
-- on words.audio_female_key etc. — one file can be on several words in
-- copied decks) to who recorded it. Recordings from before this have no
-- row. Admin-only: read and written through Prisma, so no policies.

create table if not exists public.voice_recorders (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  created_at timestamptz not null default now()
);

create unique index if not exists voice_recorders_name_key
  on public.voice_recorders (lower(btrim(name)));

alter table public.voice_recorders enable row level security;

create table if not exists public.recordings (
  audio_key text primary key,
  recorder_id uuid references public.voice_recorders (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists recordings_recorder_idx on public.recordings (recorder_id);

alter table public.recordings enable row level security;

-- 87. Avatar item drawn area --------------------------------------------------------------
-- `content_box`: where an item's picture actually has something drawn,
-- as [left, top, right, bottom] fractions of the square it's drawn in
-- (letterboxing included — see DonguriMascot). Worked out from the picture
-- when it's uploaded (lib/avatar-content-box.ts). The frame around a
-- dressed Donguri is fitted to this rather than the whole square, so a
-- wide picture's empty top and bottom (trousers, a skateboard) don't lift
-- him off the floor. Empty: not measured — the whole square counts.

alter table public.avatar_items add column if not exists content_box double precision[] not null default '{}';

alter table public.avatar_items drop constraint if exists avatar_items_content_box_check;
alter table public.avatar_items
  add constraint avatar_items_content_box_check check (cardinality(content_box) in (0, 4));

-- 88. Prefecture -------------------------------------------------------------------------
-- Where in Japan the learner lives — one of the 47 prefectures, or
-- 'outside_japan' (see PREFECTURES in lib/options.ts). Asked on sign-up
-- and onboarding, changeable on the profile page; for the prefecture
-- leaderboards. Null for accounts from before it was asked.

alter table public.profiles add column if not exists prefecture text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_prefecture_check') then
    alter table public.profiles
      add constraint profiles_prefecture_check
      check (prefecture in (
        'hokkaido', 'aomori', 'iwate', 'miyagi', 'akita', 'yamagata',
        'fukushima', 'ibaraki', 'tochigi', 'gunma', 'saitama', 'chiba',
        'tokyo', 'kanagawa', 'niigata', 'toyama', 'ishikawa', 'fukui',
        'yamanashi', 'nagano', 'gifu', 'shizuoka', 'aichi', 'mie',
        'shiga', 'kyoto', 'osaka', 'hyogo', 'nara', 'wakayama',
        'tottori', 'shimane', 'okayama', 'hiroshima', 'yamaguchi', 'tokushima',
        'kagawa', 'ehime', 'kochi', 'fukuoka', 'saga', 'nagasaki',
        'kumamoto', 'oita', 'miyazaki', 'kagoshima', 'okinawa', 'outside_japan', 'other'
      ));
  end if;
end;
$$;

create index if not exists profiles_prefecture_idx on public.profiles (prefecture) where prefecture is not null;

-- 89. Prefecture: other ------------------------------------------------------------------
-- 'other' alongside 'outside_japan', for anyone none of the choices fits
-- (or who'd rather not say). Section 88's check is replaced to allow it.

alter table public.profiles drop constraint if exists profiles_prefecture_check;
alter table public.profiles
  add constraint profiles_prefecture_check
  check (prefecture in (
    'hokkaido', 'aomori', 'iwate', 'miyagi', 'akita', 'yamagata',
    'fukushima', 'ibaraki', 'tochigi', 'gunma', 'saitama', 'chiba',
    'tokyo', 'kanagawa', 'niigata', 'toyama', 'ishikawa', 'fukui',
    'yamanashi', 'nagano', 'gifu', 'shizuoka', 'aichi', 'mie',
    'shiga', 'kyoto', 'osaka', 'hyogo', 'nara', 'wakayama',
    'tottori', 'shimane', 'okayama', 'hiroshima', 'yamaguchi', 'tokushima',
    'kagawa', 'ehime', 'kochi', 'fukuoka', 'saga', 'nagasaki',
    'kumamoto', 'oita', 'miyazaki', 'kagoshima', 'okinawa', 'outside_japan',
    'other'
  ));

-- 90. Lessons ----------------------------------------------------------------------------
-- Hand-built lessons attached to a deck (see lib/lessons.ts), made in the
-- admin lesson builder: an ordered list of blocks — titles, text in both
-- languages, translation lists, recorded audio and little tests — stored
-- as JSON (`blocks`, see LessonBlock in lib/lesson-types.ts). Learners
-- open them from the deck page and the course page; finishing one the
-- first time awards `xp_reward` and puts words into their review queue:
-- the course words the admin picked (`review_word_ids`), and the lesson's
-- own translation rows marked for review, kept as words in a hidden
-- per-course deck (`language_decks.is_lesson_items`, never listed) so the
-- review queue treats them like any other word. `words.lesson_id` says
-- which lesson made a word there.

create table if not exists public.lessons (
  id uuid primary key default gen_random_uuid(),
  language_deck_id uuid not null references public.language_decks (id) on delete cascade,
  title text not null,
  position integer not null default 0,
  blocks jsonb not null default '[]'::jsonb,
  review_word_ids uuid[] not null default '{}',
  xp_reward integer not null default 10 check (xp_reward between 0 and 1000),
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists lessons_deck_idx on public.lessons (language_deck_id, position);

alter table public.lessons enable row level security;

create table if not exists public.lesson_completions (
  user_id uuid not null references public.profiles (id) on delete cascade,
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  completed_at timestamptz not null default now(),
  correct integer not null default 0,
  total integer not null default 0,
  primary key (user_id, lesson_id)
);

alter table public.lesson_completions enable row level security;

alter table public.language_decks add column if not exists is_lesson_items boolean not null default false;

create unique index if not exists language_decks_one_lesson_items_per_course
  on public.language_decks (course_id) where is_lesson_items;

alter table public.words add column if not exists lesson_id uuid references public.lessons (id) on delete set null;

create index if not exists words_lesson_idx on public.words (lesson_id) where lesson_id is not null;

-- 91. Lessons: all answers right to finish ---------------------------------------------
-- When set, a learner has to get every test question in the lesson right
-- (retrying wrong ones) before they can finish it and earn its XP.

alter table public.lessons add column if not exists require_all_correct boolean not null default false;

-- 92. Lesson study time ----------------------------------------------------------------
-- Time spent on hand-built lessons (section 90) counts towards the "hours
-- spent learning" too: kept in deck_study_time (section 69) under the
-- lesson's deck, with its own mode.

alter table public.deck_study_time drop constraint if exists deck_study_time_mode_check;
alter table public.deck_study_time add constraint deck_study_time_mode_check
  check (mode in ('learn', 'test', 'review', 'lesson'));

-- 93. Lesson titles in the learner's language -------------------------------------------
-- A lesson's title in the course's source language (Japanese on en-for-ja),
-- shown in its place when the app is in that language. Empty for none.

alter table public.lessons add column if not exists title_source text not null default '';

-- 94. Lessons stand alone ------------------------------------------------------------------
-- Lessons belong to the course, not a deck: a handful per course, opened
-- from the course's Lessons page in any order. Their review items are now
-- only their own review cards (`review_cards`, LessonQuestion[] — see
-- lib/lesson-types.ts), each kept as a word in the course's hidden
-- lesson-items deck (section 90) with the question itself in
-- `words.lesson_card`, so the review queue schedules it like any other word
-- and asks it as written. Picked course words (`review_word_ids`) and
-- translation rows marked for review are gone.

alter table public.lessons add column if not exists course_id uuid references public.courses (id) on delete cascade;

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'lessons' and column_name = 'language_deck_id'
  ) then
    update public.lessons l set course_id = d.course_id
    from public.language_decks d
    where d.id = l.language_deck_id and l.course_id is null;
  end if;
end $$;

alter table public.lessons alter column course_id set not null;

-- `language_deck_id` and `review_word_ids` are no longer used, but kept
-- (nullable) until every environment sharing this database runs the
-- course-level code: older deploys still read them. Drop them after that.
alter table public.lessons alter column language_deck_id drop not null;

-- Until then, a lesson made by older code (deck only) gets its deck's course.
create or replace function public.lessons_fill_course_id() returns trigger language plpgsql as $f$
begin
  if new.course_id is null and new.language_deck_id is not null then
    select course_id into new.course_id from public.language_decks where id = new.language_deck_id;
  end if;
  return new;
end $f$;
drop trigger if exists lessons_fill_course_id on public.lessons;
create trigger lessons_fill_course_id before insert on public.lessons
  for each row execute function public.lessons_fill_course_id();
alter table public.lessons add column if not exists review_cards jsonb not null default '[]'::jsonb;
create index if not exists lessons_course_idx on public.lessons (course_id, position);

alter table public.words add column if not exists lesson_card jsonb;

-- 95. Lesson "Test yourself" -------------------------------------------------------------
-- A lesson's practice questions, in sets (LessonPracticeSet[] — see
-- lib/lesson-types.ts): shown in the lesson page's own Test yourself tab,
-- unscored, rather than as blocks in the lesson. Any "practice" blocks
-- saved before this are moved over.

alter table public.lessons add column if not exists practice jsonb not null default '[]'::jsonb;

update public.lessons l
set practice = l.practice || coalesce((
      select jsonb_agg(jsonb_build_object('id', b->'id', 'title', b->'title', 'questions', b->'questions') order by ord)
      from jsonb_array_elements(l.blocks) with ordinality as x(b, ord)
      where b->>'type' = 'practice'
    ), '[]'::jsonb),
    blocks = coalesce((
      select jsonb_agg(b order by ord)
      from jsonb_array_elements(l.blocks) with ordinality as x(b, ord)
      where b->>'type' <> 'practice'
    ), '[]'::jsonb)
where exists (select 1 from jsonb_array_elements(l.blocks) b where b->>'type' = 'practice');
