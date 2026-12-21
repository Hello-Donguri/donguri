import "server-only";

import { prisma } from "@/lib/prisma";
import { Prisma } from "@/generated/prisma/client";

// What the admin Analytics page (app/dashboard/admin/analytics) shows: how
// learners use the app, from the app's own tables — alongside Google
// Analytics, which only sees page views. Days are UTC days, as the study
// time tables record them.
//
// Staff (admins and testers) are left out unless asked for, so trying
// things out doesn't count as use.

export const ANALYTICS_RANGES = [7, 30, 90] as const;
export type AnalyticsRange = (typeof ANALYTICS_RANGES)[number];

export type StudyMode = "learn" | "test" | "review" | "challenge";

export type DailyPoint = {
  day: string; // YYYY-MM-DD
  minutes: Record<StudyMode, number>;
  activeLearners: number;
  signUps: number;
  guests: number;
};

export type DeckRow = {
  id: string;
  courseSlug: string;
  courseTitle: string;
  title: string;
  words: number;
  recorded: number;
  learnersOn: number;
  learnersStudied: number;
  minutes: number;
  wordsStarted: number;
};

export type LearnerRow = {
  id: string;
  name: string;
  isGuest: boolean;
  minutes: number;
  activeDays: number;
  xp: number;
  wordsStarted: number;
};

export type HardWord = {
  id: string;
  term: string;
  translation: string;
  deckTitle: string;
  answers: number;
  accuracy: number;
};

// How a word does as a daily challenge target, across both versions:
// how often it was set, used (not skipped, for the original; worked into
// the chat, for the conversation), used well, and the average score of the
// challenges it was in.
export type ChallengeWord = {
  term: string;
  translation: string | null;
  targeted: number;
  used: number;
  usedWell: number;
  skipped: number;
  averageScore: number | null;
};

export type Breakdown = { key: string | null; count: number }[];

export type Analytics = {
  range: AnalyticsRange;
  includeStaff: boolean;
  today: {
    minutes: number;
    activeLearners: number;
    signUps: number;
    reviews: number;
  };
  period: {
    activeLearners: number;
    activeGuests: number;
    returning: number;
    minutes: number;
    signUps: number;
    guests: number;
    reviews: number;
    reviewAccuracy: number | null;
    wordsStarted: number;
    challenges: number;
    xp: number;
    badges: number;
  };
  // Distinct learners active in the last 1, 7 and 30 days, whatever the range.
  dau: number;
  wau: number;
  mau: number;
  totals: {
    accounts: number;
    guests: number;
    members: number;
    trialing: number;
    staff: number;
  };
  daily: DailyPoint[];
  minutesByMode: Record<StudyMode, number>;
  decks: DeckRow[];
  topLearners: LearnerRow[];
  hardWords: HardWord[];
  challengeWords: ChallengeWord[];
  courses: { slug: string; title: string; enrolled: number; left: number; activeLearners: number }[];
  reasons: Breakdown;
  nativeLanguages: Breakdown;
  levels: Breakdown;
};

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function daysAgo(n: number): string {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() - n);
  return isoDay(date);
}

const minutes = (seconds: number | bigint | null) => Math.round(Number(seconds ?? 0) / 60);

export function parseRange(value: string | undefined): AnalyticsRange {
  const n = Number(value);
  return (ANALYTICS_RANGES as readonly number[]).includes(n) ? (n as AnalyticsRange) : 30;
}

