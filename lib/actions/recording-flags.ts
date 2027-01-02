"use server";

import { revalidatePath } from "next/cache";
import { requireAdminProfile } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { deleteUnusedAudio } from "@/lib/audio-cleanup";
import { deleteWord } from "@/lib/actions/admin-content";
import type { RecordingTarget } from "@/lib/definitions";

// Flags (or unflags) a word or example sentence that reads oddly while
// recording a deck's audio. Flagged ones drop out of recording sessions and
// are listed on /dashboard/admin/recording-flags until unflagged — see
// section 72 of supabase/schema.sql. Recordings they already have are kept.
export async function setRecordingFlag(
  target: RecordingTarget,
  id: string,
  flagged: boolean,
): Promise<{ ok: boolean }> {
  await requireAdminProfile();
  const recordingFlaggedAt = flagged ? new Date() : null;
  const { count } =
    target === "word"
      ? await prisma.word.updateMany({ where: { id }, data: { recordingFlaggedAt } })
      : await prisma.wordExample.updateMany({ where: { id }, data: { recordingFlaggedAt } });

  revalidatePath("/dashboard/admin/recording-flags");
  revalidatePath("/dashboard/admin/courses/[courseSlug]/categories/[languageDeckId]", "page");
  return { ok: count > 0 };
}

// Deletes a flagged word or example sentence outright, from the flagged
// lists (see RemoveFlaggedButton, which asks first). A word goes with
// everything on it, learners' progress included (see deleteWord); a
// sentence just leaves its word. Their recordings are deleted from bunny.net
// once nothing uses them (see deleteUnusedAudio).
export async function removeFlaggedRecordingItem(target: RecordingTarget, id: string): Promise<void> {
  await requireAdminProfile();
  if (target === "word") {
    await deleteWord(id);
  } else {
    const example = await prisma.wordExample.findUnique({
      where: { id },
      select: {
        audioFemaleKey: true,
        audioMaleKey: true,
        word: { select: { languageDeckId: true, languageDeck: { select: { course: { select: { slug: true } } } } } },
      },
    });
    if (!example) return;
    await prisma.wordExample.deleteMany({ where: { id } });
    await deleteUnusedAudio([example.audioFemaleKey, example.audioMaleKey]);
    const { slug } = example.word.languageDeck.course;
    revalidatePath(`/dashboard/courses/${slug}/decks/${example.word.languageDeckId}`);
  }
  revalidatePath("/dashboard/admin/recording-flags");
  revalidatePath("/dashboard/admin/courses/[courseSlug]/categories/[languageDeckId]", "page");
}
