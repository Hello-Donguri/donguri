"use server";

import { revalidatePath } from "next/cache";
import { addWordToReviewQueue, type AddToReviewResult } from "@/lib/dal";

// The public lesson page's "Add to review queue" button (see
// AddToReviewButton). The ids come from the client, so addWordToReviewQueue
// re-checks the word is public and the visitor signed in.
export async function addLessonToReviewQueue(courseSlug: string, wordId: string): Promise<AddToReviewResult> {
  const result = await addWordToReviewQueue(courseSlug, wordId);
  if (result.ok) {
    revalidatePath("/courses/[slug]/lessons/[lesson]", "page");
    revalidatePath(`/dashboard/courses/${courseSlug}`);
  }
  return result;
}
