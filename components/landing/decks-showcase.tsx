"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useMotionValueEvent,
  useScroll,
} from "framer-motion";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";
import { HUES, hueVars } from "@/components/landing/hue";
import { WordImage } from "@/components/ui/word-image";
import { cn } from "@/lib/utils";
import { Text } from "@/components/ui/text";

export type DeckLevelKey = "beginner" | "intermediate" | "advanced" | "expert";

export type DecksLabels = {
  eyebrow: string;
  heading: string;
  body: string;
  levels: Record<DeckLevelKey, { name: string; toeic: string; cefr: string }>;
  vocabulary: string;
  wordsLabel: string;
};

// A real deck from the course (see components/landing/decks.tsx), shown as
// the deck finder shows it (DeckCard in components/vocab/find-deck-modal.tsx).
export type ShowcaseDeck = {
  id: string;
  title: string;
  tags: string[];
  words: number;
  cover: string | null;
};

const LEVELS: DeckLevelKey[] = [
  "beginner",
  "intermediate",
  "advanced",
  "expert",
];

// How tall the section is, in screens.
const SCREENS = 3;

// Where in the pinned scroll (0-1) each level takes over. Neither end
// lingers: Beginner is already on screen while the section scrolls into
// view, so it hands over almost as soon as the section pins, and Expert
// only stays long enough for its cards to deal in before the page carries
// on. Intermediate and Advanced share the middle.
const LEVEL_STARTS = [0, 0.04, 0.42, 0.82];

// Each level's hue, from the landing page's palette (see hue.ts): its
// corner label, and the big disc behind the cards — the same greens,
// blues, pinks and golds the levels had, in the routine's comic style.
const LEVEL_HUE: Record<DeckLevelKey, string> = {
  beginner: HUES.jadeGreen,
  intermediate: HUES.oceanBlue,
  advanced: HUES.raspberry,
  expert: HUES.goldenOchre,
};
// Where each level's label sits around the hand of cards, clockwise from
// the top left — so moving up a level goes round the corners.
const CORNER = [
  "top-0 left-0 sm:top-2 sm:left-2",
  "top-0 right-0 sm:top-2 sm:right-2",
  "right-0 bottom-0 sm:right-2 sm:bottom-2",
  "bottom-0 left-0 sm:bottom-2 sm:left-2",
];

// Where each card sits in the fanned hand — spread out, tipped outwards,
// lower towards the edges, the middle one on top — for a hand of any size
// (the levels hold two or three decks).
function fan(index: number, count: number) {
  const offset = index - (count - 1) / 2;
  return {
    offset,
    rotate: offset * 9,
    y: Math.abs(offset) * 22,
    z: 10 - Math.round(Math.abs(offset) * 2),
  };
}

// The little burst from a level's label as it's reached.
const SPARKS = [
  { x: -46, y: -30, colour: HUES.goldenOchre },
  { x: 44, y: -34, colour: HUES.raspberry },
  { x: -30, y: -58, colour: HUES.oceanBlue },
  { x: 32, y: -60, colour: HUES.jadeGreen },
  { x: 0, y: -72, colour: HUES.tangerine },
];

const subscribeWide = (onChange: () => void) => {
  const media = window.matchMedia("(min-width: 640px)");
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
};

