"use server";

import { getCourseStreakState, requireProfile } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { toUTCDateString } from "@/lib/srs";

// The streak celebration (see StreakCelebration): once today has its first
// activity in a course — a word learnt, a review, a daily challenge — the
// streak has gone up, and the next screen that asks is shown it, once.
// The day it was last shown is kept per course in the profile's
// donguri_config (`celebratedStreak: { [courseId]: "YYYY-MM-DD" }`), set in
// the same statement that checks it, so two screens (or tabs) asking at
// once can't both show it. Null when there's nothing to show.
export async function claimStreakCelebration(courseSlug: string): Promise<{ streak: number } | null> {
  const { userId, courseId, currentStreak, activeToday } = await getCourseStreakState(courseSlug);
  if (!activeToday || currentStreak < 1) return null;

  const today = toUTCDateString(new Date());
  const claimed = await prisma.$queryRaw<{ id: string }[]>`
    update public.profiles
    set donguri_config = coalesce(donguri_config, '{}'::jsonb) || jsonb_build_object(
      'celebratedStreak',
      coalesce(donguri_config->'celebratedStreak', '{}'::jsonb) || jsonb_build_object(${courseId}::text, ${today}::text)
    )
    where id = ${userId}::uuid
      and coalesce(donguri_config->'celebratedStreak'->>${courseId}::text, '') <> ${today}
    returning id
  `;
  return claimed.length > 0 ? { streak: currentStreak } : null;
}

// Dev mode: forgets that today's celebration was shown in this course, so
// the real one shows again the next time a screen asks (the course page,
// or a finished session). The streak itself isn't touched.
export async function devResetStreakCelebration(courseSlug: string): Promise<void> {
  const profile = await requireProfile();
  if (profile.role !== "admin") throw new Error("Admins only.");
  const { userId, courseId } = await getCourseStreakState(courseSlug);
  await prisma.$executeRaw`
    update public.profiles
    set donguri_config = donguri_config #- array['celebratedStreak', ${courseId}::text]
    where id = ${userId}::uuid and donguri_config is not null
  `;
}

// Dev mode: the course's streak right now, for previewing the celebration
// at the next day's count.
export async function devCurrentStreak(courseSlug: string): Promise<number> {
  const profile = await requireProfile();
  if (profile.role !== "admin") throw new Error("Admins only.");
  return (await getCourseStreakState(courseSlug)).currentStreak;
}
