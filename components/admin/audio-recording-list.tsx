"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { MessageSquareText, Pause, Pencil, Play, Trash2, Type } from "lucide-react";
import { useLocale, useTranslations } from "@/components/i18n/locale-provider";
import { HUES, hueVars } from "@/components/ui/hue";
import { removeRecording } from "@/lib/actions/admin-audio";
import type { AdminRecording } from "@/lib/admin-audio";
import { setAudioSession } from "@/lib/audio-session";
import { cn } from "@/lib/utils";

const ICON_PILL =
  "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-(--sticker-line) bg-raised text-(--sticker-ink) transition hover:-translate-y-0.5 hover:bg-(--sticker-wash) disabled:pointer-events-none disabled:opacity-40 dark:text-(--sticker)";

// The admin Audio page's recordings: each with a play button, what's said
// (and the word it's on, for a sentence), the voice, where it is, who
// recorded it and when — and a way to edit its word or remove it.
export function AudioRecordingList({ recordings }: { recordings: AdminRecording[] }) {
  const t = useTranslations();
  const locale = useLocale();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [removed, setRemoved] = useState<Set<string>>(() => new Set());
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });

  function play(recording: AdminRecording) {
    audioRef.current?.pause();
    if (playing === recording.audioKey) {
      setPlaying(null);
      return;
    }
    const audio = new Audio(recording.url);
    audio.addEventListener("ended", () => setPlaying((current) => (current === recording.audioKey ? null : current)));
    audioRef.current = audio;
    setAudioSession("transient");
    setPlaying(recording.audioKey);
    audio.play().catch(() => setPlaying(null));
  }

  function remove(recording: AdminRecording) {
    const sure = window.confirm(
      t("admin_audio.remove_confirm", "Remove this {{voice}} recording of “{{text}}”? It'll need recording again.", {
        voice:
          recording.voice === "female" ? t("admin_audio.female", "female") : t("admin_audio.male", "male"),
        text: recording.text,
      }),
    );
    if (!sure) return;
    setError(null);
    startTransition(async () => {
      const result = await removeRecording(recording.target, recording.id, recording.voice, recording.audioKey);
      if ("error" in result) setError(result.error);
      else setRemoved((current) => new Set(current).add(recording.audioKey));
    });
  }

  const shown = recordings.filter((recording) => !removed.has(recording.audioKey));

  return (
    <div className="flex flex-col gap-2">
      {error && <p className="text-sm font-semibold text-shu">{error}</p>}
      <ul className="flex flex-col gap-2">
        {shown.map((recording) => {
          const isPlaying = playing === recording.audioKey;
          return (
            <li
              key={recording.audioKey}
              style={hueVars(recording.voice === "female" ? HUES.raspberry : HUES.oceanBlue)}
              className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-(--sticker-line) bg-raised px-3 py-2.5 sm:flex-nowrap"
            >
              <button
                type="button"
                onClick={() => play(recording)}
                aria-label={isPlaying ? t("admin_audio.pause", "Pause") : t("admin_audio.play", "Play")}
                className={cn(
                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition hover:-translate-y-0.5",
                  isPlaying ? "sticker" : "border-2 border-(--sticker-line) bg-(--sticker-wash) text-(--sticker-ink) dark:text-(--sticker)",
                )}
              >
                {isPlaying ? (
                  <Pause aria-hidden className="h-4 w-4" strokeWidth={2.5} />
                ) : (
                  <Play aria-hidden className="h-4 w-4 translate-x-px" strokeWidth={2.5} />
                )}
              </button>
              <div className="min-w-0 flex-1 basis-[calc(100%-4rem)] sm:basis-0">
                <p className="flex items-center gap-1.5 font-nunito font-extrabold text-sumi">
                  {recording.target === "word" ? (
                    <Type aria-hidden className="h-3.5 w-3.5 shrink-0 text-sumi-soft" />
                  ) : (
                    <MessageSquareText aria-hidden className="h-3.5 w-3.5 shrink-0 text-sumi-soft" />
                  )}
                  <span className="min-w-0 truncate">{recording.text}</span>
                </p>
                <p className="truncate text-xs text-sumi-soft">
                  {[
                    recording.translation,
                    recording.target === "example" &&
                      t("admin_audio.on_word", "Word: {{term}}", { term: recording.word.term }),
                    `${recording.course.title} · ${recording.deck.title}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-start gap-0.5 sm:items-end">
                <span className="rounded-full border-2 border-(--sticker-line) bg-(--sticker-wash) px-2.5 py-0.5 font-nunito text-xs font-extrabold text-(--sticker-ink) dark:text-(--sticker)">
                  {recording.voice === "female" ? t("admin_audio.voice_female", "Female") : t("admin_audio.voice_male", "Male")}
                  {" · "}
                  {recording.recorder?.name ?? t("admin_audio.unknown", "Unknown")}
                </span>
                {recording.recordedAt && (
                  <span className="text-xs text-sumi-soft">{date.format(new Date(recording.recordedAt))}</span>
                )}
              </div>
              <div className="ml-auto flex shrink-0 items-center gap-1.5">
                <Link
                  href={`/dashboard/admin/courses/${recording.course.slug}/categories/${recording.deck.id}/words/${recording.word.id}/edit`}
                  className={ICON_PILL}
                  aria-label={t("admin_audio.edit_word", "Edit word")}
                  title={t("admin_audio.edit_word", "Edit word")}
                >
                  <Pencil aria-hidden className="h-4 w-4" strokeWidth={2.5} />
                </Link>
                <button
                  type="button"
                  style={hueVars(HUES.raspberry)}
                  className={ICON_PILL}
                  disabled={pending}
                  onClick={() => remove(recording)}
                  aria-label={t("admin_audio.remove", "Remove recording")}
                  title={t("admin_audio.remove", "Remove recording")}
                >
                  <Trash2 aria-hidden className="h-4 w-4" strokeWidth={2.5} />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
