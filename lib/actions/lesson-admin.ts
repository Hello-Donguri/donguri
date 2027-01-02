"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { buildLessonAudioKey, imageUrl, uploadImage } from "@/lib/bunny";
import { requireAdminProfile } from "@/lib/dal";
import { LessonDraftSchema } from "@/lib/lesson-schema";
import type { LessonBlock, LessonDraft } from "@/lib/lesson-types";
import { syncLessonCards } from "@/lib/lessons";
import { prisma } from "@/lib/prisma";

// The admin side of hand-built lessons (see lib/lessons.ts): making,
// saving, ordering and deleting them, and their recordings.

function adminDeckPath(courseSlug: string, deckId: string) {
  return `/dashboard/admin/courses/${courseSlug}/categories/${deckId}`;
}

async function deckWithCourse(languageDeckId: string) {
  return prisma.languageDeck.findUniqueOrThrow({
    where: { id: languageDeckId },
    select: { id: true, courseId: true, course: { select: { slug: true } } },
  });
}

// A new, empty draft at the end of the deck's lessons — then off to the
// builder.
export async function createLesson(languageDeckId: string): Promise<void> {
  await requireAdminProfile();
  const deck = await deckWithCourse(languageDeckId);
  const last = await prisma.lesson.aggregate({ where: { languageDeckId }, _max: { position: true } });
  const lesson = await prisma.lesson.create({
    data: { languageDeckId, title: "New lesson", position: (last._max.position ?? 0) + 1 },
    select: { id: true },
  });
  redirect(`${adminDeckPath(deck.course.slug, deck.id)}/lessons/${lesson.id}`);
}

export type SaveLessonResult =
  | { ok: true; blocks: LessonBlock[]; savedAt: string }
  | { ok: false; error: string };

// The builder's Save: checked against LessonDraftSchema, the lesson's own
// review cards brought in step with its translation rows (see
// syncLessonCards), then stored. Hands back the blocks with those cards'
// word ids, so the builder keeps them.
export async function saveLesson(lessonId: string, draft: LessonDraft): Promise<SaveLessonResult> {
  await requireAdminProfile();
  const parsed = LessonDraftSchema.safeParse(draft);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Something in the lesson isn't valid." };
  }

  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    select: { languageDeck: { select: { id: true, courseId: true, course: { select: { slug: true } } } } },
  });
  if (!lesson) return { ok: false, error: "This lesson no longer exists." };
  const { languageDeck } = lesson;

  // Picked review words must be in this course (and not its hidden cards).
  const words = await prisma.word.findMany({
    where: {
      id: { in: parsed.data.reviewWordIds },
      languageDeck: { courseId: languageDeck.courseId, isLessonItems: false },
    },
    select: { id: true },
  });
  const valid = new Set(words.map((word) => word.id));

  const blocks = await syncLessonCards(lessonId, languageDeck.courseId, parsed.data.blocks as LessonBlock[]);
  const saved = await prisma.lesson.update({
    where: { id: lessonId },
    data: {
      title: parsed.data.title,
      titleSource: parsed.data.titleSource,
      xpReward: parsed.data.xpReward,
      requireAllCorrect: parsed.data.requireAllCorrect,
      published: parsed.data.published,
      reviewWordIds: parsed.data.reviewWordIds.filter((id) => valid.has(id)),
      blocks,
      updatedAt: new Date(),
    },
    select: { updatedAt: true },
  });

  revalidatePath(adminDeckPath(languageDeck.course.slug, languageDeck.id));
  revalidatePath(`/dashboard/courses/${languageDeck.course.slug}`, "layout");
  return { ok: true, blocks, savedAt: saved.updatedAt.toISOString() };
}

// Gone for good — its completions with it. Its own review cards are
// switched off (learners keep their history on them) rather than deleted.
export async function deleteLesson(lessonId: string): Promise<void> {
  await requireAdminProfile();
  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    select: { languageDeck: { select: { id: true, course: { select: { slug: true } } } } },
  });
  if (!lesson) return;
  await prisma.$transaction([
    prisma.word.updateMany({ where: { lessonId }, data: { active: false } }),
    prisma.lesson.delete({ where: { id: lessonId } }),
  ]);
  revalidatePath(adminDeckPath(lesson.languageDeck.course.slug, lesson.languageDeck.id));
  revalidatePath(`/dashboard/courses/${lesson.languageDeck.course.slug}`, "layout");
}

// The deck page's lesson order, after one's moved up or down.
export async function reorderLessons(languageDeckId: string, lessonIds: string[]): Promise<void> {
  await requireAdminProfile();
  const deck = await deckWithCourse(languageDeckId);
  await prisma.$transaction(
    lessonIds.map((id, index) =>
      prisma.lesson.updateMany({ where: { id, languageDeckId }, data: { position: index + 1 } }),
    ),
  );
  revalidatePath(adminDeckPath(deck.course.slug, deck.id));
  revalidatePath(`/dashboard/courses/${deck.course.slug}`, "layout");
}

const MAX_AUDIO_BYTES = 20 * 1024 * 1024;

// A recording for an audio block — made in the builder, or a file — stored
// under the lessons' own folder (see buildLessonAudioKey). Hands back its
// key, which the block keeps, and its URL to play it back.
export async function uploadLessonAudio(
  formData: FormData,
): Promise<{ key: string; url: string } | { error: string }> {
  await requireAdminProfile();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "No recording to upload." };
  if (!file.type.startsWith("audio/")) return { error: "That isn't an audio file." };
  if (file.size > MAX_AUDIO_BYTES) return { error: "That recording is too long (20MB at most)." };

  let key: string;
  try {
    key = buildLessonAudioKey(file.type.split(";")[0]);
  } catch {
    return { error: "That audio format isn't supported. Try MP3, M4A, WAV or OGG." };
  }
  try {
    await uploadImage(file, key);
  } catch (error) {
    console.error("Lesson audio upload failed:", error);
    return { error: "The upload failed. Try again." };
  }
  return { key, url: imageUrl(key) };
}
