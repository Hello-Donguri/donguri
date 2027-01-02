"use client";

import { useState, useTransition } from "react";
import { Loader2, Mic } from "lucide-react";
import { RecordDeckAudio } from "@/components/admin/record-deck-audio";
import { HUES, hueVars } from "@/components/ui/hue";
import { STICKER_PILL, StickerCard } from "@/components/ui/sticker-card";
import { useTranslations } from "@/components/i18n/locale-provider";
import { loadCourseRecordingItems } from "@/lib/actions/course-recording";
import type { RecordingItem } from "@/lib/definitions";
import { Text } from "@/components/ui/text";

// Recording words and sentences from every live and upcoming deck in the
// course at once (test decks left out), shuffled together — those with
// neither voice yet first, so every word gets one before any gets both — the same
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
    <StickerCard
      hue={HUES.raspberry}
      icon={Mic}
      title={t("course_recording.heading", "Record across the course")}
      description={
        <>
          {t(
            "course_recording.description",
            "Words and sentences from every live and upcoming deck, shuffled together. Test decks are left out.",
          )}
          {error && <span className="mt-1 block text-shu-dark">{error}</span>}
        </>
      }
      className="sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {items === null ? (
          <button
            type="button"
            onClick={load}
            disabled={pending}
            style={hueVars(HUES.raspberry)}
            className={`${STICKER_PILL} disabled:opacity-60`}
          >
            {pending ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Mic aria-hidden className="h-4 w-4" />}
            {t("course_recording.load", "Start recording")}
          </button>
        ) : items.length === 0 ? (
          <Text variant="small">{t("course_recording.empty", "Nothing to record yet.")}</Text>
        ) : (
          <>
            <RecordDeckAudio items={items} voice="female" deckTitle={title} unrecordedFirst />
            <RecordDeckAudio items={items} voice="male" deckTitle={title} unrecordedFirst />
          </>
        )}
      </div>
    </StickerCard>
  );
}
