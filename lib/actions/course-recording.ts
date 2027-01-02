"use server";

import { getCourseRecordingItems } from "@/lib/dal";
import type { RecordingItem } from "@/lib/definitions";

// Everything to record across a course's live and upcoming decks — loaded
// only when an admin asks for it (see CourseRecording), as a whole course's
// words and sentences is a lot to put in every page load.
export async function loadCourseRecordingItems(courseSlug: string): Promise<RecordingItem[]> {
  return getCourseRecordingItems(courseSlug);
}
