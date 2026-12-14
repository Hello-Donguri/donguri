"use client";

import { useState, useTransition } from "react";
import { Loader2, Mic } from "lucide-react";
import { RecordDeckAudio } from "@/components/admin/record-deck-audio";
import { Button } from "@/components/ui/button";
import { useTranslations } from "@/components/i18n/locale-provider";
import { loadCourseRecordingItems } from "@/lib/actions/course-recording";
import type { RecordingItem } from "@/lib/definitions";

// Recording words and sentences from every live and upcoming deck in the
// course at once (test decks left out), shuffled together — the same
// recording windows as a deck page's (see RecordDeckAudio), one per voice.
// The items load when first asked for.
export function CourseRecording({ courseSlug, courseTitle }: { courseSlug: string; courseTitle: string }) {
  const t = useTranslations();
  const [items, setItems] = useState<RecordingItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const load = () =>
    startTransition(async () => {
      setError(null);
      const loaded = await loadCourseRecordingItems(courseSlug).catch(() => null);
      if (loaded) setItems(loaded);
      else setError(t("course_recording.failed", "Couldn't load the words. Try again."));
    });

  const title = t("course_recording.title", "{{course}} — live and upcoming decks", { course: courseTitle });

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-card-border bg-washi-soft p-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="flex items-center gap-1.5 font-semibold text-sumi">
          <Mic aria-hidden className="h-4 w-4 text-sumi-soft" />
          {t("course_recording.heading", "Record across the course")}
        </h2>
        <p className="mt-0.5 text-sm text-sumi-soft">
          {t(
            "course_recording.description",
            "Words and sentences from every live and upcoming deck, shuffled together. Test decks are left out.",
          )}
        </p>
        {error && <p className="mt-1 text-sm text-shu-dark">{error}</p>}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {items === null ? (
          <Button type="button" variant="outline" size="sm" onClick={load} disabled={pending}>
            {pending ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Mic aria-hidden className="h-4 w-4" />}
            {t("course_recording.load", "Start recording")}
          </Button>
        ) : items.length === 0 ? (
          <p className="text-sm text-sumi-soft">{t("course_recording.empty", "Nothing to record yet.")}</p>
        ) : (
          <>
            <RecordDeckAudio items={items} voice="female" deckTitle={title} />
            <RecordDeckAudio items={items} voice="male" deckTitle={title} />
          </>
        )}
      </div>
    </section>
  );
}
