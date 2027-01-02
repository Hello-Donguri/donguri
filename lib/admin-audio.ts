import "server-only";

import { imageUrl } from "@/lib/bunny";
import { requireAdminProfile } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@/generated/prisma/client";

// The admin Audio page's data: every pronunciation recording — a word's or
// an example sentence's, in either voice — with who recorded it (see
// Recording, section 86 of supabase/schema.sql) where that was saved.
// Recordings made before recorders were tracked, or without picking one,
// have none ("Unknown").

export const AUDIO_PAGE_SIZE = 50;

export type AdminRecording = {
  audioKey: string;
  url: string;
  target: "word" | "example";
  // The word's or sentence's id (what Remove takes), and the word it's on.
  id: string;
  voice: "female" | "male";
  // What's said: the word, or the sentence in the language being learnt.
  text: string;
  // The sentence's translation; for a word, its meaning.
  translation: string;
  word: { id: string; term: string };
  deck: { id: string; title: string };
  course: { slug: string; title: string };
  recorder: { id: string; name: string } | null;
  recordedAt: Date | null;
};

export type AudioFilters = {
  // A recorder's id, "unknown" for none saved, or empty for everyone.
  recorder: string;
  voice: "" | "female" | "male";
  target: "" | "word" | "example";
  q: string;
  page: number;
};

export type RecorderSummary = { id: string | null; name: string | null; count: number };

type Row = {
  audio_key: string;
  target: "word" | "example";
  id: string;
  voice: "female" | "male";
  text: string;
  translation: string;
  word_id: string;
  term: string;
  deck_id: string;
  deck_title: string;
  course_slug: string;
  course_title: string;
  recorder_id: string | null;
  recorder_name: string | null;
  recorded_at: Date | null;
};

// Every recording in use, one row each: a word's two voices and each
// example's two, with the course's target language picking which side of
// a sentence is said.
const ALL_RECORDINGS = Prisma.sql`
  select a.*, r.recorder_id, vr.name as recorder_name, r.created_at as recorded_at
  from (
    select v.key as audio_key, 'word' as target, w.id, v.voice, w.term as text, w.translation,
           w.id as word_id, w.term, d.id as deck_id, d.title as deck_title, c.slug as course_slug, c.title as course_title
    from public.words w
    join public.language_decks d on d.id = w.language_deck_id
    join public.courses c on c.id = d.course_id
    cross join lateral (values ('female', w.audio_female_key), ('male', w.audio_male_key)) as v(voice, key)
    where v.key is not null
    union all
    select v.key, 'example', e.id, v.voice,
           case when c.target_language = 'en' then e.en else e.ja end,
           case when c.target_language = 'en' then e.ja else e.en end,
           w.id, w.term, d.id, d.title, c.slug, c.title
    from public.word_examples e
    join public.words w on w.id = e.word_id
    join public.language_decks d on d.id = w.language_deck_id
    join public.courses c on c.id = d.course_id
    cross join lateral (values ('female', e.audio_female_key), ('male', e.audio_male_key)) as v(voice, key)
    where v.key is not null
  ) a
  left join public.recordings r on r.audio_key = a.audio_key
  left join public.voice_recorders vr on vr.id = r.recorder_id
`;

function whereFor(filters: AudioFilters): Prisma.Sql {
  const conditions: Prisma.Sql[] = [];
  if (filters.recorder === "unknown") conditions.push(Prisma.sql`recorder_id is null`);
  else if (filters.recorder) conditions.push(Prisma.sql`recorder_id = ${filters.recorder}::uuid`);
  if (filters.voice) conditions.push(Prisma.sql`voice = ${filters.voice}`);
  if (filters.target) conditions.push(Prisma.sql`target = ${filters.target}`);
  const q = filters.q.trim();
  if (q) {
    const like = `%${q.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
    conditions.push(Prisma.sql`(text ilike ${like} or term ilike ${like} or translation ilike ${like})`);
  }
  return conditions.length > 0 ? Prisma.sql`where ${Prisma.join(conditions, " and ")}` : Prisma.empty;
}

// One page of recordings matching the filters — newest recorded first,
// then the unknown ones by word — and how many match in all.
export async function getAdminRecordings(filters: AudioFilters): Promise<{ recordings: AdminRecording[]; total: number }> {
  await requireAdminProfile();
  const where = whereFor(filters);
  const offset = Math.max(0, filters.page - 1) * AUDIO_PAGE_SIZE;
  const [rows, [count]] = await Promise.all([
    prisma.$queryRaw<Row[]>`
      select * from (${ALL_RECORDINGS}) x ${where}
      order by recorded_at desc nulls last, term, target desc, text, voice
      limit ${AUDIO_PAGE_SIZE} offset ${offset}
    `,
    prisma.$queryRaw<{ total: bigint }[]>`select count(*) as total from (${ALL_RECORDINGS}) x ${where}`,
  ]);
  return {
    total: Number(count?.total ?? 0),
    recordings: rows.map((row) => ({
      audioKey: row.audio_key,
      url: imageUrl(row.audio_key),
      target: row.target,
      id: row.id,
      voice: row.voice,
      text: row.text,
      translation: row.translation,
      word: { id: row.word_id, term: row.term },
      deck: { id: row.deck_id, title: row.deck_title },
      course: { slug: row.course_slug, title: row.course_title },
      recorder: row.recorder_id ? { id: row.recorder_id, name: row.recorder_name ?? "" } : null,
      recordedAt: row.recorded_at,
    })),
  };
}

// How many recordings each recorder has made (and how many have no
// recorder), most first — the page's recorder chips.
export async function getRecorderSummary(): Promise<RecorderSummary[]> {
  await requireAdminProfile();
  const [rows, recorders] = await Promise.all([
    prisma.$queryRaw<{ recorder_id: string | null; count: bigint }[]>`
      select recorder_id, count(*) as count from (${ALL_RECORDINGS}) x group by recorder_id
    `,
    prisma.voiceRecorder.findMany({ select: { id: true, name: true } }),
  ]);
  const counts = new Map(rows.map((row) => [row.recorder_id, Number(row.count)]));
  return [
    ...recorders.map((recorder) => ({ id: recorder.id, name: recorder.name, count: counts.get(recorder.id) ?? 0 })),
    { id: null, name: null, count: counts.get(null) ?? 0 },
  ].sort((a, b) => b.count - a.count);
}
