import { connection, type NextRequest } from "next/server";
import { getProfile } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import type { StudyMode } from "@/lib/study-time";

const MODES: readonly StudyMode[] = ["learn", "test", "review", "challenge", "lesson"];
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// The browser sends every 30 seconds, so anything much bigger than that is
// not a real reading; a few minutes leaves room for a delayed send.
const MAX_SECONDS_PER_ENTRY = 300;
const MAX_ENTRIES = 50;

// Seconds spent studying (see useStudyTime), added to today's totals. For
// learn, test and review, each entry is a word, and its time goes to that
// word's deck in deck_study_time; for "challenge" (chatting with Charles
// Duck), it's a course slug, and goes to challenge_study_time. Only
// signed-in learners are counted.
export async function POST(request: NextRequest) {
  await connection();
  const profile = await getProfile();
  if (!profile) return new Response(null, { status: 204 });

  const body = (await request.json().catch(() => null)) as { mode?: unknown; entries?: unknown } | null;
  const mode = body?.mode as StudyMode;
  if (!MODES.includes(mode) || !Array.isArray(body?.entries)) {
    return new Response(null, { status: 400 });
  }

  // Seconds per id, merging repeats.
  const perId = new Map<string, number>();
  for (const entry of body.entries.slice(0, MAX_ENTRIES)) {
    const { id, seconds } = (entry ?? {}) as { id?: unknown; seconds?: unknown };
    if (typeof id !== "string" || id.length === 0 || id.length > 200) continue;
    if (mode !== "challenge" && !UUID_PATTERN.test(id)) continue;
    if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds <= 0) continue;
    const total = (perId.get(id) ?? 0) + Math.round(seconds);
    perId.set(id, Math.min(total, MAX_SECONDS_PER_ENTRY));
  }
  if (perId.size === 0) return new Response(null, { status: 204 });

  const ids = [...perId.keys()];
  const seconds = [...perId.values()];

  if (mode === "challenge") {
    // By course slug; an unknown slug drops out of the join.
    await prisma.$executeRaw`
      insert into public.challenge_study_time (user_id, course_id, day, seconds)
      select ${profile.id}::uuid, c.id, (now() at time zone 'utc')::date, sum(e.seconds)::int
      from unnest(${ids}::text[], ${seconds}::int[]) as e(slug, seconds)
      join public.courses c on c.slug = e.slug
      group by c.id
      on conflict (user_id, course_id, day)
      do update set seconds = challenge_study_time.seconds + excluded.seconds, updated_at = now()
    `;
  } else if (mode === "lesson") {
    // By lesson, added to its course's hidden lesson-items deck (see
    // ensureLessonItemsDeck); lessons since deleted drop out.
    await prisma.$executeRaw`
      insert into public.deck_study_time (user_id, language_deck_id, day, mode, seconds)
      select ${profile.id}::uuid, d.id, (now() at time zone 'utc')::date, 'lesson', sum(e.seconds)::int
      from unnest(${ids}::uuid[], ${seconds}::int[]) as e(lesson_id, seconds)
      join public.lessons l on l.id = e.lesson_id
      join public.language_decks d on d.course_id = l.course_id and d.is_lesson_items
      group by d.id
      on conflict (user_id, language_deck_id, day, mode)
      do update set seconds = deck_study_time.seconds + excluded.seconds, updated_at = now()
    `;
  } else {
    // Grouped by deck; words since deleted drop out of the join.
    await prisma.$executeRaw`
      insert into public.deck_study_time (user_id, language_deck_id, day, mode, seconds)
      select ${profile.id}::uuid, w.language_deck_id, (now() at time zone 'utc')::date, ${mode}, sum(e.seconds)::int
      from unnest(${ids}::uuid[], ${seconds}::int[]) as e(word_id, seconds)
      join public.words w on w.id = e.word_id
      group by w.language_deck_id
      on conflict (user_id, language_deck_id, day, mode)
      do update set seconds = deck_study_time.seconds + excluded.seconds, updated_at = now()
    `;
  }
  return new Response(null, { status: 204 });
}
