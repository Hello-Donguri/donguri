"use client";

import Image from "next/image";
import { MessageSquareQuote } from "lucide-react";
import { useTranslations } from "@/components/i18n/locale-provider";
import { HUE_VAR_CLASSES, HUES, hueVars } from "@/components/ui/hue";
import { Text } from "@/components/ui/text";
import { ListenButton, ProgressSegments, SpeakButton } from "@/components/vocab/session-ui";
import { lessonAccent } from "@/components/vocab/word-lesson";
import type { HeroLessonWord } from "@/lib/dal";
import { cn } from "@/lib/utils";

// The board's word if the recorded one can't be loaded (see
// getHeroLessonWord): no recordings, so Listen reads it out instead.
const FALLBACK: Omit<HeroLessonWord, "audio" | "image" | "deckTitle"> & { audio: null } = {
  term: "acorn",
  translation: "どんぐり",
  wordType: "noun",
  audio: null,
  example: {
    en: "A squirrel hid an acorn under the tree.",
    ja: "リスが木の下にどんぐりを隠しました。",
    enHighlight: "acorn",
    jaHighlight: "どんぐり",
    audio: null,
  },
};

// A sentence with its highlighted part picked out, as the learn card does.
function Marked({ text, highlight, className }: { text: string; highlight: string | null; className: string }) {
  const index = highlight ? text.indexOf(highlight) : -1;
  if (!highlight || index === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, index)}
      <span className={className}>{highlight}</span>
      {text.slice(index + highlight.length)}
    </>
  );
}

// A lesson on a signboard, built from the learn card's own pieces (see
// LearnSession and WordLesson): the vocab card's blue sticker accent, the
// progress pill on its top edge, the deck and word type pills, the word
// with its Listen button, the meaning under a dashed line, and the
// example panel with its raspberry label. Shrunk to fit the board.
function LessonBoard({ lesson }: { lesson: HeroLessonWord | null }) {
  const t = useTranslations();
  const accent = lessonAccent("vocab");
  const word = lesson ?? FALLBACK;
  const example = word.example;

  return (
    <div className="relative flex flex-col items-center">
      <div className={cn("relative z-10 w-full rounded-4xl bg-raised-bright p-3 pt-5 sm:p-4 sm:pt-6", accent.card)}>
        {/* How far through the batch, across the card's top border. */}
        <div
          className={cn(
            "sticker absolute top-0 left-1/2 flex -translate-x-1/2 -translate-y-1/2 -rotate-1 items-center gap-2 rounded-full px-3 py-1 whitespace-nowrap",
            accent.vars,
          )}
        >
          <span className="font-nunito text-[10px] font-black tracking-[0.14em] text-white uppercase sm:text-xs">
            {t("learn_session.word_progress", "Word {{current}} of {{total}}", { current: 1, total: 3 })}
          </span>
          <div className="hidden w-12 shrink-0 sm:block">
            <ProgressSegments current={1} total={3} onSticker />
          </div>
        </div>

        {/* The deck on the left, the word type on the right (see DeckPill). */}
        <div className="flex items-center justify-between gap-2">
          <span
            className={cn(
              "sticker inline-block -rotate-2 rounded-full whitespace-nowrap px-2.5 py-0.5 font-nunito text-[9px] font-black uppercase tracking-[0.12em] sm:text-[10px]",
              HUE_VAR_CLASSES.tangerine,
            )}
          >
            {lesson?.deckTitle ?? t("home.hero.lesson_deck", "Stage 1 Vocabulary")}
          </span>
          {word.wordType && (
          <span
            className={cn(
              "rounded-full border-2 border-(--sticker-line) bg-(--sticker-wash) px-2 py-0.5 font-nunito text-[9px] font-extrabold uppercase tracking-[0.12em] text-(--sticker-ink) sm:text-[10px] dark:text-(--sticker)",
              HUE_VAR_CLASSES.goldenOchre,
            )}
          >
            {t(`word_type.${word.wordType}`, word.wordType)}
          </span>
          )}
        </div>

        <div className="flex flex-col items-center text-center">
          <Text variant="display" as="p" lang="en" className="mt-2 text-4xl sm:text-5xl">
            {word.term}
          </Text>
          {/* Its real recordings: the female and male voices, as in a
              lesson. No word id, so a visitor's plays aren't counted in the
              word's listening stats. */}
          <div className="mt-2">
            <ListenButton text={word.term} language="en" audio={word.audio} />
          </div>
          <div className="mt-3 flex w-full flex-col items-center border-t-2 border-dashed border-(--sticker-line) pt-2.5">
            <Text variant="h1" as="p" lang="ja" className="text-2xl leading-tight font-black tracking-tight sm:text-3xl">
              {word.translation}
            </Text>
          </div>
        </div>

        {example && (
        <div className={cn("mt-3 rounded-2xl px-3 py-2.5 text-left", accent.panel)}>
          <Text
            variant="eyebrow"
            className={cn(
              "mb-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-medium tracking-[0.14em]",
              accent.label,
            )}
          >
            <MessageSquareQuote aria-hidden className="h-3 w-3" />
            {t("learn_session.example", "Example")}
          </Text>
          {/* The example's own recordings, under it rather than beside as
              on the full-size card, so the sentence keeps the board's width. */}
          <div className="flex flex-col gap-1.5">
            <div className="min-w-0">
              <Text lang="en" className="text-sm leading-snug text-sumi sm:text-base">
                <Marked text={example.en} highlight={example.enHighlight} className={accent.highlight} />
              </Text>
              <Text lang="ja" className="mt-0.5 text-xs text-sumi-soft sm:text-sm">
                <Marked text={example.ja} highlight={example.jaHighlight} className={accent.highlight} />
              </Text>
            </div>
            <div className="self-end">
              <SpeakButton text={example.en} language="en" audio={example.audio} />
            </div>
          </div>
        </div>
        )}
      </div>
      {/* The signboard's two posts, down into the hill. */}
      <div aria-hidden className="flex w-full justify-between px-[16%]" style={hueVars(HUES.tangerine)}>
        <span className="h-10 w-3 rounded-b-sm border-2 border-t-0 border-(--sticker-ink) bg-(--sticker) sm:h-14 sm:w-4" />
        <span className="h-10 w-3 rounded-b-sm border-2 border-t-0 border-(--sticker-ink) bg-(--sticker) sm:h-14 sm:w-4" />
      </div>
    </div>
  );
}

