"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { buildLessonAudioKey, imageUrl, uploadImage } from "@/lib/bunny";
import { requireAdminProfile } from "@/lib/dal";
import { LessonDraftSchema } from "@/lib/lesson-schema";
import type { LessonDraft, LessonReviewCard } from "@/lib/lesson-types";
import { ensureLessonItemsDeck, syncReviewCards } from "@/lib/lessons";
import { prisma } from "@/lib/prisma";

// The admin side of hand-built lessons (see lib/lessons.ts): making,
// saving, ordering and deleting them, and their recordings.

// The course's admin page, where its lessons are listed.
function adminCoursePath(courseSlug: string) {
  return `/dashboard/admin/courses/${courseSlug}`;
}

function revalidateLessons(courseSlug: string) {
  revalidatePath(adminCoursePath(courseSlug), "layout");
  revalidatePath(`/dashboard/courses/${courseSlug}`, "layout");
}

// A new, empty draft at the end of the course's lessons — then off to the
// builder.
export async function createLesson(courseId: string): Promise<void> {
  await requireAdminProfile();
  const course = await prisma.course.findUniqueOrThrow({ where: { id: courseId }, select: { slug: true } });
  // Where its study time is kept, even before it has any review cards.
  await ensureLessonItemsDeck(courseId);
  const last = await prisma.lesson.aggregate({ where: { courseId }, _max: { position: true } });
  const lesson = await prisma.lesson.create({
    data: { courseId, title: "New lesson", position: (last._max?.position ?? 0) + 1 },
    select: { id: true },
  });
  redirect(`${adminCoursePath(course.slug)}/lessons/${lesson.id}`);
}

export type SaveLessonResult =
  | { ok: true; reviewCards: LessonReviewCard[]; savedAt: string }
  | { ok: false; error: string };

// The builder's Save: checked against LessonDraftSchema, its review cards
// brought in step with the words they're kept as (see syncReviewCards),
// then stored. Hands back the cards with their word ids, so the builder
// keeps them.
export async function saveLesson(lessonId: string, draft: LessonDraft): Promise<SaveLessonResult> {
  await requireAdminProfile();
  const parsed = LessonDraftSchema.safeParse(draft);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Something in the lesson isn't valid." };
  }

  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    select: { courseId: true, course: { select: { slug: true } } },
  });
  if (!lesson) return { ok: false, error: "This lesson no longer exists." };

  const reviewCards = await syncReviewCards(lessonId, lesson.courseId, parsed.data.reviewCards as LessonReviewCard[]);
  const saved = await prisma.lesson.update({
    where: { id: lessonId },
    data: {
      title: parsed.data.title,
      titleSource: parsed.data.titleSource,
      xpReward: parsed.data.xpReward,
      requireAllCorrect: parsed.data.requireAllCorrect,
      published: parsed.data.published,
      blocks: parsed.data.blocks,
      practice: parsed.data.practice,
      reviewCards,
      updatedAt: new Date(),
    },
    select: { updatedAt: true },
  });

  revalidateLessons(lesson.course.slug);
  return { ok: true, reviewCards, savedAt: saved.updatedAt.toISOString() };
}

// Gone for good — its completions with it. Its review cards are switched
// off (learners keep their history on them) rather than deleted.
export async function deleteLesson(lessonId: string): Promise<void> {
  await requireAdminProfile();
  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    select: { course: { select: { slug: true } } },
  });
  if (!lesson) return;
  await prisma.$transaction([
    prisma.word.updateMany({ where: { lessonId }, data: { active: false } }),
    prisma.lesson.delete({ where: { id: lessonId } }),
  ]);
  revalidateLessons(lesson.course.slug);
}

// The course's lesson order, after one's moved.
export async function reorderLessons(courseId: string, lessonIds: string[]): Promise<void> {
  await requireAdminProfile();
  const course = await prisma.course.findUniqueOrThrow({ where: { id: courseId }, select: { slug: true } });
  await prisma.$transaction(
    lessonIds.map((id, index) => prisma.lesson.updateMany({ where: { id, courseId }, data: { position: index + 1 } })),
  );
  revalidateLessons(course.slug);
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
