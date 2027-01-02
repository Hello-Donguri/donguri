"use client";

import { useEffect, useRef } from "react";

// Timing how long learners spend studying (see sections 69 and 70 of
// supabase/schema.sql). Learn, test and review sessions mix words from
// several decks, so their time is kept per word on screen and
// app/api/study-time adds it to that word's deck (deck_study_time). Daily
// challenge chats with Charles Duck are timed per course instead
// (challenge_study_time), and hand-built lessons per lesson (added to the
// lesson's deck, mode "lesson").

export type StudyMode = "learn" | "test" | "review" | "challenge" | "lesson";
// `id` is the word on screen, for "challenge" the course's slug, and for
// "lesson" the lesson's id.
export type StudyTimeEntry = { id: string; seconds: number };

// Stop counting after this long with no clicks, keys, taps or scrolling —
// someone who walked away mid-lesson.
const IDLE_MS = 2 * 60_000;
const TICK_MS = 1_000;
const FLUSH_MS = 30_000;
// One tick never adds more than this, so a timer the browser held back
// (a sleeping laptop, a throttled tab) can't count the gap.
const MAX_TICK_MS = 5_000;

const ACTIVITY_EVENTS = ["pointerdown", "keydown", "wheel", "scroll", "touchstart"] as const;

function send(mode: StudyMode, entries: StudyTimeEntry[]) {
  const body = JSON.stringify({ mode, entries });
  try {
    if (navigator.sendBeacon?.("/api/study-time", new Blob([body], { type: "application/json" }))) return;
  } catch {}
  void fetch("/api/study-time", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => {});
}

// Counts time against `id` (see StudyTimeEntry) while the tab is visible
// and the learner has been active in the last two minutes; null pauses it
// (e.g. the results screen). Sent every 30 seconds, and when the tab is hidden or the page is
// left.
export function useStudyTime(mode: StudyMode, id: string | null | undefined) {
  const idRef = useRef(id);
  useEffect(() => {
    idRef.current = id;
  }, [id]);

  useEffect(() => {
    // Milliseconds per id not yet sent.
    const pending = new Map<string, number>();
    let lastTick = Date.now();
    let lastActivity = lastTick;

    const tick = () => {
      const now = Date.now();
      const elapsed = Math.min(now - lastTick, MAX_TICK_MS);
      lastTick = now;
      const current = idRef.current;
      if (!current || document.visibilityState !== "visible" || now - lastActivity > IDLE_MS) return;
      pending.set(current, (pending.get(current) ?? 0) + elapsed);
    };

    // Whole seconds only; the leftover milliseconds wait for the next send.
    const flush = () => {
      tick();
      const entries: StudyTimeEntry[] = [];
      for (const [key, ms] of pending) {
        const seconds = Math.floor(ms / 1000);
        if (seconds === 0) continue;
        entries.push({ id: key, seconds });
        const rest = ms - seconds * 1000;
        if (rest > 0) pending.set(key, rest);
        else pending.delete(key);
      }
      if (entries.length > 0) send(mode, entries);
    };

    const onActivity = () => {
      lastActivity = Date.now();
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        flush();
      } else {
        // Coming back counts as activity, and the time away isn't counted.
        lastTick = lastActivity = Date.now();
      }
    };

    for (const event of ACTIVITY_EVENTS) {
      window.addEventListener(event, onActivity, { passive: true, capture: true });
    }
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    const ticker = window.setInterval(tick, TICK_MS);
    const flusher = window.setInterval(flush, FLUSH_MS);

    return () => {
      flush();
      window.clearInterval(ticker);
      window.clearInterval(flusher);
      for (const event of ACTIVITY_EVENTS) {
        window.removeEventListener(event, onActivity, { capture: true });
      }
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
    };
  }, [mode]);
}
