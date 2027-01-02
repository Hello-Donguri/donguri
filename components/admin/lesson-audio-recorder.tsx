"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Mic, Square, Trash2, Upload } from "lucide-react";
import { useTranslations } from "@/components/i18n/locale-provider";
import { HUES, hueVars } from "@/components/ui/hue";
import { uploadLessonAudio } from "@/lib/actions/lesson-admin";
import { MICROPHONE_CONSTRAINTS, captureWorkletUrl, processRecording } from "@/lib/recording-audio";
import { cn } from "@/lib/utils";

const PILL =
  "inline-flex items-center gap-1.5 rounded-full border-2 border-(--sticker-line-strong) bg-raised px-3.5 py-1.5 font-nunito text-sm font-extrabold text-(--sticker-ink) transition hover:-translate-y-0.5 hover:bg-(--sticker-wash) disabled:pointer-events-none disabled:opacity-50 dark:text-(--sticker)";

type Phase = "idle" | "starting" | "recording" | "saving";

// An audio block's recording, separate from the words' pronunciation
// recordings: record one here (cleaned up and encoded in the browser, like
// those — see processRecording) or upload a file, and it's stored under the
// lessons' own folder. `onChange` gets the stored key and its URL, or null
// when it's taken away.
export function LessonAudioRecorder({
  url,
  onChange,
}: {
  url: string | null;
  onChange: (audio: { key: string; url: string } | null) => void;
}) {
  const t = useTranslations();
  const [phase, setPhase] = useState<Phase>("idle");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  // Ends the take in progress, handing back what was captured.
  const stopRef = useRef<(() => { chunks: Float32Array[]; sampleRate: number }) | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Let go of the microphone if the block goes mid-take.
  useEffect(
    () => () => {
      stopRef.current?.();
    },
    [],
  );

  async function upload(file: File) {
    setPhase("saving");
    const form = new FormData();
    form.set("file", file);
    const result = await uploadLessonAudio(form).catch(() => ({ error: t("admin_lessons.upload_failed", "The upload failed. Try again.") }));
    setPhase("idle");
    if ("error" in result) setError(result.error);
    else onChange(result);
  }

  async function start() {
    setError(null);
    setPhase("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: MICROPHONE_CONSTRAINTS });
      const context = new AudioContext();
      const workletUrl = captureWorkletUrl();
      await context.audioWorklet.addModule(workletUrl);
      URL.revokeObjectURL(workletUrl);
      const source = context.createMediaStreamSource(stream);
      const capture = new AudioWorkletNode(context, "capture");
      // The node only runs while the graph pulls it: a silent gain keeps
      // it pulled without playing the microphone back.
      const silent = context.createGain();
      silent.gain.value = 0;
      source.connect(capture).connect(silent).connect(context.destination);

      const chunks: Float32Array[] = [];
      capture.port.onmessage = (event: MessageEvent<Float32Array>) => chunks.push(event.data);
      const startedAt = Date.now();
      const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - startedAt) / 1000)), 250);
      setSeconds(0);
      setPhase("recording");

      stopRef.current = () => {
        window.clearInterval(timer);
        capture.port.onmessage = null;
        stream.getTracks().forEach((track) => track.stop());
        void context.close();
        stopRef.current = null;
        return { chunks, sampleRate: context.sampleRate };
      };
    } catch {
      setPhase("idle");
      setError(t("admin_lessons.mic_denied", "The microphone isn't available — check the browser's permission."));
    }
  }

  function stop() {
    const stopper = stopRef.current;
    if (!stopper) return;
    const { chunks, sampleRate } = stopper();
    setPhase("saving");
    // Give the button a frame to show it's working before encoding.
    window.setTimeout(() => {
      const length = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
      const raw = new Float32Array(length);
      let offset = 0;
      for (const chunk of chunks) {
        raw.set(chunk, offset);
        offset += chunk.length;
      }
      const processed = processRecording(raw, sampleRate);
      if (!processed) {
        setPhase("idle");
        setError(t("admin_lessons.no_voice", "No voice came through in that take — try again."));
        return;
      }
      void upload(new File([processed.mp3], "lesson.mp3", { type: "audio/mpeg" }));
    }, 30);
  }

  return (
    <div style={hueVars(HUES.tangerine)} className="flex flex-col gap-3">
      {url && phase === "idle" && (
        <div className="flex flex-wrap items-center gap-2">
          <audio controls src={url} className="h-10 min-w-0 flex-1" />
          <button type="button" className={PILL} onClick={() => onChange(null)}>
            <Trash2 aria-hidden className="h-4 w-4" />
            {t("admin_lessons.remove_audio", "Remove")}
          </button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {phase === "recording" ? (
          <button
            type="button"
            onClick={stop}
            className={cn(PILL, "border-shu bg-shu/10 text-shu dark:text-shu")}
          >
            <Square aria-hidden className="h-4 w-4 fill-current" />
            {t("admin_lessons.stop", "Stop · {{time}}", {
              time: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`,
            })}
            <span className="h-2 w-2 animate-pulse rounded-full bg-shu" />
          </button>
        ) : (
          <button type="button" onClick={start} disabled={phase !== "idle"} className={PILL}>
            {phase === "starting" || phase === "saving" ? (
              <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
            ) : (
              <Mic aria-hidden className="h-4 w-4" />
            )}
            {phase === "saving"
              ? t("admin_lessons.saving_audio", "Saving…")
              : url
                ? t("admin_lessons.rerecord", "Record again")
                : t("admin_lessons.record", "Record")}
          </button>
        )}
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={phase !== "idle"}
          className={PILL}
        >
          <Upload aria-hidden className="h-4 w-4" />
          {t("admin_lessons.upload_audio", "Upload a file")}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) {
              setError(null);
              void upload(file);
            }
          }}
        />
      </div>
      {error && <p className="text-sm font-semibold text-shu">{error}</p>}
    </div>
  );
}