// Decks, from a first hello to business meetings. The section is pinned
// while you scroll through it, and the level steps up as you go. The four
// levels sit at the corners of the hand of cards, and the current one pops
// out — bigger, in its full colour, with a burst — as that level's decks
// are dealt in (the last level's flying away first) over a disc in its
// colour. Donguri, by the heading, hops each time the level changes.
// The corner labels are buttons too: they scroll to their level. With reduced motion asked for, it's an ordinary section and the
// steps just switch.
export function DecksShowcase({
  labels,
  decks,
}: {
  labels: DecksLabels;
  decks: Record<DeckLevelKey, ShowcaseDeck[]>;
}) {
  const reduceMotion = usePrefersReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const [level, setLevel] = useState<DeckLevelKey>("beginner");
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end end"],
  });
  // Wider screens spread the hand further.
  const wide = useSyncExternalStore(
    subscribeWide,
    () => window.matchMedia("(min-width: 640px)").matches,
    () => true,
  );

  useMotionValueEvent(scrollYProgress, "change", (value) => {
    if (reduceMotion) return;
    const index = LEVEL_STARTS.findLastIndex((start) => value >= start);
    const next = LEVELS[Math.max(0, index)];
    if (next !== level) setLevel(next);
  });

  // A label scrolls to the middle of its level's stretch (Beginner, to the
  // very start), so the scroll and the labels never disagree.
  const pick = (key: DeckLevelKey) => {
    const section = ref.current;
    if (reduceMotion || !section) {
      setLevel(key);
      return;
    }
    const stretch = section.offsetHeight - window.innerHeight;
    const index = LEVELS.indexOf(key);
    const from = LEVEL_STARTS[index];
    const to = LEVEL_STARTS[index + 1] ?? 1;
    window.scrollTo({
      top: section.offsetTop + (index === 0 ? 0 : (from + to) / 2) * stretch,
      behavior: "smooth",
    });
  };

  return (
    <MotionConfig reducedMotion="user">
      <section
        id="decks"
        ref={ref}
        className="relative bg-washi"
        style={{ height: reduceMotion ? undefined : `${SCREENS * 100}svh` }}
      >
        <div
          className={cn(
            "overflow-hidden px-6",
            reduceMotion
              ? "py-20 sm:py-24"
              : "sticky top-0 flex h-svh items-center",
          )}
        >
          <div className="mx-auto grid w-full max-w-6xl items-center gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-12">
            <div className="text-center lg:text-left">
              <Text
                variant="section"
                as="p"
                className="font-nunito font-extrabold tracking-[0.16em] text-acorn"
              >
                {labels.eyebrow}
              </Text>
              <Text variant="display" className="mt-3 text-balance">
                {labels.heading}
              </Text>
              <Text
                variant="lead"
                className="mx-auto mt-3 max-w-md text-pretty max-sm:hidden max-lg:[@media(max-height:820px)]:hidden lg:mx-0"
              >
                {labels.body}
              </Text>

              {/* Donguri with a ball, hopping each time the level changes. */}
              <div className="relative mx-auto mt-6 w-28 sm:w-36 lg:mx-0">
                <span
                  aria-hidden
                  className="absolute inset-x-4 bottom-0 h-4 rounded-full bg-sumi/10"
                />
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.div
                    key={level}
                    initial={{ y: -30, scale: 0.85, rotate: -8 }}
                    animate={{ y: 0, scale: 1, rotate: 0 }}
                    transition={{ type: "spring", stiffness: 300, damping: 13 }}
                    className="relative"
                  >
                    <Image
                      src="/images/learn/donguri-decks.svg"
                      alt=""
                      width={724}
                      height={712}
                      unoptimized
                      className="h-auto w-full"
                    />
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>

            {/* The hand of cards, over a disc in the level's colour. */}
            <div className="relative flex h-[22rem] items-center justify-center sm:h-[28rem]">
              {/* The four levels, one at each corner — the current one pops. */}
              <div
                role="tablist"
                aria-label={labels.eyebrow}
                className="contents"
              >
                {LEVELS.map((key, index) => {
                  const active = key === level;
                  return (
                    <motion.button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => pick(key)}
                      animate={{
                        scale: active ? 1.12 : 0.88,
                        rotate: active ? (index % 2 ? 4 : -4) : 0,
                      }}
                      whileHover={{ scale: active ? 1.16 : 0.96 }}
                      transition={{
                        type: "spring",
                        stiffness: 420,
                        damping: 12,
                      }}
                      style={hueVars(LEVEL_HUE[key])}
                      className={cn(
                        "absolute z-20 flex cursor-pointer flex-col items-center rounded-2xl px-3 py-1.5 transition-colors duration-300 sm:px-4 sm:py-2",
                        CORNER[index],
                        active
                          ? "sticker"
                          : "border-2 border-(--sticker-line) bg-(--sticker-band) text-(--sticker-ink) opacity-80 dark:text-(--sticker)",
                      )}
                    >
                      <span className="font-nunito text-sm leading-tight font-black sm:text-base">
                        {labels.levels[key].name}
                      </span>
                      <span className="text-[10px] leading-tight font-bold sm:text-[11px]">
                        {labels.levels[key].toeic}
                      </span>
                      <span className="text-[9px] leading-tight font-semibold opacity-85 sm:text-[10px]">
                        {labels.levels[key].cefr}
                      </span>
                      {active &&
                        SPARKS.map((spark, sparkIndex) => (
                          <motion.span
                            key={`${key}-${sparkIndex}`}
                            aria-hidden
                            initial={{ x: 0, y: 0, opacity: 1, scale: 0.4 }}
                            animate={{
                              x: spark.x,
                              y: spark.y * (index >= 2 ? -1 : 1),
                              opacity: 0,
                              scale: 1,
                            }}
                            transition={{ duration: 0.7, ease: "easeOut" }}
                            style={{ backgroundColor: spark.colour }}
                            className="pointer-events-none absolute top-1/2 left-1/2 h-2.5 w-2.5 rounded-full"
                          />
                        ))}
                    </motion.button>
                  );
                })}
              </div>

              <span
                aria-hidden
                style={hueVars(LEVEL_HUE[level])}
                className="absolute top-1/2 left-1/2 aspect-square w-[22rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-(--sticker-band) transition-colors duration-500 sm:w-[30rem]"
              />
              <AnimatePresence initial={false}>
                {decks[level].map((deck, index) => {
                  const place = fan(index, decks[level].length);
                  const spread = wide ? 62 : 30;
                  return (
                    <motion.div
                      key={deck.id}
                      // Dealt in from the deck (down and to the right),
                      // thrown away up and to the left.
                      initial={{
                        x: "70%",
                        y: 160,
                        rotate: 40,
                        scale: 0.6,
                        opacity: 0,
                      }}
                      animate={{
                        x: `${place.offset * spread}%`,
                        y: place.y,
                        rotate: place.rotate,
                        scale: 1,
                        opacity: 1,
                      }}
                      exit={{
                        x: "-90%",
                        y: -220,
                        rotate: -35,
                        scale: 0.7,
                        opacity: 0,
                        transition: { duration: 0.35 },
                      }}
                      transition={{
                        type: "spring",
                        stiffness: 170,
                        damping: 17,
                        delay: 0.1 + index * 0.12,
                      }}
                      whileHover={{
                        y: place.y - 18,
                        rotate: 0,
                        scale: 1.04,
                        zIndex: 20,
                      }}
                      style={{ zIndex: place.z }}
                      className="absolute w-60 sm:w-72"
                    >
                      <DeckCard deck={deck} labels={labels} />
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </section>
    </MotionConfig>
  );
}

// A real deck as the deck finder shows it (DeckCard in
// components/vocab/find-deck-modal.tsx): its cover, a Vocabulary badge
// and its tags (TOEIC, CEFR and the Japanese level name), the title, and
// how many words it holds over an empty progress track.
function DeckCard({
  deck,
  labels,
}: {
  deck: ShowcaseDeck;
  labels: DecksLabels;
}) {
  return (
    <div className="flex h-full flex-col gap-4 rounded-2xl border border-card-border bg-washi p-5 shadow-sm transition duration-300 hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-start gap-3.5">
        <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-white/20 bg-neutral-soft shadow-sm">
          {deck.cover ? (
            <WordImage
              src={deck.cover}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center bg-ai-soft font-nunito text-2xl font-bold text-ai-dark">
              {deck.title.charAt(0)}
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full bg-ai-soft px-2 py-0.5 text-[9px] font-bold tracking-[0.1em] text-ai-dark uppercase">
              {labels.vocabulary}
            </span>
            {deck.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-sumi/15 bg-washi px-2 py-0.5 text-[9px] font-semibold tracking-[0.06em] text-sumi uppercase"
              >
                {tag}
              </span>
            ))}
          </div>
          <Text variant="h3" className="mt-1.5 leading-snug text-sumi">
            {deck.title}
          </Text>
        </div>
      </div>

      <div className="mt-auto">
        <Text variant="caption" className="font-semibold text-sumi-soft">
          {labels.wordsLabel.replace("{{count}}", String(deck.words))}
        </Text>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full border border-sumi/15 bg-washi" />
      </div>
    </div>
  );
}
