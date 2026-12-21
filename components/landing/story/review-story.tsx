"use client";

import Image from "next/image";
import { useState } from "react";
import {
  motion,
  useMotionValueEvent,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { Check, Clock, PartyPopper } from "lucide-react";
import {
  ScrollStory,
  useStep,
  type StoryCopy,
} from "@/components/landing/story/scroll-story";
import { HUES, hueVars } from "@/components/landing/hue";
import { LEVEL_STYLE } from "@/components/vocab/level-style";
import type { StageLevel } from "@/lib/srs";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

type Stage = { name: string; level: StageLevel };

export type ReviewLabels = {
  review: string;
  // "Word {{current}} of {{total}}", with {{total}} already filled in.
  progress: string;
  question: string;
  great: string;
  // "Back in {{wait}}".
  backIn: string;
  complete: string;
  completeBody: string;
  // One per card, in order: the stage it's on and the one it moves up to,
  // and how long until it comes back.
  cards: { from: Stage; to: Stage; wait: string }[];
};

// The three words up for review, each a picture to match to its word.
const CARDS = [
  {
    image: "/vocab-images/noodles.webp",
    options: ["bread", "noodles", "rice", "soup"],
    answer: 1,
  },
  {
    image: "/vocab-images/milk.webp",
    options: ["milk", "cheese", "egg", "fruit"],
    answer: 0,
  },
  {
    image: "/vocab-images/bread.webp",
    options: ["potato", "meat", "fish", "bread"],
    answer: 3,
  },
];

// Each card's slice of the scroll, from springing in to popping out.
const FIRST = 0.06;
const SLOT = 0.26;
const DONE = FIRST + SLOT * CARDS.length;

// Step 3: a review session. Three words come back, one card at a time:
// pick the right word, it turns green, and a little level badge in the
// card's corner grows a stage (Seed 3 → Sapling 1) with when it'll be back
// — the levels a quiet hint, the review itself the point. Then the
// session's done. Styled after the real review
// (components/vocab/review-session.tsx); the stages and waits are the real
// ones (STAGES in lib/srs.ts).
export function ReviewStory({
  copy,
  labels,
}: {
  copy: StoryCopy;
  labels: ReviewLabels;
}) {
  return (
    <ScrollStory id="reviews" copy={copy} accent={HUES.raspberry} screens={2.8}>
      {(progress) => <ReviewScene progress={progress} labels={labels} />}
    </ScrollStory>
  );
}

function ReviewScene({
  progress,
  labels,
}: {
  progress: MotionValue<number>;
  labels: ReviewLabels;
}) {
  // Which word is up — drives the header's count and dots.
  const [current, setCurrent] = useState(0);
  useMotionValueEvent(progress, "change", (p) =>
    setCurrent(
      Math.min(CARDS.length - 1, Math.max(0, Math.floor((p - FIRST) / SLOT))),
    ),
  );

  const sceneOpacity = useStep(progress, 0, 0.05);
  const sceneY = useStep(progress, 0, 0.06, 60, 0);
  const headerOpacity = useStep(progress, DONE - 0.02, DONE, 1, 0);

  return (
    <motion.div
      style={{ opacity: sceneOpacity, y: sceneY }}
      className="relative flex min-h-[30rem] flex-col"
    >
      <motion.div
        style={{ opacity: headerOpacity }}
        className="mb-4 flex flex-col items-center gap-2 text-center"
      >
        <span className="rounded-full bg-(--sticker-band) px-4 py-1 text-sm font-semibold text-(--sticker-ink) dark:text-(--sticker)">
          {labels.review}
        </span>
        <Text variant="small">
          {labels.progress.replace("{{current}}", String(current + 1))}
        </Text>
        <span aria-hidden className="flex gap-1.5">
          {CARDS.map((_, index) => (
            <span
              key={index}
              className={cn(
                "h-2 rounded-full transition-all duration-300",
                index < current
                  ? "w-2 bg-(--sticker)"
                  : index === current
                    ? "w-6 bg-(--sticker)"
                    : "w-2 bg-sumi/10",
              )}
            />
          ))}
        </span>
      </motion.div>

      <div className="relative flex-1">
        {CARDS.map((card, index) => (
          <ReviewCard
            key={card.image}
            progress={progress}
            start={FIRST + index * SLOT}
            card={card}
            stage={labels.cards[index]}
            labels={labels}
          />
        ))}
        <Complete progress={progress} labels={labels} />
      </div>
    </motion.div>
  );
}

function ReviewCard({
  progress,
  start,
  card,
  stage,
  labels,
}: {
  progress: MotionValue<number>;
  start: number;
  card: (typeof CARDS)[number];
  stage: ReviewLabels["cards"][number];
  labels: ReviewLabels;
}) {
  const pick = start + 0.09;
  const levelUp = start + 0.14;
  const out = start + 0.22;

  // In from the right, out to the left, as in the real session.
  const opacity = useTransform(
    progress,
    [start, start + 0.03, out, out + 0.035],
    [0, 1, 1, 0],
    { clamp: true },
  );
  const x = useTransform(
    progress,
    [start, start + 0.04, out, out + 0.04],
    [90, 0, 0, -90],
    { clamp: true },
  );
  const rotate = useTransform(
    progress,
    [start, start + 0.04, out, out + 0.04],
    [6, 0, 0, -6],
    { clamp: true },
  );
  const feedbackOpacity = useStep(progress, pick + 0.015, pick + 0.04);
  const feedbackY = useStep(progress, pick + 0.015, pick + 0.045, 10, 0);

  return (
    <motion.div
      style={{ opacity, x, rotate }}
      className="absolute inset-x-0 top-0 flex flex-col gap-3"
    >
      <div className="relative rounded-3xl border-2 border-(--sticker-line) bg-raised px-5 pt-5 pb-4 text-center shadow-[3px_4px_0_0_var(--sticker-line)]">
        <LevelBadge progress={progress} at={levelUp} stage={stage} />
        <Image
          src={card.image}
          alt=""
          width={400}
          height={400}
          className="mx-auto h-28 w-28 object-contain sm:h-32 sm:w-32"
        />
        <Text variant="eyebrow" className="mt-2 font-medium">
          {labels.question}
        </Text>
        <WaitNote
          progress={progress}
          at={levelUp}
          wait={stage.wait}
          labels={labels}
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        {card.options.map((option, index) => (
          <Option
            key={option}
            progress={progress}
            at={pick}
            right={index === card.answer}
          >
            {option}
          </Option>
        ))}
      </div>

      <motion.p
        style={{ opacity: feedbackOpacity, y: feedbackY }}
        className="flex items-center justify-center gap-2 rounded-2xl bg-matcha-soft px-4 py-3 text-sm font-semibold text-matcha-dark"
      >
        <Check aria-hidden className="h-4 w-4" strokeWidth={3} />
        {labels.great}
      </motion.p>
    </motion.div>
  );
}

function Option({
  progress,
  at,
  right,
  children,
}: {
  progress: MotionValue<number>;
  at: number;
  right: boolean;
  children: string;
}) {
  // The right one is tapped — a press, then green with a tick.
  const press = useTransform(
    progress,
    [at - 0.015, at, at + 0.02],
    right ? [1, 0.94, 1] : [1, 1, 1],
    { clamp: true },
  );
  const green = useStep(progress, at, at + 0.015);
  const fade = useStep(progress, at, at + 0.02, 1, 0.5);

  return (
    <motion.span
      style={{ scale: press, opacity: right ? 1 : fade }}
      className="relative flex h-12 items-center justify-center overflow-hidden rounded-2xl border-2 border-card-border bg-raised font-nunito text-base font-bold text-sumi"
    >
      {right && (
        <motion.span
          aria-hidden
          style={{ opacity: green }}
          className="absolute -inset-0.5 flex items-center justify-center gap-1.5 rounded-2xl border-2 border-matcha bg-matcha-soft text-matcha-dark"
        >
          <Check className="h-4 w-4" strokeWidth={3} />
          {children}
        </motion.span>
      )}
      {children}
    </motion.span>
  );
}

// The word's level, top right of the card: the stage it's on, then — once
// answered — a pop up to the next one.
function LevelBadge({
  progress,
  at,
  stage,
}: {
  progress: MotionValue<number>;
  at: number;
  stage: ReviewLabels["cards"][number];
}) {
  const fromOpacity = useStep(progress, at, at + 0.01, 1, 0);
  const toOpacity = useStep(progress, at, at + 0.01);
  const toScale = useTransform(
    progress,
    [at, at + 0.02, at + 0.035],
    [0.6, 1.25, 1],
    {
      clamp: true,
    },
  );

  return (
    <span className="absolute top-3 right-3">
      <motion.span style={{ opacity: fromOpacity }} className="block">
        <StagePill stage={stage.from} />
      </motion.span>
      <motion.span
        style={{ opacity: toOpacity, scale: toScale }}
        className="absolute top-0 right-0 block"
      >
        <StagePill stage={stage.to} />
      </motion.span>
    </span>
  );
}

function StagePill({ stage }: { stage: Stage }) {
  const style = LEVEL_STYLE[stage.level];
  const Icon = style.icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold",
        style.pill,
      )}
    >
      <Icon aria-hidden className="h-3 w-3" />
      {stage.name}
    </span>
  );
}

