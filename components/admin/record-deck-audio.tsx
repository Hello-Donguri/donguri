"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CircleDashed,
  CloudUpload,
  Flag,
  Loader2,
  MessageSquareText,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Type,
  X,
} from "lucide-react";
import type { RecordingItem, RecordingVoice } from "@/lib/definitions";
import { setRecordingFlag } from "@/lib/actions/recording-flags";
import {
  MICROPHONE_CONSTRAINTS,
  captureWorkletUrl,
  processRecording,
  type ProcessedRecording,
} from "@/lib/recording-audio";
import type { RecordingJob, RecordingResult } from "@/lib/recording-worker";
import { Button } from "@/components/ui/button";
import { RecorderPicker } from "@/components/admin/recorder-picker";
import type { VoiceRecorderOption } from "@/lib/actions/voice-recorders";
import { useTranslations } from "@/components/i18n/locale-provider";
import { cn } from "@/lib/utils";
import { Text } from "@/components/ui/text";

// How much from just before Space went down is kept, so the first sound
// isn't clipped (the silence is trimmed off again afterwards).
const PRE_ROLL_SECONDS = 0.35;
// How long recording carries on after Space comes up — people tend to let
// go as the last sound is still ending.
const TAIL_MS = 250;
// Shorter than this (Space tapped, not held) isn't a take.
const MIN_TAKE_SECONDS = 0.3;
// A take is stopped by itself after this long, in case letting go of
// Space never arrives (the window lost focus while it was held).
const MAX_TAKE_MS = 30_000;

const AUTO_NEXT_STORAGE_KEY = "record-deck-audio-auto-next";

// A take is "processing" (cleaned up and encoded in the background — see
// lib/recording-worker.ts) before it has a file to play and upload.
type Take = {
  id: number;
  url: string | null;
  blob: Blob | null;
  seconds: number | null;
  status: "processing" | "queued" | "uploading" | "saved" | "failed";
  error?: string;
  // Who was picked as recording when the take was made (see RecorderPicker).
  recorder: VoiceRecorderOption | null;
};

type Job = { key: string; item: RecordingItem; take: Take };

const itemKey = (item: RecordingItem) => `${item.target}:${item.id}`;

// How strongly a word is pulled towards the front against its first two
// example sentences: at 4, the first stretch of a session is roughly 60%
// words and 40% sentences (with a deck's usual two early sentences a word).
const WORD_WEIGHT = 4;

// Whether a sentence is one of its word's later ones (third onwards) —
// those wait until every word and first-two sentence is done.
const isLateExample = (item: RecordingItem) => item.target === "example" && (item.exampleIndex ?? 0) >= 2;

// A fresh random order every time a session is opened (or switched between
// Missing and Everything), with each item's chance of coming early scaled
// by `weight`. A weighted shuffle (Efraimidis–Spirakis): each item gets a
// random key, u^(1/weight), and the highest keys go first. Weight 1 for
// everything is a plain shuffle.
function shuffled(items: RecordingItem[], weight: (item: RecordingItem) => number = () => 1): RecordingItem[] {
  return items
    .map((item) => ({ item, key: Math.random() ** (1 / weight(item)) }))
    .sort((a, b) => b.key - a.key)
    .map(({ item }) => item);
}

// Words and their first two sentences first, mixed at random but leaning
// towards words (see WORD_WEIGHT); then every later sentence, shuffled.
function weightedOrder(items: RecordingItem[]): RecordingItem[] {
  return [
    ...shuffled(
      items.filter((item) => !isLateExample(item)),
      (item) => (item.target === "word" ? WORD_WEIGHT : 1),
    ),
    ...shuffled(items.filter(isLateExample)),
  ];
}

// In weightedOrder, but — with `unrecordedFirst` — those with no recording
// in either voice brought to the front (in the same order among
// themselves), so every word gets one voice before any gets its second.
function ordered(items: RecordingItem[], unrecordedFirst: boolean): RecordingItem[] {
  if (!unrecordedFirst) return weightedOrder(items);
  const unrecorded = (item: RecordingItem) => !item.audio.female && !item.audio.male;
  return [
    ...weightedOrder(items.filter(unrecorded)),
    ...weightedOrder(items.filter((item) => !unrecorded(item))),
  ];
}

