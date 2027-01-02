"use server";

import { revalidatePath } from "next/cache";
import { deleteUnusedAudio } from "@/lib/audio-cleanup";
import { requireAdminProfile } from "@/lib/dal";
import { prisma } from "@/lib/prisma";

const COLUMN = { female: "audioFemaleKey", male: "audioMaleKey" } as const;

// Removes one recording from the admin Audio page: taken off its word or
// example sentence (which goes back to needing that voice recorded), then
// its file deleted from bunny.net and who recorded it forgotten, once
// nothing else uses it (see deleteUnusedAudio). Only if it's still the
// recording there — `audioKey` is the one the page showed.
export async function removeRecording(
  target: "word" | "example",
  id: string,
  voice: "female" | "male",
  audioKey: string,
): Promise<{ ok: true } | { error: string }> {
  await requireAdminProfile();
  if ((target !== "word" && target !== "example") || (voice !== "female" && voice !== "male")) {
    return { error: "That isn't a recording." };
  }
  const column = COLUMN[voice];
  const where = { id, [column]: audioKey };
  const data = { [column]: null };
  const updated =
    target === "word"
      ? await prisma.word.updateMany({ where, data })
      : await prisma.wordExample.updateMany({ where, data });
  if (updated.count === 0) return { error: "That recording has already changed — refresh the page." };

  await deleteUnusedAudio([audioKey]);

  const word =
    target === "word"
      ? await prisma.word.findUnique({ where: { id }, select: { languageDeckId: true, languageDeck: { select: { course: { select: { slug: true } } } } } })
      : (
          await prisma.wordExample.findUnique({
            where: { id },
            select: { word: { select: { languageDeckId: true, languageDeck: { select: { course: { select: { slug: true } } } } } } },
          })
        )?.word;
  if (word) {
    const slug = word.languageDeck.course.slug;
    revalidatePath(`/dashboard/admin/courses/${slug}/categories/${word.languageDeckId}`);
    revalidatePath(`/dashboard/courses/${slug}/decks/${word.languageDeckId}`);
  }
  revalidatePath("/dashboard/admin/audio");
  return { ok: true };
}
