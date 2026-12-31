"use client";

import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useInView,
  useMotionValueEvent,
  useScroll,
} from "framer-motion";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";
import { Bean, Sprout, TreeDeciduous } from "lucide-react";
import { hueVars } from "@/components/ui/hue";
import { DECK_BANDS, type DeckBandKey } from "@/components/vocab/deck-bands";
import { WordImage } from "@/components/ui/word-image";
import { cn } from "@/lib/utils";
import { Text } from "@/components/ui/text";

// The deck library's three bands (see DECK_BANDS).
export type DeckLevelKey = DeckBandKey;

export type DecksLabels = {
  eyebrow: string;
  heading: string;
  body: string;
  scale: string;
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

const LEVELS: DeckLevelKey[] = DECK_BANDS.map((band) => band.key);
const bandHue = (key: DeckLevelKey) => DECK_BANDS.find((band) => band.key === key)!.hue;

// Each level's hue (the deck library's, see DECK_BANDS), its icon —
// growing from seed to tree — and its stretch of the TOEIC scale (0–990):
// a deck level is 100 points, so levels 1–3 are TOEIC 100–300.
const LEVEL: Record<
  DeckLevelKey,
  {
    hue: string;
    icon: typeof Bean;
    from: number;
    to: number;
    character: { src: string; width: number; height: number };
  }
> = {
  beginner: {
    hue: bandHue("beginner"),
    icon: Bean,
    from: 100,
    to: 300,
    character: {
      src: "/images/learn/donguri-decks.svg",
      width: 724,
      height: 712,
    },
  },
  intermediate: {
    hue: bandHue("intermediate"),
    icon: Sprout,
    from: 400,
    to: 600,
    character: {
      src: "/images/learn/donguri-intermediate.svg",
      width: 1002,
      height: 893,
    },
  },
  advanced: {
    hue: bandHue("advanced"),
    icon: TreeDeciduous,
    from: 700,
    to: 900,
    character: {
      src: "/images/learn/donguri-advanced.svg",
      width: 787,
      height: 880,
    },
  },
};

const TOEIC_MAX = 990;
const TICKS = [0, 250, 500, 750, 990];

// How tall the section is, in screens, while it's pinned.
const SCREENS = 2.1;
// Where in the pinned scroll (0-1) each level takes over. Beginner only
// holds briefly: it's already showing (its entrance plays as the section
// scrolls into view), and a long pause on it before anything moved looked
// stuck. The other two get an even share each.
const LEVEL_STARTS = [0, 0.15, 0.55];

// Decks, by level. The section pins while you scroll through it and the
// level steps up as you go: the TOEIC ruler slides to that level's stretch
// of scores, and its real decks are dealt in below — a row to swipe
// through on a phone, side by side on wider screens. Donguri hops on the
// panel each time the level changes. The level buttons are a shortcut:
// they scroll to their level. With reduced motion asked for, it's an
// ordinary section and the buttons just switch.
export function DecksShowcase({
  labels,
  decks,
}: {
  labels: DecksLabels;
  decks: Record<DeckLevelKey, ShowcaseDeck[]>;
}) {
  const [level, setLevel] = useState<DeckLevelKey>("beginner");
  const rowRef = useRef<HTMLDivElement>(null);
  // The panel plays its entrance — the ruler filling, Donguri dropping in,
  // the decks dealt out — once it scrolls into view.
  const panelRef = useRef<HTMLDivElement>(null);
  const inView = useInView(panelRef, { once: true, amount: 0.25 });
  // After the entrance, switching level plays without its lead-in delay.
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    if (!inView) return;
    const timer = setTimeout(() => setRevealed(true), 1200);
    return () => clearTimeout(timer);
  }, [inView]);
  const id = useId();
  const current = LEVEL[level];

  const reduceMotion = usePrefersReducedMotion();
  const sectionRef = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end end"],
  });

  const show = (key: DeckLevelKey) => {
    if (key === level) return;
    setLevel(key);
    rowRef.current?.scrollTo({ left: 0 });
  };

  useMotionValueEvent(scrollYProgress, "change", (value) => {
    if (reduceMotion) return;
    const index = LEVEL_STARTS.findLastIndex((start) => value >= start);
    show(LEVELS[Math.max(0, index)]);
  });

  // A button scrolls to the middle of its level's stretch (Beginner, to
  // the very start), so the scroll and the buttons never disagree.
  const pick = (key: DeckLevelKey) => {
    const section = sectionRef.current;
    if (reduceMotion || !section) {
      show(key);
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
        ref={sectionRef}
        className="relative bg-washi"
        style={{ height: reduceMotion ? undefined : `${SCREENS * 100}svh` }}
      >
        <div
          className={cn(
            "px-4 sm:px-6",
            reduceMotion
              ? "py-20 sm:py-24"
              : // Pinned, below the phone's sticky "Start" bar.
                "sticky top-0 flex h-svh items-center overflow-hidden py-6 max-sm:pt-[4.5rem]",
          )}
        >
          <div className="mx-auto w-full max-w-5xl">
            <motion.div
              initial={{ opacity: 0, y: 32 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.6 }}
              transition={{ type: "spring", stiffness: 140, damping: 20 }}
              className="text-center"
            >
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
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.6 }}
              transition={{ duration: 0.5, delay: 0.1, ease: "easeOut" }}
            >
              <Text
                variant="lead"
                className="mx-auto mt-4 max-w-xl text-center text-pretty [@media(max-height:780px)]:hidden"
              >
                {labels.body}
              </Text>
            </motion.div>

            {/* The three levels. */}
            <div
              role="tablist"
              aria-label={labels.eyebrow}
              className="mt-6 grid grid-cols-3 gap-2 sm:mt-10 sm:gap-3"
            >
              {LEVELS.map((key, index) => {
                const active = key === level;
                const Icon = LEVEL[key].icon;
                return (
                  <motion.button
                    key={key}
                    initial={{
                      opacity: 0,
                      y: 28,
                      scale: 0.85,
                      rotate: index % 2 ? 6 : -6,
                    }}
                    whileInView={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
                    viewport={{ once: true, amount: 0.5 }}
                    transition={{
                      type: "spring",
                      stiffness: 320,
                      damping: 16,
                      delay: 0.1 + index * 0.08,
                    }}
                    type="button"
                    role="tab"
                    id={`${id}-${key}`}
                    aria-selected={active}
                    aria-controls={`${id}-panel`}
                    onClick={() => pick(key)}
                    style={hueVars(LEVEL[key].hue)}
                    className={cn(
                      // Phones: three across, so the icon sits above the words.
                      "group flex cursor-pointer flex-col items-start gap-2 rounded-2xl border-2 px-2.5 py-2.5 text-left transition-[background-color,border-color,box-shadow,translate] duration-200 sm:flex-row sm:items-center sm:gap-3 sm:px-3",
                      active
                        ? "border-(--sticker-ink) bg-(--sticker) text-washi shadow-[2px_3px_0_0_var(--sticker-ink)]"
                        : "border-(--sticker-line) bg-(--sticker-wash) hover:-translate-y-0.5 hover:bg-(--sticker-band)",
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition",
                        index % 2 ? "rotate-3" : "-rotate-3",
                        active
                          ? "bg-washi/20 text-washi"
                          : "sticker group-hover:rotate-0",
                      )}
                    >
                      <Icon aria-hidden className="h-5 w-5" />
                    </span>
                    <span className="min-w-0">
                      <span
                        className={cn(
                          "block font-nunito text-[13px] leading-tight font-black min-[400px]:text-sm sm:text-base",
                          !active &&
                            "text-(--sticker-ink) dark:text-(--sticker)",
                        )}
                      >
                        {labels.levels[key].name}
                      </span>
                      <span
                        className={cn(
                          "block text-[11px] leading-snug font-semibold",
                          active ? "text-washi/90" : "text-sumi-soft",
                        )}
                      >
                        {labels.levels[key].toeic}
                        <br />
                        {labels.levels[key].cefr}
                      </span>
                    </span>
                  </motion.button>
                );
              })}
            </div>

            <motion.div
              ref={panelRef}
              initial={{ opacity: 0, y: 40 }}
              animate={inView ? { opacity: 1, y: 0 } : undefined}
              transition={{ type: "spring", stiffness: 140, damping: 20 }}
              role="tabpanel"
              id={`${id}-panel`}
              aria-labelledby={`${id}-${level}`}
              style={hueVars(current.hue)}
              className="relative mt-4 rounded-4xl border-2 border-(--sticker-line) bg-(--sticker-wash) px-4 pt-5 pb-6 transition-colors duration-300 sm:px-8 sm:pt-7 sm:pb-8"
            >
              {/* The level's Donguri character, popping in each time the
                  level changes — each drawing fitted to the same square,
                  standing on its bottom edge. */}
              <motion.div
                initial={{ opacity: 0, y: -80, rotate: -20 }}
                animate={inView ? { opacity: 1, y: 0, rotate: 0 } : undefined}
                transition={{
                  type: "spring",
                  stiffness: 260,
                  damping: 12,
                  delay: 0.35,
                }}
                className="pointer-events-none absolute top-1 right-3 h-16 w-16 sm:-top-24 sm:right-8 sm:h-32 sm:w-32"
              >
                <AnimatePresence initial={false}>
                  <motion.div
                    key={level}
                    initial={{ opacity: 0, y: -30, scale: 0.5, rotate: -12 }}
                    animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
                    exit={{
                      opacity: 0,
                      scale: 0.6,
                      rotate: 10,
                      transition: { duration: 0.15 },
                    }}
                    transition={{ type: "spring", stiffness: 320, damping: 14 }}
                    className="absolute inset-0 flex items-end justify-center"
                  >
                    <Image
                      src={current.character.src}
                      alt=""
                      width={current.character.width}
                      height={current.character.height}
                      unoptimized
                      className="h-auto max-h-full w-auto max-w-full"
                    />
                  </motion.div>
                </AnimatePresence>
              </motion.div>

              {/* The TOEIC ruler, the level's stretch picked out. */}
              <div className="pr-20 sm:pr-32">
                <Text
                  variant="caption"
                  className="font-semibold text-(--sticker-ink) dark:text-(--sticker)"
                >
                  {labels.scale}
                </Text>
                <div className="relative mt-2 h-3 rounded-full bg-sumi/10">
                  <motion.span
                    aria-hidden
                    initial={{ left: "0%", width: "0%" }}
                    animate={
                      inView
                        ? {
                            left: `${(current.from / TOEIC_MAX) * 100}%`,
                            width: `${((current.to - current.from) / TOEIC_MAX) * 100}%`,
                          }
                        : undefined
                    }
                    transition={{
                      type: "spring",
                      stiffness: 200,
                      damping: 24,
                      delay: revealed ? 0 : 0.3,
                    }}
                    className="absolute inset-y-0 rounded-full bg-(--sticker) shadow-[1px_2px_0_0_var(--sticker-ink)]"
                  />
                </div>
                <div className="relative mt-1.5 h-4 text-[10px] font-semibold text-sumi-soft tabular-nums">
                  {TICKS.map((tick) => (
                    <span
                      key={tick}
                      className={cn(
                        "absolute top-0",
                        tick === 0
                          ? "left-0"
                          : tick === TOEIC_MAX
                            ? "right-0"
                            : "-translate-x-1/2",
                      )}
                      style={
                        tick === 0 || tick === TOEIC_MAX
                          ? undefined
                          : { left: `${(tick / TOEIC_MAX) * 100}%` }
                      }
                    >
                      {tick}
                    </span>
                  ))}
                </div>
              </div>

              {/* The level's decks: swipe on a phone, side by side wider. */}
              <div
                ref={rowRef}
                className="-mx-4 mt-5 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:grid sm:snap-none sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-3 [&::-webkit-scrollbar]:hidden"
              >
                <AnimatePresence mode="popLayout">
                  {decks[level].map((deck, index) => (
                    <motion.div
                      key={deck.id}
                      initial={{
                        opacity: 0,
                        x: 60,
                        y: 24,
                        rotate: 8,
                        scale: 0.9,
                      }}
                      animate={
                        inView
                          ? { opacity: 1, x: 0, y: 0, rotate: 0, scale: 1 }
                          : undefined
                      }
                      exit={{
                        opacity: 0,
                        scale: 0.96,
                        transition: { duration: 0.15 },
                      }}
                      transition={{
                        type: "spring",
                        stiffness: 260,
                        damping: 22,
                        delay: (revealed ? 0 : 0.45) + index * 0.09,
                      }}
                      className="w-[80%] shrink-0 snap-start sm:w-auto"
                    >
                      <DeckCard deck={deck} labels={labels} />
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </motion.div>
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
    <div className="flex h-full flex-col gap-4 rounded-2xl border border-card-border bg-washi p-4 shadow-sm sm:p-5">
      <div className="flex items-start gap-3.5">
        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-white/20 bg-neutral-soft shadow-sm sm:h-20 sm:w-20">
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
