"use server";

import { revalidatePath } from "next/cache";
import { completeLessonFor, uncompleteLessonsFor, type LessonCompleteResult } from "@/lib/lessons";

// A learner finishing a lesson (see completeLessonFor): XP and review items
// the first time. The score (first tries) comes from the page, so it's only
// kept as a record; `answers` (each question's final answer) is checked
// when the lesson needs every answer right.
export async function completeLesson(
  courseSlug: string,
  lessonId: string,
  score: { correct: number; total: number },
  answers: Record<string, string>,
): Promise<LessonCompleteResult> {
  const result = await completeLessonFor(courseSlug, lessonId, score, answers);
  if (result.firstTime) revalidatePath(`/dashboard/courses/${courseSlug}`, "layout");
  return result;
}

// Dev mode, admins only (see uncompleteLessonsFor): mark lessons — or
// every lesson in the course, with null — as not done.
export async function devUncompleteLessons(courseSlug: string, lessonIds: string[] | null): Promise<number> {
  const count = await uncompleteLessonsFor(courseSlug, lessonIds);
  revalidatePath(`/dashboard/courses/${courseSlug}`, "layout");
  return count;
}
