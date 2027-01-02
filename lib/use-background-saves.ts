"use client";

import { useRef } from "react";

// Answers recorded in the background, for the test and review sessions:
// each is graded in the browser first (see AnswerSpec in
// lib/answer-check.ts), so its result shows the moment Check is pressed,
// and the server records it — grading it again from the same spec — while
// the learner reads the feedback.
//
// `save` sends one (tried twice) and passes on the XP total it comes back
// with. Replies can land out of order, so an older, lower total never
// overwrites a newer one (`onXp` only hears of rises). `settled` waits for
// every save so far — the session's end runs after it, so its bonus and
// totals count every answer. `syncXp` sets the known total directly (the
// session's end hands back the final one). `onXp` is kept from the first
// render, so it should only call state setters.
export function useBackgroundSaves(initialXp: number, onXp: (xp: number, previous: number) => void) {
  const latestXp = useRef(initialXp);
  const saves = useRef<Promise<unknown>[]>([]);
  const onXpRef = useRef(onXp);

  const save = <T extends { xp: number }>(send: () => Promise<T>, onSaved?: (result: T) => void) => {
    const saving = send()
      .catch(() => send())
      .then((result) => {
        const previous = latestXp.current;
        if (result.xp >= previous) {
          latestXp.current = result.xp;
          onXpRef.current(result.xp, previous);
        }
        onSaved?.(result);
      })
      .catch((error) => console.error("Couldn't save the answer:", error));
    saves.current.push(saving);
  };

  const settled = () => Promise.allSettled(saves.current);

  const syncXp = (xp: number) => {
    latestXp.current = xp;
  };

  return { save, settled, syncXp };
}