function WaitNote({
  progress,
  at,
  wait,
  labels,
}: {
  progress: MotionValue<number>;
  at: number;
  wait: string;
  labels: ReviewLabels;
}) {
  const opacity = useStep(progress, at + 0.01, at + 0.03);
  return (
    <motion.p
      style={{ opacity }}
      className="mt-1 inline-flex items-center gap-1 text-xs text-sumi-soft"
    >
      <Clock aria-hidden className="h-3 w-3" />
      {labels.backIn.replace("{{wait}}", wait)}
    </motion.p>
  );
}

// All three done: the session's wrap-up, with each word's new stage.
function Complete({
  progress,
  labels,
}: {
  progress: MotionValue<number>;
  labels: ReviewLabels;
}) {
  const opacity = useStep(progress, DONE, DONE + 0.04);
  const scale = useTransform(
    progress,
    [DONE, DONE + 0.04, DONE + 0.06],
    [0.8, 1.04, 1],
    {
      clamp: true,
    },
  );

  return (
    <motion.div
      style={{ opacity, scale }}
      className="absolute inset-x-0 top-0 flex flex-col items-center gap-3 rounded-3xl border-2 border-(--sticker-line) bg-raised px-5 py-7 text-center shadow-[3px_4px_0_0_var(--sticker-line)]"
    >
      <span
        style={hueVars(HUES.raspberry)}
        className="sticker flex h-14 w-14 -rotate-6 items-center justify-center rounded-2xl"
      >
        <PartyPopper aria-hidden className="h-7 w-7" />
      </span>
      <Text variant="h3" as="p" className="font-bold">
        {labels.complete}
      </Text>
      <Text variant="small" className="max-w-xs">
        {labels.completeBody}
      </Text>
      <ul className="mt-1 flex flex-wrap justify-center gap-1.5">
        {labels.cards.map((card, index) => (
          <li key={index}>
            <StagePill stage={card.to} />
          </li>
        ))}
      </ul>
    </motion.div>
  );
}
