"use client";

import type { RevealWord } from "@/lib/definitions";
import { DevModeProvider } from "@/components/dashboard/dev-mode-context";
import { WordLesson, lessonAccent } from "@/components/vocab/word-lesson";

// A word's learn card on its public page (see app/courses/[slug]/lessons),
// framed like the lesson dialog. WordLesson reads the dashboard's debug
// toggle, so it gets its own (always off) provider out here.
export function PublicLesson({ word }: { word: RevealWord }) {
  return (
    <DevModeProvider>
      <section
        className={`rounded-4xl border bg-raised p-4 shadow-sm sm:p-6 ${lessonAccent(word.path).card}`}
      >
        <WordLesson word={word} />
      </section>
    </DevModeProvider>
  );
}