// A round bush, outlined like the stickers.
function Bush({ hue, className }: { hue: string; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 120 100" className={className} style={hueVars(hue)}>
      <path
        d="M10 98 C0 70 14 46 36 46 C38 22 62 10 80 22 C100 20 116 40 110 62 C120 74 116 94 108 98 Z"
        className="fill-(--sticker) stroke-(--sticker-ink)"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <path d="M40 62 q8 -8 16 0 M74 50 q8 -8 16 0" className="fill-none stroke-(--sticker-ink)" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  );
}

// A tree: a puffy crown on a short trunk.
function Tree({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 120 160" className={className}>
      <g style={hueVars(HUES.tangerine)}>
        <rect x="52" y="96" width="16" height="62" rx="3" className="fill-(--sticker-ink) stroke-(--sticker-ink)" strokeWidth="4" />
      </g>
      <g style={hueVars(HUES.jadeGreen)}>
        <path
          d="M20 104 C2 96 2 66 20 58 C16 30 40 10 62 16 C84 6 110 26 104 52 C122 64 118 98 98 106 C84 120 36 120 20 104 Z"
          className="fill-(--sticker) stroke-(--sticker-ink)"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <path d="M44 66 q7 6 14 0 M70 66 q7 6 14 0" className="fill-none stroke-(--sticker-ink)" strokeWidth="3.5" strokeLinecap="round" />
      </g>
    </svg>
  );
}

// The hero's picture: Donguri and friends round a lesson signboard, in front
// of a big pale sun, standing on the hills along the bottom of the band
// (see HeroHills). Sized by its width, so everything keeps its place.
export function HeroScene({ lesson }: { lesson: HeroLessonWord | null }) {
  return (
    <div className="relative mx-auto aspect-[10/11] w-full max-w-xl sm:aspect-[10/8]">
      {/* The sun, behind everything, the hills included (a negative z
          inside the hero band's isolated layer). */}
      <span aria-hidden className="absolute top-[4%] left-1/2 -z-10 aspect-square w-[92%] -translate-x-1/2 rounded-full bg-white/35 dark:bg-white/10" />

      <Bush hue={HUES.tangerine} className="absolute bottom-[2%] left-[-2%] w-[22%]" />
      <Tree className="absolute right-[-4%] bottom-[2%] w-[24%]" />

      <div className="absolute bottom-0 left-1/2 w-[62%] -translate-x-1/2 sm:w-[50%]">
        <LessonBoard lesson={lesson} />
      </div>

      <Image
        src="/images/hero-friends.webp"
        alt=""
        width={410}
        height={386}
        priority
        className="absolute bottom-[-1%] left-[-3%] w-[34%]"
      />
      <Image
        src="/images/hero-charles.webp"
        alt=""
        width={304}
        height={430}
        priority
        className="absolute right-[3%] bottom-[-1%] w-[27%]"
      />
    </div>
  );
}

// Rolling hills along the foot of the hero band: a lighter back hill and a
// darker ground in front, both from the jade sticker hue.
export function HeroHills({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 1440 160"
      preserveAspectRatio="none"
      className={cn("pointer-events-none absolute inset-x-0 bottom-0 w-full", className)}
      style={hueVars(HUES.jadeGreen)}
    >
      <path d="M0 50 C260 10 520 20 760 48 C1000 76 1220 30 1440 40 L1440 160 L0 160 Z" className="fill-(--sticker-line)" />
      <path d="M0 96 C320 70 620 74 900 92 C1140 108 1300 84 1440 80 L1440 160 L0 160 Z" className="fill-(--sticker-ink)" />
    </svg>
  );
}