export async function getAnalytics(range: AnalyticsRange, includeStaff: boolean): Promise<Analytics> {
  const today = daysAgo(0);
  const start = daysAgo(range - 1);
  // Wide enough for the monthly active count, whatever the range.
  const activityStart = daysAgo(Math.max(range, 30) - 1);

  // Who counts: learners (guests included) — and staff, when asked.
  const counted = includeStaff ? Prisma.sql`true` : Prisma.sql`p.role = 'user'`;
  const utcDay = (column: Prisma.Sql) => Prisma.sql`(${column} at time zone 'UTC')::date`;

  const [
    activityRows,
    deckMinutes,
    challengeMinutes,
    signUpRows,
    reviewRows,
    periodRows,
    totalsRows,
    deckRows,
    learnerRows,
    hardWordRows,
    challengeWordRows,
    courseRows,
    reasonRows,
    languageRows,
    levelRows,
  ] = await Promise.all([
    // Every (learner, day) with any sign of studying.
    prisma.$queryRaw<{ user_id: string; day: Date; is_guest: boolean }[]>`
      select a.user_id, a.day, p.is_guest from (
        select user_id, ${utcDay(Prisma.sql`created_at`)} as day from public.xp_events
          where created_at >= ${activityStart}::date
        union select user_id, ${utcDay(Prisma.sql`created_at`)} from public.review_events
          where created_at >= ${activityStart}::date
        union select user_id, day from public.deck_study_time where day >= ${activityStart}::date
        union select user_id, day from public.challenge_study_time where day >= ${activityStart}::date
        union select user_id, challenge_date from public.daily_challenge_attempts
          where challenge_date >= ${activityStart}::date
      ) a
      join public.profiles p on p.id = a.user_id
      where ${counted}`,
    prisma.$queryRaw<{ day: Date; mode: string; seconds: bigint }[]>`
      select t.day, t.mode, sum(t.seconds)::bigint as seconds
      from public.deck_study_time t join public.profiles p on p.id = t.user_id
      where t.day >= ${start}::date and ${counted}
      group by 1, 2`,
    prisma.$queryRaw<{ day: Date; seconds: bigint }[]>`
      select t.day, sum(t.seconds)::bigint as seconds
      from public.challenge_study_time t join public.profiles p on p.id = t.user_id
      where t.day >= ${start}::date and ${counted}
      group by 1`,
    // Accounts made each day; guests counted apart. (A guest who signs up
    // keeps their row, so they count from the day they first came.)
    prisma.$queryRaw<{ day: Date; accounts: number; guests: number }[]>`
      select ${utcDay(Prisma.sql`p.created_at`)} as day,
        count(*) filter (where not p.is_guest)::int as accounts,
        count(*) filter (where p.is_guest)::int as guests
      from public.profiles p
      where p.created_at >= ${start}::date and ${counted}
      group by 1`,
    prisma.$queryRaw<{ today: number; total: number; correct: number }[]>`
      select
        count(*) filter (where ${utcDay(Prisma.sql`r.created_at`)} = ${today}::date)::int as today,
        count(*)::int as total,
        count(*) filter (where r.correct)::int as correct
      from public.review_events r join public.profiles p on p.id = r.user_id
      where r.created_at >= ${start}::date and ${counted}`,
    prisma.$queryRaw<{ words_started: number; challenges: number; xp: number; badges: number }[]>`
      select
        (select count(*) from public.user_word_progress w join public.profiles p on p.id = w.user_id
          where w.introduced_at >= ${start}::date and ${counted})::int as words_started,
        (select count(*) from public.daily_challenge_attempts c join public.profiles p on p.id = c.user_id
          where c.challenge_date >= ${start}::date and not c.skipped and ${counted})::int as challenges,
        (select coalesce(sum(x.amount), 0) from public.xp_events x join public.profiles p on p.id = x.user_id
          where x.created_at >= ${start}::date and ${counted})::float as xp,
        (select count(*) from public.user_badges b join public.profiles p on p.id = b.user_id
          where b.awarded_at >= ${start}::date and ${counted})::int as badges`,
    prisma.$queryRaw<{ accounts: number; guests: number; members: number; trialing: number; staff: number }[]>`
      select
        count(*) filter (where not p.is_guest)::int as accounts,
        count(*) filter (where p.is_guest)::int as guests,
        count(*) filter (where p.role = 'user' and s.status in ('trialing', 'active', 'past_due'))::int as members,
        count(*) filter (where p.role = 'user' and s.status = 'trialing')::int as trialing,
        count(*) filter (where p.role in ('admin', 'tester'))::int as staff
      from public.profiles p left join public.subscriptions s on s.user_id = p.id`,
    prisma.$queryRaw<
      {
        id: string;
        course_slug: string;
        course_title: string;
        title: string;
        words: number;
        recorded: number;
        learners_on: number;
        learners_studied: number;
        seconds: bigint;
        words_started: number;
      }[]
    >`
      select d.id, c.slug as course_slug, c.title as course_title, d.title,
        (select count(*) from public.words w where w.language_deck_id = d.id and w.active)::int as words,
        (select count(*) from public.words w where w.language_deck_id = d.id and w.active
          and (w.audio_female_key is not null or w.audio_male_key is not null))::int as recorded,
        (select count(*) from public.user_deck_activations a join public.profiles p on p.id = a.user_id
          where a.language_deck_id = d.id and a.active and ${counted})::int as learners_on,
        (select count(distinct t.user_id) from public.deck_study_time t join public.profiles p on p.id = t.user_id
          where t.language_deck_id = d.id and t.day >= ${start}::date and ${counted})::int as learners_studied,
        (select coalesce(sum(t.seconds), 0) from public.deck_study_time t join public.profiles p on p.id = t.user_id
          where t.language_deck_id = d.id and t.day >= ${start}::date and ${counted})::bigint as seconds,
        (select count(*) from public.user_word_progress u join public.words w on w.id = u.word_id
          join public.profiles p on p.id = u.user_id
          where w.language_deck_id = d.id and ${counted})::int as words_started
      from public.language_decks d join public.courses c on c.id = d.course_id
      -- Live decks only: not test, staged (upcoming) or the guest starter.
      where c.active and d.active and not d.is_test and not d.is_upcoming and not d.is_starter
      order by c.position, d.position`,
    // The learners who studied longest in the range.
    prisma.$queryRaw<
      {
        id: string;
        username: string | null;
        full_name: string | null;
        email: string;
        is_guest: boolean;
        seconds: bigint;
        active_days: number;
        xp: number;
        words_started: number;
      }[]
    >`
      with time as (
        select user_id, sum(seconds) as seconds, count(distinct day) as days from (
          select user_id, day, seconds from public.deck_study_time where day >= ${start}::date
          union all
          select user_id, day, seconds from public.challenge_study_time where day >= ${start}::date
        ) s group by user_id
      )
      select p.id, p.username, p.full_name, p.email, p.is_guest,
        time.seconds::bigint as seconds, time.days::int as active_days,
        (select coalesce(sum(amount), 0) from public.xp_events x
          where x.user_id = p.id and x.created_at >= ${start}::date)::float as xp,
        (select count(*) from public.user_word_progress u
          where u.user_id = p.id and u.introduced_at >= ${start}::date)::int as words_started
      from time join public.profiles p on p.id = time.user_id
      where ${counted}
      order by time.seconds desc
      limit 10`,
    // The words most often got wrong in reviews (with enough answers to tell).
    prisma.$queryRaw<
      { id: string; term: string; translation: string; deck_title: string; answers: number; correct: number }[]
    >`
      select w.id, w.term, w.translation, d.title as deck_title,
        count(*)::int as answers, count(*) filter (where r.correct)::int as correct
      from public.review_events r
      join public.profiles p on p.id = r.user_id
      join public.words w on w.id = r.word_id
      join public.language_decks d on d.id = w.language_deck_id
      where r.created_at >= ${start}::date and ${counted}
        and d.active and not d.is_test and not d.is_upcoming and not d.is_starter
      group by w.id, w.term, w.translation, d.title
      having count(*) >= 5
      order by count(*) filter (where r.correct)::float / count(*), count(*) desc
      limit 10`,
    // Daily challenge targets that rarely get used — the ones that don't fit
    // a conversation. The original challenge's attempts by term; the
    // conversation's from each finished chat's report.
    prisma.$queryRaw<
      {
        term: string;
        translation: string | null;
        targeted: number;
        used: number;
        used_well: number;
        skipped: number;
        average_score: number | null;
      }[]
    >`
      select x.term, max(x.translation) as translation, count(*)::int as targeted,
        count(*) filter (where x.used)::int as used,
        count(*) filter (where x.correct)::int as used_well,
        count(*) filter (where x.skipped)::int as skipped,
        avg(x.score)::float as average_score
      from (
        select w.term, w.translation, coalesce((t->>'used')::boolean, false) as used,
          coalesce((t->>'correct')::boolean, false) as correct, false as skipped,
          (a.grammar_score + a.naturalness_score + a.relevance_score + a.complexity_score) / 4.0 as score
        from public.challenge_conversations c
        join public.profiles p on p.id = c.user_id
        left join public.daily_challenge_attempts a on a.id = c.attempt_id
        cross join lateral jsonb_array_elements(coalesce(c.report->'targets', '[]'::jsonb)) t
        join public.words w on w.id = (t->>'wordId')::uuid
        where c.status = 'finished' and c.challenge_date >= ${start}::date and ${counted}
        union all
        select term, null, not a.skipped, false, a.skipped,
          (a.grammar_score + a.naturalness_score + a.relevance_score + a.complexity_score) / 4.0
        from public.daily_challenge_attempts a
        join public.profiles p on p.id = a.user_id
        cross join unnest(a.target_terms) as term
        where a.version = 1 and a.challenge_date >= ${start}::date and ${counted}
      ) x
      group by x.term
      having count(*) >= 2
      order by count(*) filter (where x.used)::float / count(*), count(*) desc
      limit 12`,
    prisma.$queryRaw<{ slug: string; title: string; enrolled: number; left: number; active_learners: number }[]>`
      select c.slug, c.title,
        count(*) filter (where p.id is not null and e.unenrolled_at is null and ${counted})::int as enrolled,
        count(*) filter (where p.id is not null and e.unenrolled_at is not null and ${counted})::int as left,
        count(*) filter (where p.id is not null and e.unenrolled_at is null
          and e.last_activity_date >= ${start}::date and ${counted})::int as active_learners
      from public.courses c
      left join public.course_enrollments e on e.course_id = c.id
      left join public.profiles p on p.id = e.user_id
      where c.active
      group by c.id, c.slug, c.title, c.position
      order by c.position`,
    prisma.$queryRaw<{ key: string | null; count: number }[]>`
      select r.reason as key, count(*)::int as count from public.profiles p
      -- Every reason each learner picked (so the counts can add up to more
      -- than the learners); accounts from before several could be picked
      -- have just the one, or none.
      left join lateral unnest(
        case when cardinality(p.learning_reasons) > 0 then p.learning_reasons else array[p.learning_reason] end
      ) as r(reason) on true
      where not p.is_guest and ${counted} group by 1 order by 2 desc`,
    prisma.$queryRaw<{ key: string | null; count: number }[]>`
      select p.native_language as key, count(*)::int as count from public.profiles p
      where not p.is_guest and ${counted} group by 1 order by 2 desc`,
    prisma.$queryRaw<{ key: string | null; count: number }[]>`
      select e.level as key, count(*)::int as count
      from public.course_enrollments e join public.profiles p on p.id = e.user_id
      where e.unenrolled_at is null and ${counted} group by 1 order by 2 desc`,
  ]);

  // Activity: per day, the range, and the rolling 1/7/30-day counts.
  const activeByDay = new Map<string, Set<string>>();
  const activeInRange = new Map<string, { days: number; isGuest: boolean }>();
  const dauSet = new Set<string>();
  const wauSet = new Set<string>();
  const mauSet = new Set<string>();
  const weekStart = daysAgo(6);
  for (const row of activityRows) {
    const day = isoDay(row.day);
    if (!activeByDay.has(day)) activeByDay.set(day, new Set());
    activeByDay.get(day)!.add(row.user_id);
    if (day === today) dauSet.add(row.user_id);
    if (day >= weekStart) wauSet.add(row.user_id);
    mauSet.add(row.user_id);
    if (day >= start) {
      const seen = activeInRange.get(row.user_id);
      activeInRange.set(row.user_id, { days: (seen?.days ?? 0) + 1, isGuest: row.is_guest });
    }
  }

  const daily: DailyPoint[] = [];
  for (let i = range - 1; i >= 0; i -= 1) {
    daily.push({
      day: daysAgo(i),
      minutes: { learn: 0, test: 0, review: 0, challenge: 0 },
      activeLearners: activeByDay.get(daysAgo(i))?.size ?? 0,
      signUps: 0,
      guests: 0,
    });
  }
  const pointFor = new Map(daily.map((point) => [point.day, point]));
  // Seconds first, rounded to minutes once summed.
  const seconds = new Map<string, Record<StudyMode, number>>();
  const addSeconds = (day: Date, mode: StudyMode, value: bigint) => {
    const key = isoDay(day);
    if (!seconds.has(key)) seconds.set(key, { learn: 0, test: 0, review: 0, challenge: 0 });
    seconds.get(key)![mode] += Number(value);
  };
  for (const row of deckMinutes) {
    if (row.mode === "learn" || row.mode === "test" || row.mode === "review") addSeconds(row.day, row.mode, row.seconds);
  }
  for (const row of challengeMinutes) addSeconds(row.day, "challenge", row.seconds);
  const byModeSeconds: Record<StudyMode, number> = { learn: 0, test: 0, review: 0, challenge: 0 };
  for (const [day, modes] of seconds) {
    const point = pointFor.get(day);
    for (const mode of Object.keys(modes) as StudyMode[]) {
      byModeSeconds[mode] += modes[mode];
      if (point) point.minutes[mode] = minutes(modes[mode]);
    }
  }
  for (const row of signUpRows) {
    const point = pointFor.get(isoDay(row.day));
    if (point) {
      point.signUps = row.accounts;
      point.guests = row.guests;
    }
  }

  const minutesByMode: Record<StudyMode, number> = {
    learn: minutes(byModeSeconds.learn),
    test: minutes(byModeSeconds.test),
    review: minutes(byModeSeconds.review),
    challenge: minutes(byModeSeconds.challenge),
  };
  const todaySeconds = seconds.get(today);
  const reviews = reviewRows[0] ?? { today: 0, total: 0, correct: 0 };
  const period = periodRows[0] ?? { words_started: 0, challenges: 0, xp: 0, badges: 0 };
  const inRange = [...activeInRange.values()];

  return {
    range,
    includeStaff,
    today: {
      minutes: todaySeconds ? minutes(Object.values(todaySeconds).reduce((a, b) => a + b, 0)) : 0,
      activeLearners: dauSet.size,
      signUps: pointFor.get(today)?.signUps ?? 0,
      reviews: reviews.today,
    },
    period: {
      activeLearners: inRange.length,
      activeGuests: inRange.filter((entry) => entry.isGuest).length,
      returning: inRange.filter((entry) => entry.days >= 2).length,
      minutes: minutes(Object.values(byModeSeconds).reduce((a, b) => a + b, 0)),
      signUps: daily.reduce((sum, point) => sum + point.signUps, 0),
      guests: daily.reduce((sum, point) => sum + point.guests, 0),
      reviews: reviews.total,
      reviewAccuracy: reviews.total > 0 ? reviews.correct / reviews.total : null,
      wordsStarted: period.words_started,
      challenges: period.challenges,
      xp: Math.round(period.xp),
      badges: period.badges,
    },
    dau: dauSet.size,
    wau: wauSet.size,
    mau: mauSet.size,
    totals: totalsRows[0] ?? { accounts: 0, guests: 0, members: 0, trialing: 0, staff: 0 },
    daily,
    minutesByMode,
    decks: deckRows.map((row) => ({
      id: row.id,
      courseSlug: row.course_slug,
      courseTitle: row.course_title,
      title: row.title,
      words: row.words,
      recorded: row.recorded,
      learnersOn: row.learners_on,
      learnersStudied: row.learners_studied,
      minutes: minutes(row.seconds),
      wordsStarted: row.words_started,
    })),
    topLearners: learnerRows.map((row) => ({
      id: row.id,
      name: row.username ? `@${row.username}` : (row.full_name ?? (row.is_guest ? "" : row.email)),
      isGuest: row.is_guest,
      minutes: minutes(row.seconds),
      activeDays: row.active_days,
      xp: Math.round(row.xp),
      wordsStarted: row.words_started,
    })),
    hardWords: hardWordRows.map((row) => ({
      id: row.id,
      term: row.term,
      translation: row.translation,
      deckTitle: row.deck_title,
      answers: row.answers,
      accuracy: row.correct / row.answers,
    })),
    challengeWords: challengeWordRows.map((row) => ({
      term: row.term,
      translation: row.translation,
      targeted: row.targeted,
      used: row.used,
      usedWell: row.used_well,
      skipped: row.skipped,
      averageScore: row.average_score,
    })),
    courses: courseRows.map((row) => ({
      slug: row.slug,
      title: row.title,
      enrolled: row.enrolled,
      left: row.left,
      activeLearners: row.active_learners,
    })),
    reasons: reasonRows,
    nativeLanguages: languageRows,
    levels: levelRows,
  };
}