function concat(chunks: Float32Array[]) {
  const out = new Float32Array(chunks.reduce((total, chunk) => total + chunk.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

let nextTakeId = 1;

// The time, read in event handlers (never during render).
function timestamp() {
  return Date.now();
}

// On the admin deck page: a window for recording the deck's words and
// example sentences in one voice (`voice` — there's one button for each),
// one at a time, as quickly as possible. Hold Space to record, let go to
// finish; the take is cleaned up in the browser (see processRecording),
// can be played back (P) or redone (Space again), and Enter or → moves on.
// Each take uploads in the background as soon as it's made (see
// app/api/admin/recordings), so there's no waiting between them; closing
// the window stops recording but lets the uploads finish.
export function RecordDeckAudio({
  items,
  voice,
  deckTitle,
  unrecordedFirst = false,
}: {
  items: RecordingItem[];
  voice: RecordingVoice;
  deckTitle: string;
  // Words and sentences with neither voice yet go first (see ordered) —
  // for recording across a whole course.
  unrecordedFirst?: boolean;
}) {
  const t = useTranslations();
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const playerRef = useRef<HTMLAudioElement>(null);

  // What this session goes through: fixed when the window opens (or the
  // filter changes), so recorded items don't vanish from under the
  // recorder.
  const [missingOnly, setMissingOnly] = useState(true);
  const [list, setList] = useState<RecordingItem[]>([]);
  const [index, setIndex] = useState(0);
  const [takes, setTakes] = useState<Record<string, Take>>({});
  const [autoNext, setAutoNext] = useState(false);

  const [mic, setMic] = useState<"off" | "starting" | "ready" | "denied">("off");
  const [recording, setRecording] = useState(false);
  const [recordStartedAt, setRecordStartedAt] = useState<number | null>(null);
  const [level, setLevel] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [now, setNow] = useState(0);

  // The microphone pipeline.
  const streamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const recordingRef = useRef(false);
  const chunksRef = useRef<Float32Array[]>([]);
  const preRollRef = useRef<Float32Array[]>([]);
  const stopTimerRef = useRef<number | null>(null);

  // The background worker the takes are processed in, what each is
  // waiting for, and the newest take of each item (an older one still
  // processing when it's redone is dropped).
  const workerRef = useRef<Worker | null>(null);
  const waitingRef = useRef(
    new Map<number, { job: RecordingJob; resolve: (result: ProcessedRecording | null) => void }>(),
  );
  const latestTakeRef = useRef<Record<string, number>>({});
  const useWorkerRef = useRef(true);
  // The microphone level, from every chunk; shown by the 100ms timer below
  // rather than set as state each chunk, which re-rendered the whole
  // window ~25 times a second while recording.
  const levelRef = useRef(0);

  // The background uploads, one at a time, in order — so a redone take
  // always lands after the one it replaces.
  const queueRef = useRef<Job[]>([]);
  const uploadingRef = useRef(false);
  const [pending, setPending] = useState(0);
  // Who's recording — sent with each take, and shown against it.
  const [recorder, setRecorder] = useState<VoiceRecorderOption | null>(null);

  // Flagged in this window (see flagCurrent) — kept out of the list until
  // the page refreshes without them.
  const flaggedRef = useRef(new Set<string>());
  const unflagged = (all: RecordingItem[]) => all.filter((item) => !flaggedRef.current.has(itemKey(item)));
  const missing = items.filter((item) => !item.audio[voice]);
  const current = list[index] ?? null;
  const listRef = useRef<HTMLOListElement>(null);

  // Keeps the one being recorded in the middle of the list as the session
  // moves on, so you can see where you are and what's next. Scrolls only the
  // list itself (not the dialog, as scrollIntoView would).
  useEffect(() => {
    const container = listRef.current;
    const item = container?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!container || !item) return;
    const top = item.offsetTop - container.clientHeight / 2 + item.offsetHeight / 2;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    container.scrollTo({ top: Math.max(0, top), behavior: reduceMotion ? "auto" : "smooth" });
  }, [index, list]);
  const currentKey = current ? itemKey(current) : null;
  const take = currentKey ? takes[currentKey] : undefined;
  const existing = current?.audio[voice] ?? null;

  const isDone = (item: RecordingItem) =>
    takes[itemKey(item)]?.status === "saved" || (!takes[itemKey(item)] && Boolean(item.audio[voice]));
  const doneCount = list.filter(isDone).length;
  const failedCount = Object.values(takes).filter((entry) => entry.status === "failed").length;

  const choose = (onlyMissing: boolean) => {
    setMissingOnly(onlyMissing);
    setList(
      ordered(
        unflagged(onlyMissing ? items.filter((item) => !item.audio[voice] && !takes[itemKey(item)]) : items),
        unrecordedFirst,
      ),
    );
    setIndex(0);
  };

  // --- Uploads -----------------------------------------------------------

  const updateTake = (key: string, id: number, change: Partial<Take>) =>
    setTakes((all) => (all[key]?.id === id ? { ...all, [key]: { ...all[key], ...change } } : all));

  const pump = useCallback(async () => {
    if (uploadingRef.current) return;
    uploadingRef.current = true;
    while (queueRef.current.length) {
      const job = queueRef.current.shift()!;
      setPending(queueRef.current.length + 1);
      updateTake(job.key, job.take.id, { status: "uploading" });
      const form = new FormData();
      form.set("target", job.item.target);
      form.set("id", job.item.id);
      form.set("voice", voice);
      if (job.take.recorder) form.set("recorderId", job.take.recorder.id);
      form.set("file", new File([job.take.blob!], "recording.mp3", { type: "audio/mpeg" }));
      try {
        const response = await fetch("/api/admin/recordings", { method: "POST", body: form });
        if (!response.ok) {
          const body = (await response.json().catch(() => null)) as { error?: string } | null;
          throw new Error(body?.error ?? `Upload failed (${response.status}).`);
        }
        updateTake(job.key, job.take.id, { status: "saved", error: undefined });
      } catch (error) {
        updateTake(job.key, job.take.id, {
          status: "failed",
          error: error instanceof Error ? error.message : "Upload failed.",
        });
      }
    }
    uploadingRef.current = false;
    setPending(0);
    // The deck page's counts and players catch up once everything's in —
    // but not while the window's open: refreshing re-renders the whole deck
    // page, which held up the next take (Space let go, still recording).
    // Closing it refreshes instead.
    if (!dialogRef.current?.open) router.refresh();
  }, [router, voice]);

  const enqueue = (item: RecordingItem, newTake: Take) => {
    const key = itemKey(item);
    // A take still waiting is replaced by a newer one of the same thing.
    queueRef.current = queueRef.current.filter((job) => job.key !== key);
    queueRef.current.push({ key, item, take: newTake });
    setPending(queueRef.current.length + (uploadingRef.current ? 1 : 0));
    void pump();
  };

  const retry = (item: RecordingItem) => {
    const failed = takes[itemKey(item)];
    if (!failed) return;
    setTakes((all) => ({ ...all, [itemKey(item)]: { ...failed, status: "queued", error: undefined } }));
    enqueue(item, failed);
  };

  // Leaving the page with uploads still going would lose them.
  useEffect(() => {
    if (!pending) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pending]);

  // --- Microphone ---------------------------------------------------------

  const stopMicrophone = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    void contextRef.current?.close();
    contextRef.current = null;
    recordingRef.current = false;
    setRecording(false);
    setMic("off");
  };

  const startMicrophone = async () => {
    setMic("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: MICROPHONE_CONSTRAINTS });
      const context = new AudioContext();
      const url = captureWorkletUrl();
      await context.audioWorklet.addModule(url);
      URL.revokeObjectURL(url);
      const source = context.createMediaStreamSource(stream);
      const capture = new AudioWorkletNode(context, "capture");
      // Processing only runs while the node is pulled by the graph; a
      // silent gain keeps it pulled without playing the microphone back.
      const silent = context.createGain();
      silent.gain.value = 0;
      source.connect(capture).connect(silent).connect(context.destination);

      const preRollChunks = Math.ceil((PRE_ROLL_SECONDS * context.sampleRate) / 2048);
      capture.port.onmessage = (event: MessageEvent<Float32Array>) => {
        const chunk = event.data;
        if (recordingRef.current) {
          chunksRef.current.push(chunk);
          let sum = 0;
          for (const sample of chunk) sum += sample * sample;
          levelRef.current = Math.min(1, Math.sqrt(sum / chunk.length) * 6);
        } else {
          preRollRef.current.push(chunk);
          if (preRollRef.current.length > preRollChunks) preRollRef.current.shift();
        }
      };

      streamRef.current = stream;
      contextRef.current = context;
      setMic("ready");
    } catch {
      setMic("denied");
    }
  };

  // Stop listening when the page goes.
  useEffect(() => () => stopMicrophone(), []);

  // Cleans up and encodes a take in the worker — or here, if a worker
  // can't be started.
  const processInBackground = (raw: Float32Array, sampleRate: number, id: number) =>
    new Promise<ProcessedRecording | null>((resolve) => {
      if (!useWorkerRef.current) {
        window.setTimeout(() => resolve(processRecording(raw, sampleRate)), 0);
        return;
      }
      if (!workerRef.current) {
        try {
          const worker = new Worker(new URL("../../lib/recording-worker.ts", import.meta.url), { type: "module" });
          worker.onmessage = (event: MessageEvent<RecordingResult>) => {
            waitingRef.current.get(event.data.id)?.resolve(event.data.result);
            waitingRef.current.delete(event.data.id);
          };
          // A worker that won't run: whatever it had is done here instead,
          // and so is everything after.
          worker.onerror = () => {
            worker.terminate();
            workerRef.current = null;
            useWorkerRef.current = false;
            for (const { job, resolve } of waitingRef.current.values()) {
              resolve(processRecording(job.raw, job.sampleRate));
            }
            waitingRef.current.clear();
          };
          workerRef.current = worker;
        } catch {
          useWorkerRef.current = false;
          window.setTimeout(() => resolve(processRecording(raw, sampleRate)), 0);
          return;
        }
      }
      // Copied, not transferred, so it can still be done here if the
      // worker fails.
      const job: RecordingJob = { id, raw, sampleRate };
      waitingRef.current.set(id, { job, resolve });
      workerRef.current.postMessage(job);
    });

  useEffect(
    () => () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    },
    [],
  );

  // --- Recording ----------------------------------------------------------

  const startRecording = () => {
    if (!current || mic !== "ready" || recordingRef.current) return;
    if (stopTimerRef.current) window.clearTimeout(stopTimerRef.current);
    stopTimerRef.current = null;
    playerRef.current?.pause();
    chunksRef.current = [...preRollRef.current];
    recordingRef.current = true;
    setRecording(true);
    setRecordStartedAt(timestamp());
    setNotice(null);
  };

  const finishRecording = () => {
    if (!recordingRef.current || !current) return;
    // Let go twice (Space and the pointer) still finishes once.
    if (stopTimerRef.current) window.clearTimeout(stopTimerRef.current);
    stopTimerRef.current = window.setTimeout(() => {
      stopTimerRef.current = null;
      if (!recordingRef.current) return;
      recordingRef.current = false;
      setRecording(false);
      levelRef.current = 0;
      setLevel(0);
      const sampleRate = contextRef.current?.sampleRate ?? 48000;
      const raw = concat(chunksRef.current);
      chunksRef.current = [];
      if (raw.length / sampleRate < PRE_ROLL_SECONDS + MIN_TAKE_SECONDS) {
        setNotice(t("record_audio.too_short", "Too short — hold Space while you speak."));
        return;
      }
      // The take is processed in the background while the next one is
      // recorded: it shows as "processing" until it's ready to upload.
      const item = current;
      const key = itemKey(item);
      const id = nextTakeId++;
      const previous = takes[key];
      latestTakeRef.current[key] = id;
      const by = recorder;
      setTakes((all) => ({
        ...all,
        [key]: { id, url: null, blob: null, seconds: null, status: "processing", recorder: by },
      }));
      if (autoNext) setIndex((position) => Math.min(position + 1, list.length));
      void processInBackground(raw, sampleRate, id).then((result) => {
        if (latestTakeRef.current[key] !== id) return;
        if (!result) {
          // Back to what it had before, with a word about which one.
          setTakes((all) => {
            const next = { ...all };
            if (previous) next[key] = previous;
            else delete next[key];
            return next;
          });
          setNotice(
            t("record_audio.no_voice_for", "Didn't hear anything in “{{text}}” — check the microphone and record it again.", {
              text: item.text,
            }),
          );
          return;
        }
        if (previous?.url) URL.revokeObjectURL(previous.url);
        const newTake: Take = {
          id,
          url: URL.createObjectURL(result.mp3),
          blob: result.mp3,
          seconds: result.seconds,
          status: "queued",
          recorder: by,
        };
        setTakes((all) => ({ ...all, [key]: newTake }));
        enqueue(item, newTake);
      });
    }, TAIL_MS);
  };

  // The latest finishRecording, for timers set up in an earlier render.
  const finishRecordingRef = useRef(finishRecording);
  useEffect(() => {
    finishRecordingRef.current = finishRecording;
  });

  const play = (url: string | null) => {
    const player = playerRef.current;
    if (!player || !url) return;
    player.src = url;
    player.currentTime = 0;
    void player.play();
  };

  const go = (step: number) => {
    if (recordingRef.current) return;
    playerRef.current?.pause();
    setNotice(null);
    setIndex((position) => Math.max(0, Math.min(list.length, position + step)));
  };

  // Flags the one on screen as reading oddly (see setRecordingFlag): it
  // leaves this session — the next one moves up into its place — along with
  // any take of it still waiting to upload, and goes on the admin "Flagged
  // for recording" list.
  const flagCurrent = () => {
    if (!current || recordingRef.current) return;
    const key = itemKey(current);
    flaggedRef.current.add(key);
    queueRef.current = queueRef.current.filter((job) => job.key !== key);
    setPending(queueRef.current.length + (uploadingRef.current ? 1 : 0));
    setTakes((all) => {
      const rest = { ...all };
      delete rest[key];
      return rest;
    });
    setList((all) => all.filter((item) => itemKey(item) !== key));
    playerRef.current?.pause();
    setNotice(null);
    const flagged = current;
    void setRecordingFlag(flagged.target, flagged.id, true)
      .then((result) => {
        if (!result.ok) throw new Error("not found");
      })
      .catch(() =>
        setNotice(t("record_audio.flag_failed", "Couldn't flag “{{text}}”. Try again from the deck page.", { text: flagged.text })),
      );
  };

  // The keyboard, while the window's open: Space held to record, Enter or
  // → for the next, ← for the previous, P to play, F to flag. Space and Enter never
  // reach a focused button, which would otherwise click it.
  useEffect(() => {
    if (mic === "off") return;
    const typing = (target: EventTarget | null) =>
      target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) && target.getAttribute("type") !== "checkbox";
    const down = (event: KeyboardEvent) => {
      if (typing(event.target)) return;
      if (event.code === "Space") {
        event.preventDefault();
        if (!event.repeat) startRecording();
      } else if (event.key === "Enter" || event.key === "ArrowRight") {
        event.preventDefault();
        go(1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        go(-1);
      } else if (event.key === "p" || event.key === "P") {
        event.preventDefault();
        play(take?.url ?? existing);
      } else if ((event.key === "f" || event.key === "F") && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        flagCurrent();
      }
    };
    const up = (event: KeyboardEvent) => {
      if (event.code !== "Space" || typing(event.target)) return;
      event.preventDefault();
      finishRecording();
    };
    // Space let go while the page didn't have focus never arrives here,
    // so leaving the window (another app, a notification) finishes the take.
    const blur = () => finishRecording();
    document.addEventListener("keydown", down, true);
    document.addEventListener("keyup", up, true);
    window.addEventListener("blur", blur);
    return () => {
      document.removeEventListener("keydown", down, true);
      document.removeEventListener("keyup", up, true);
      window.removeEventListener("blur", blur);
    };
  });

  // The recording timer and level meter, and the longest a take can run.
  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => {
      setNow(timestamp());
      setLevel(levelRef.current);
    }, 100);
    const limit = window.setTimeout(() => finishRecordingRef.current(), MAX_TAKE_MS);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(limit);
    };
  }, [recording]);

  // --- Opening and closing -----------------------------------------------

  const open = () => {
    try {
      setAutoNext(localStorage.getItem(AUTO_NEXT_STORAGE_KEY) === "on");
    } catch {}
    const onlyMissing = missing.length > 0;
    setMissingOnly(onlyMissing);
    setList(ordered(unflagged(onlyMissing ? items.filter((item) => !item.audio[voice]) : items), unrecordedFirst));
    setIndex(0);
    setNotice(null);
    dialogRef.current?.showModal();
    void startMicrophone();
  };

  // Stops recording at once (whatever's mid-take is dropped); uploads
  // carry on in the background.
  const close = () => {
    if (stopTimerRef.current) window.clearTimeout(stopTimerRef.current);
    chunksRef.current = [];
    stopMicrophone();
    playerRef.current?.pause();
    dialogRef.current?.close();
    // Uploads still going refresh the page when they're done (see pump).
    if (!uploadingRef.current && Object.keys(takes).length > 0) router.refresh();
  };

  const toggleAutoNext = (on: boolean) => {
    setAutoNext(on);
    try {
      localStorage.setItem(AUTO_NEXT_STORAGE_KEY, on ? "on" : "off");
    } catch {}
  };

  const voiceName =
    voice === "female" ? t("record_audio.female", "Female voice") : t("record_audio.male", "Male voice");
  const elapsed = recording && recordStartedAt ? Math.max(0, (now - recordStartedAt) / 1000) : 0;

  // Picking from the list (not mid-take); stable, so the list (which can
  // be thousands long) only re-renders when it changes.
  const pick = useCallback((position: number) => {
    if (!recordingRef.current) setIndex(position);
  }, []);

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={open} disabled={items.length === 0}>
        {pending ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Mic aria-hidden className="h-4 w-4" />}
        {pending
          ? t("record_audio.button_uploading", "{{voice}} — uploading {{count}}…", { voice: voiceName, count: pending })
          : t("record_audio.button", "Record {{voice}} ({{count}} missing)", {
              voice: voiceName.toLowerCase(),
              count: missing.length,
            })}
      </Button>

      <dialog
        ref={dialogRef}
        aria-label={t("record_audio.title", "Record — {{voice}}", { voice: voiceName })}
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-5xl overflow-y-auto rounded-3xl border border-card-border bg-washi p-0 text-left text-sm text-sumi shadow-2xl backdrop:bg-sumi/50"
      >
        <audio ref={playerRef} className="hidden" />

        <div className="flex flex-col gap-4 p-5">
          <div className="flex flex-wrap items-start gap-3">
            <div className="mr-auto">
              <Text variant="h3" as="h2" tone="inherit" className="font-extrabold">
                {t("record_audio.title", "Record — {{voice}}", { voice: voiceName })}
              </Text>
              <Text variant="caption">{deckTitle}</Text>
            </div>
            <span className="rounded-full bg-matcha/15 px-3 py-1 text-xs font-bold text-matcha-dark tabular-nums">
              {t("record_audio.progress", "{{done}} of {{total}} recorded", { done: doneCount, total: list.length })}
            </span>
            <span
              className={cn(
                "flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold tabular-nums",
                failedCount ? "bg-shu/10 text-shu-dark" : pending ? "bg-ai-soft text-ai-dark" : "bg-washi-soft text-sumi-soft",
              )}
            >
              {pending ? (
                <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" />
              ) : failedCount ? (
                <AlertTriangle aria-hidden className="h-3.5 w-3.5" />
              ) : (
                <CloudUpload aria-hidden className="h-3.5 w-3.5" />
              )}
              {failedCount
                ? t("record_audio.failed_count", "{{count}} failed to upload", { count: failedCount })
                : pending
                  ? t("record_audio.uploading", "Uploading {{count}}…", { count: pending })
                  : t("record_audio.all_uploaded", "Everything's uploaded")}
            </span>
            <button
              type="button"
              onClick={close}
              aria-label={t("common.close", "Close")}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sumi-soft transition hover:bg-ghost-hover hover:text-sumi"
            >
              <X aria-hidden className="h-4 w-4" />
            </button>
          </div>

          <RecorderPicker voice={voice} value={recorder} onChange={setRecorder} disabled={recording} />

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="flex rounded-full border border-sumi/15 p-0.5">
              {[true, false].map((onlyMissing) => (
                <button
                  key={String(onlyMissing)}
                  type="button"
                  onClick={() => choose(onlyMissing)}
                  disabled={recording}
                  aria-pressed={missingOnly === onlyMissing}
                  className={cn(
                    "rounded-full px-3 py-1 font-semibold transition",
                    missingOnly === onlyMissing ? "bg-sumi text-washi" : "text-sumi-soft hover:text-sumi",
                  )}
                >
                  {onlyMissing
                    ? t("record_audio.filter_missing", "Missing ({{count}})", { count: missing.length })
                    : t("record_audio.filter_all", "Everything ({{count}})", { count: items.length })}
                </button>
              ))}
            </div>
            <label className="flex cursor-pointer items-center gap-1.5 font-semibold text-sumi-soft">
              <input
                type="checkbox"
                checked={autoNext}
                onChange={(event) => toggleAutoNext(event.target.checked)}
                className="h-3.5 w-3.5 accent-ai"
              />
              {t("record_audio.auto_next", "Go to the next one after each take")}
            </label>
          </div>

          <div className="grid gap-4 md:grid-cols-[16rem_minmax(0,1fr)]">
            {/* Everything in this session, to jump around. */}
            <ol
              ref={listRef}
              className="relative flex max-h-[60dvh] flex-col gap-0.5 overflow-y-auto rounded-2xl border border-card-border bg-washi-soft p-1.5">
              <TakeList list={list} index={index} takes={takes} voice={voice} onPick={pick} />
              {list.length === 0 && (
                <li className="p-3 text-center text-xs text-sumi-soft">
                  {t("record_audio.nothing_missing", "Nothing's missing — switch to Everything to redo any.")}
                </li>
              )}
            </ol>

            <div className="flex min-w-0 flex-col gap-3">
              {mic === "denied" ? (
                <div className="flex flex-col items-center gap-2 rounded-2xl border border-shu/30 bg-shu/5 p-8 text-center">
                  <MicOff aria-hidden className="h-8 w-8 text-shu" />
                  <Text variant="body" className="font-semibold">
                    {t("record_audio.mic_denied", "The microphone isn't available.")}
                  </Text>
                  <Text variant="caption">
                    {t("record_audio.mic_denied_help", "Allow microphone access for this site in the browser, then try again.")}
                  </Text>
                  <Button type="button" size="sm" variant="outline" onClick={() => void startMicrophone()}>
                    {t("record_audio.try_again", "Try again")}
                  </Button>
                </div>
              ) : current ? (
                <>
                  {/* What to say. */}
                  <div className="relative flex min-h-40 flex-col items-center justify-center gap-2 rounded-2xl border border-card-border bg-washi-soft px-6 py-8 text-center">
                    <button
                      type="button"
                      onClick={flagCurrent}
                      disabled={recording}
                      title={t(
                        "record_audio.flag_title",
                        "Reads oddly? Flag it to skip recording it and add it to the flagged list",
                      )}
                      className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-full border border-card-border bg-washi px-2.5 py-1 text-xs font-semibold text-sumi-soft transition hover:border-shu/40 hover:text-shu-dark disabled:opacity-50"
                    >
                      <Flag aria-hidden className="h-3.5 w-3.5" />
                      {t("record_audio.flag", "Flag (F)")}
                    </button>
                    <span className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-sumi-soft uppercase">
                      {current.target === "word"
                        ? t("record_audio.word", "Word")
                        : t("record_audio.sentence", "Example sentence")}
                      <span className="tabular-nums">
                        · {index + 1}/{list.length}
                      </span>
                    </span>
                    <Text variant="title" as="p"
                      className={cn("font-extrabold", current.target === "word" ? "text-5xl" : "text-2xl sm:text-3xl")}
                    >
                      {current.text}
                    </Text>
                    <Text variant="small">{current.context}</Text>
                  </div>

                  {/* The recorder. Space anywhere, or hold this. */}
                  <button
                    type="button"
                    disabled={mic !== "ready"}
                    onPointerDown={(event) => {
                      event.preventDefault();
                      startRecording();
                    }}
                    onPointerUp={finishRecording}
                    onPointerLeave={() => {
                      if (recordingRef.current) finishRecording();
                    }}
                    className={cn(
                      "flex flex-col items-center justify-center gap-2 rounded-2xl border-2 px-6 py-6 transition select-none",
                      recording
                        ? "border-shu bg-shu/10"
                        : "border-dashed border-sumi/20 bg-washi hover:border-ai/40 disabled:opacity-60",
                    )}
                  >
                    {mic === "starting" ? (
                      <>
                        <Loader2 aria-hidden className="h-8 w-8 animate-spin text-ai" />
                        <span className="font-semibold">
                          {t("record_audio.mic_starting", "Starting the microphone…")}
                        </span>
                      </>
                    ) : recording ? (
                      <>
                        <span className="flex items-center gap-2 font-nunito text-lg font-extrabold text-shu-dark">
                          <span className="h-3 w-3 animate-pulse rounded-full bg-shu" />
                          {t("record_audio.recording", "Recording")}
                          <span className="tabular-nums">{elapsed.toFixed(1)}s</span>
                        </span>
                        <span className="h-2 w-full max-w-xs overflow-hidden rounded-full bg-shu/15">
                          <span
                            className="block h-full rounded-full bg-shu transition-[width] duration-75"
                            style={{ width: `${Math.round(level * 100)}%` }}
                          />
                        </span>
                        <span className="text-xs text-sumi-soft">
                          {t("record_audio.release", "Let go of Space when you've finished")}
                        </span>
                      </>
                    ) : (
                      <>
                        <Mic aria-hidden className="h-8 w-8 text-ai" />
                        <span className="font-nunito text-lg font-extrabold">
                          {take || existing
                            ? t("record_audio.hold_to_redo", "Hold Space to record it again")
                            : t("record_audio.hold_to_record", "Hold Space to record")}
                        </span>
                      </>
                    )}
                  </button>

                  {notice && (
                    <Text variant="caption" tone="default" className="flex items-center gap-1.5 rounded-xl border border-kin/40 bg-kin/15 px-3 py-2">
                      <AlertTriangle aria-hidden className="h-3.5 w-3.5 shrink-0 text-acorn" />
                      {notice}
                    </Text>
                  )}

                  {/* The take, or the recording it already has. */}
                  {(take || existing) && !recording && (
                    <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-card-border bg-washi-soft px-3 py-2 text-xs">
                      <Button type="button" size="sm" variant="outline" onClick={() => play(take?.url ?? existing)}>
                        <Play aria-hidden className="h-3.5 w-3.5" />
                        {t("record_audio.play", "Play (P)")}
                      </Button>
                      <span className="mr-auto text-sumi-soft">
                        {take?.status === "processing"
                          ? t("record_audio.processing", "Cleaning up the recording…")
                          : take
                          ? t("record_audio.new_take", "New take · {{seconds}}s", { seconds: (take.seconds ?? 0).toFixed(1) })
                          : t("record_audio.existing", "Already recorded")}
                        {/* Who recorded it, where that's known. */}
                        {(take ? take.recorder?.name : current?.recordedBy[voice]) && (
                          <>
                            {" · "}
                            {t("recorder.by", "by {{name}}", {
                              name: (take ? take.recorder?.name : current?.recordedBy[voice]) ?? "",
                            })}
                          </>
                        )}
                      </span>
                      {take?.status === "processing" || take?.status === "queued" || take?.status === "uploading" ? (
                        <span className="flex items-center gap-1 font-semibold text-ai-dark">
                          <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" />
                          {t("record_audio.take_uploading", "Uploading")}
                        </span>
                      ) : take?.status === "saved" ? (
                        <span className="flex items-center gap-1 font-semibold text-matcha-dark">
                          <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={3} />
                          {t("record_audio.take_saved", "Saved")}
                        </span>
                      ) : take?.status === "failed" ? (
                        <>
                          <span className="font-semibold text-shu-dark">{take.error}</span>
                          <Button type="button" size="sm" variant="outline" onClick={() => retry(current)}>
                            <RotateCcw aria-hidden className="h-3.5 w-3.5" />
                            {t("record_audio.retry", "Retry")}
                          </Button>
                        </>
                      ) : null}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <Button type="button" size="sm" variant="outline" onClick={() => go(-1)} disabled={index === 0 || recording}>
                      <ArrowLeft aria-hidden className="h-4 w-4" />
                      {t("record_audio.previous", "Previous")}
                    </Button>
                    <span className="hidden text-[11px] text-sumi-soft sm:block">
                      {t("record_audio.keys", "Space: record · Enter or →: next · ←: back · P: play · Esc: stop")}
                    </span>
                    <Button type="button" size="sm" onClick={() => go(1)} disabled={recording}>
                      {t("record_audio.next", "Next")}
                      <ArrowRight aria-hidden className="h-4 w-4" />
                    </Button>
                  </div>
                </>
              ) : (
                <div className="flex flex-col items-center gap-3 rounded-2xl border border-matcha/40 bg-matcha/10 p-8 text-center">
                  <Check aria-hidden className="h-8 w-8 text-matcha-dark" strokeWidth={3} />
                  <Text variant="h3" as="p" tone="inherit" className="font-extrabold">
                    {list.length
                      ? t("record_audio.finished", "That's the lot!")
                      : t("record_audio.nothing_to_record", "Nothing left to record.")}
                  </Text>
                  <Text variant="caption">
                    {pending
                      ? t("record_audio.finished_uploading", "The last recordings are still uploading — you can close this, they'll carry on.")
                      : t("record_audio.finished_uploaded", "Everything's uploaded.")}
                  </Text>
                  <div className="flex gap-2">
                    {list.length > 0 && (
                      <Button type="button" size="sm" variant="outline" onClick={() => go(-1)}>
                        <ArrowLeft aria-hidden className="h-4 w-4" />
                        {t("record_audio.previous", "Previous")}
                      </Button>
                    )}
                    <Button type="button" size="sm" onClick={close}>
                      {t("record_audio.close", "Close")}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </dialog>
    </>
  );
}

const LIST_BEFORE = 40;
const LIST_AFTER = 160;

// The session's items down the side of the recording window, to jump
// around. Memoised: the window re-renders ten times a second while
// recording (the timer and level meter), and with a long list that kept the
// browser too busy to notice Space being let go.
const TakeList = memo(function TakeList({
  list,
  index,
  takes,
  voice,
  onPick,
}: {
  list: RecordingItem[];
  index: number;
  takes: Record<string, Take>;
  voice: RecordingVoice;
  onPick: (position: number) => void;
}) {
  const t = useTranslations();
  const statusIcon = (item: RecordingItem) => {
    const entry = takes[itemKey(item)];
    if (entry?.status === "processing") return <Loader2 aria-hidden className="h-3.5 w-3.5 shrink-0 animate-spin text-ai" />;
    if (entry?.status === "uploading" || entry?.status === "queued")
      return <CloudUpload aria-hidden className="h-3.5 w-3.5 shrink-0 text-ai" />;
    if (entry?.status === "failed") return <AlertTriangle aria-hidden className="h-3.5 w-3.5 shrink-0 text-shu" />;
    if (entry?.status === "saved" || (!entry && item.audio[voice]))
      return <Check aria-hidden className="h-3.5 w-3.5 shrink-0 text-matcha-dark" strokeWidth={3} />;
    return <CircleDashed aria-hidden className="h-3.5 w-3.5 shrink-0 text-sumi-soft/50" />;
  };

  // Only the part of a long session around the current one is listed — a
  // whole course's worth (thousands, see CourseRecording) re-rendering after
  // every take would make the window sluggish.
  const start = Math.max(0, index - LIST_BEFORE);
  const end = Math.min(list.length, index + LIST_AFTER);
  const gap = (count: number, key: string) => (
    <li key={key} className="px-2 py-1 text-center text-[11px] text-sumi-soft">
      {t("record_audio.list_more", "… {{count}} more", { count })}
    </li>
  );

  return (
    <>
      {start > 0 && gap(start, "before")}
      {list.slice(start, end).map((item, offset) => {
        const position = start + offset;
        return (
          <li key={itemKey(item)}>
            <button
              type="button"
              onClick={() => onPick(position)}
              aria-current={position === index ? "step" : undefined}
              className={cn(
                "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition",
                position === index ? "bg-ai-soft font-semibold text-ai-dark" : "text-sumi hover:bg-ghost-hover",
              )}
            >
              {item.target === "word" ? (
                <Type aria-hidden className="h-3.5 w-3.5 shrink-0 text-sumi-soft" />
              ) : (
                <MessageSquareText aria-hidden className="h-3.5 w-3.5 shrink-0 text-sumi-soft" />
              )}
              <span className="min-w-0 flex-1 truncate">{item.text}</span>
              {statusIcon(item)}
            </button>
          </li>
        );
      })}
      {end < list.length && gap(list.length - end, "after")}
    </>
  );
});
