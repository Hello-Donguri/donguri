"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { startOfUTCDay } from "@/lib/srs";

// The daily challenge itself is the conversation with Charles Duck (see
// lib/actions/conversation.ts); this is its admin reset.

// "layout" scope too: the header's XP/level badge lives in the shared
// dashboard layout, not just the pages under this exact path.
function revalidateChallengePaths(courseSlug: string) {
  revalidatePath(`/dashboard/courses/${courseSlug}`);
  revalidatePath(`/dashboard/courses/${courseSlug}/daily-challenge`);
  revalidatePath("/dashboard", "layout");
}

// Admin tool (the Admin menu's "Reset daily challenges", and dev mode's
// automatic reset): deletes the caller's attempts for today — in one
// course, or every course when `courseSlug` is null — so the daily cap
// stops getting in the way while testing, and takes back the XP they
// earned, with a negative xp_events row so weekly totals stay in step with
// `profiles.xp`. Re-guarded here, not just hidden in the UI, since server
// actions are callable directly.
export async function resetDailyChallengeToday(
  courseSlug: string | null,
): Promise<{ ok: boolean }> {
  const profile = await requireProfile();
  if (profile.role !== "admin") return { ok: false };

  let courseId: string | undefined;
  if (courseSlug) {
    const course = await prisma.course.findFirst({
      where: { slug: courseSlug },
      select: { id: true },
    });
    if (!course) return { ok: false };
    courseId = course.id;
  }

  const where = {
    userId: profile.id,
    ...(courseId ? { courseId } : {}),
    challengeDate: startOfUTCDay(new Date()),
  };
  try {
    const { _sum } = await prisma.dailyChallengeAttempt.aggregate({
      where,
      _sum: { xpEarned: true },
    });
    const xpToRemove = Math.min(_sum.xpEarned ?? 0, profile.xp);

    await prisma.$transaction([
      // Today's conversation (version 2) goes too, so it can be started
      // afresh.
      prisma.challengeConversation.deleteMany({ where }),
      prisma.dailyChallengeAttempt.deleteMany({ where }),
      ...(xpToRemove > 0
        ? [
            prisma.profile.update({
              where: { id: profile.id },
              data: { xp: { decrement: xpToRemove } },
            }),
            prisma.xpEvent.create({
              data: { userId: profile.id, amount: -xpToRemove },
            }),
          ]
        : []),
    ]);
  } catch (error) {
    console.error("Daily challenge reset failed:", error);
    return { ok: false };
  }

  if (courseSlug) revalidateChallengePaths(courseSlug);
  else revalidatePath("/dashboard", "layout");
  return { ok: true };
}
