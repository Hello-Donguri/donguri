"use client";

import Image from "next/image";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import {
  motion,
  useMotionValue,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { Check, Flag, Sparkles } from "lucide-react";
import {
  ScrollStory,
  useStep,
  type StoryCopy,
} from "@/components/landing/story/scroll-story";
import { HUES, hueVars } from "@/components/ui/hue";
import DuckOnThePhone from "@/components/icons/DuckOnPhone";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

export type ChatLabels = {
  hello: string;
  topic: string;
  wrapUp: string;
  wordsToTry: string;
  great: string;
  fix: string;
  wordUsed: string;
  wordsUsed: string;
  moreNatural: string;
  reportLabel: string;
  reportTitle: string;
  scores: { label: string; score: number }[];
};

// Today's words, and when (in scroll progress) each gets used.
const WORDS = [
  { term: "because", usedAt: 0.45 },
  { term: "order", usedAt: 0.61 },
  { term: "relax", usedAt: 0.61 },
];

// How many messages the chat lasts, as in the real one
// (CONVERSATION_LENGTH in lib/conversation-types.ts), and when the
// learner's two get sent.
const LENGTH = 5;
const SENT_AT = [0.45, 0.61];

// Step 4: the daily chat with Charles. He pops up on his phone with a
// hello, then the chat takes over, styled after the real one
// (components/vocab/conversation/conversation-challenge.tsx): today's topic
// and the message dots up top, the words to try using, his question, the
// learner's reply — with a little check under it, a "+1 word" when one of
// today's words comes up and a more natural way to say it when something's
// off — and, to wrap up, the report card with XP and the four scores.
export function ChatStory({
  copy,
  labels,
}: {
  copy: StoryCopy;
  labels: ChatLabels;
}) {
  return (
    <ScrollStory
      id="daily-challenge"
      copy={copy}
      accent={HUES.lavender}
      tone="washi-soft"
      screens={3.2}
    >
      {(progress) => <ChatScene progress={progress} labels={labels} />}
    </ScrollStory>
  );
}

function ChatScene({
  progress,
  labels,
}: {
  progress: MotionValue<number>;
  labels: ChatLabels;
}) {
  // Charles's entrance: in big and wobbly on his phone, saying hello…
  const charlesScale = useTransform(
    progress,
    [0.02, 0.1, 0.13, 0.22, 0.29],
    [0, 1.12, 1, 1, 0],
    { clamp: true },
  );
  const charlesRotate = useTransform(
    progress,
    [0.02, 0.1, 0.16, 0.2],
    [-24, 6, -3, 0],
    { clamp: true },
  );
  const helloOpacity = useTransform(
    progress,
    [0.1, 0.14, 0.22, 0.26],
    [0, 1, 1, 0],
    { clamp: true },
  );
  const helloScale = useTransform(progress, [0.1, 0.14], [0.5, 1], {
    clamp: true,
  });

  // …then the chat window takes over.
  const chatOpacity = useStep(progress, 0.27, 0.33);
  const chatScale = useTransform(progress, [0.27, 0.33], [0.85, 1], {
    clamp: true,
  });

  // The messages scroll up as the chat outgrows its window, like the real
  // one does — by however much it overflows, measured, so it works at any
  // width and in either language.
  const viewportRef = useRef<HTMLDivElement>(null);
  const columnRef = useRef<HTMLDivElement>(null);
  const overflow = useMotionValue(0);
  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const column = columnRef.current;
    if (!viewport || !column) return;
    const measure = () =>
      overflow.set(
        Math.max(0, column.offsetHeight - viewport.clientHeight + 16),
      );
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(column);
    return () => observer.disconnect();
  }, [overflow]);
  const scrollY = useTransform([progress, overflow], ([p, o]) => {
    const t = Math.min(1, Math.max(0, ((p as number) - 0.5) / 0.18));
    return -(o as number) * t;
  });

  return (
    <div className="relative min-h-[30rem]">
      <motion.div
        style={{ scale: charlesScale, rotate: charlesRotate }}
        className="absolute inset-x-0 top-4 z-20 mx-auto flex w-60 flex-col items-center"
      >
        <motion.p
          style={{ opacity: helloOpacity, scale: helloScale }}
          className="relative mb-2 rounded-3xl bg-raised px-5 py-3 font-nunito text-xl font-black text-sumi shadow-lg"
        >
          {labels.hello}
          <span
            aria-hidden
            className="absolute -bottom-2 left-1/2 h-4 w-4 -translate-x-1/2 rotate-45 bg-raised"
          />
        </motion.p>
        <div className="h-52 w-52 drop-shadow-lg">
          <DuckOnThePhone aria-hidden width="100%" height="100%" />
        </div>
        <span className="sticker -mt-2 -rotate-3 rounded-xl px-4 py-1 font-nunito text-sm font-black">
          Charles Duck
        </span>
      </motion.div>

      <motion.section
        style={{ opacity: chatOpacity, scale: chatScale }}
        className="relative z-10 flex h-[30rem] flex-col overflow-hidden rounded-4xl border-2 border-(--sticker-line) bg-raised shadow-[3px_4px_0_0_var(--sticker-line)]"
      >
        <header className="flex items-center gap-3 border-b border-card-border bg-raised px-4 py-3">
          <Avatar className="h-10 w-10" />
          <div className="min-w-0 flex-1">
            <Text
              variant="body"
              translate="no"
              className="font-semibold leading-tight"
            >
              Charles Duck
            </Text>
            <Text variant="caption" className="truncate">
              {labels.topic}
            </Text>
          </div>
          <MessageDots progress={progress} />
          <span className="hidden items-center gap-1 rounded-xl bg-matcha px-2.5 py-1.5 text-xs font-semibold text-washi shadow-sm min-[400px]:inline-flex">
            <Flag aria-hidden className="h-3.5 w-3.5" />
            {labels.wrapUp}
          </span>
        </header>

        <div className="flex items-center gap-2 overflow-hidden border-b border-card-border bg-(--sticker-wash) px-4 py-2">
          <span className="shrink-0 text-[11px] font-semibold text-(--sticker-ink) dark:text-(--sticker)">
            {labels.wordsToTry}
          </span>
          {WORDS.map((word) => (
            <WordChip key={word.term} progress={progress} {...word} />
          ))}
        </div>

        <div
          ref={viewportRef}
          className="relative flex-1 overflow-hidden bg-washi-soft/60"
        >
          <motion.div
            ref={columnRef}
            style={{ y: scrollY }}
            className="flex flex-col gap-2.5 px-3 py-4"
          >
            <Message progress={progress} at={0.35} from="charles">
              Hi Yuki! Did you do anything fun this weekend?
            </Message>
            <Typing progress={progress} start={0.39} end={0.45} />
            <Message progress={progress} at={0.45} from="you">
              Yes! I went to a café <Used>because</Used> it was raining.
            </Message>
            <Feedback progress={progress} at={0.48} tone="great">
              <FeedbackHead
                icon={<Check aria-hidden className="h-3.5 w-3.5" />}
              >
                {labels.great}
              </FeedbackHead>
              <WordsBadge>{labels.wordUsed}</WordsBadge>
            </Feedback>
            <Message progress={progress} at={0.53} from="charles">
              Smart move! Cafés are the best on rainy days ☕ What did you get?
            </Message>
            <Typing progress={progress} start={0.56} end={0.61} />
            <Message progress={progress} at={0.61} from="you">
              I <Used>order</Used>ed a hot chocolate and <Used>relax</Used> with
              a book.
            </Message>
            <Feedback progress={progress} at={0.64} tone="fix">
              <FeedbackHead
                icon={<Sparkles aria-hidden className="h-3.5 w-3.5" />}
              >
                {labels.fix}
              </FeedbackHead>
              <WordsBadge>{labels.wordsUsed}</WordsBadge>
              <span className="mt-2 block w-full rounded-xl bg-matcha-soft px-3 py-2">
                <span className="block text-[11px] font-semibold uppercase tracking-wide text-matcha-dark">
                  {labels.moreNatural}
                </span>
                <span className="block font-medium text-sumi">
                  …and <strong className="text-matcha-dark">relaxed</strong>{" "}
                  with a book.
                </span>
              </span>
            </Feedback>
          </motion.div>
        </div>

        <Report progress={progress} labels={labels} />
      </motion.section>
    </div>
  );
}

function Avatar({ className }: { className?: string }) {
  return (
    <Image
      src="/images/charles-profile.svg"
      alt=""
      width={96}
      height={96}
      className={cn(
        "shrink-0 rounded-full bg-washi-soft object-cover shadow-sm ring-2 ring-washi",
        className,
      )}
    />
  );
}

// The five message dots, filling as the learner sends each one.
function MessageDots({ progress }: { progress: MotionValue<number> }) {
  return (
    <span aria-hidden className="flex items-center gap-1">
      {Array.from({ length: LENGTH }, (_, index) => (
        <MessageDot key={index} progress={progress} index={index} />
      ))}
    </span>
  );
}

function MessageDot({
  progress,
  index,
}: {
  progress: MotionValue<number>;
  index: number;
}) {
  const sentAt = SENT_AT[index];
  const fill = useTransform(progress, (p) =>
    sentAt !== undefined && p >= sentAt ? 1 : 0,
  );
  return (
    <span className="relative h-2 w-2 rounded-full bg-neutral-soft">
      <motion.span
        style={{ scale: fill }}
        className="absolute inset-0 rounded-full bg-(--sticker)"
      />
    </span>
  );
}

// One of today's words, ticked off when it comes up.
function WordChip({
  progress,
  term,
  usedAt,
}: {
  progress: MotionValue<number>;
  term: string;
  usedAt: number;
}) {
  const used = useStep(progress, usedAt, usedAt + 0.02);
  const tick = useTransform(
    progress,
    [usedAt, usedAt + 0.02, usedAt + 0.03],
    [0, 1.3, 1],
    {
      clamp: true,
    },
  );

  return (
    <span className="relative inline-flex shrink-0 items-center gap-1 overflow-hidden rounded-full bg-raised py-0.5 pr-2.5 pl-1 text-xs font-semibold text-sumi ring-1 ring-card-border">
      <motion.span
        aria-hidden
        style={{ opacity: used }}
        className="absolute inset-0 bg-matcha-soft ring-1 ring-matcha/30"
      />
      <span className="relative flex h-4 w-4 items-center justify-center rounded-full border-2 border-card-border">
        <motion.span
          style={{ scale: tick }}
          className="absolute -inset-0.5 flex items-center justify-center rounded-full bg-matcha text-washi"
        >
          <Check aria-hidden className="h-2.5 w-2.5" strokeWidth={3.5} />
        </motion.span>
      </span>
      <span className="relative">{term}</span>
    </span>
  );
}

// One of today's words, picked out in the learner's message.
function Used({ children }: { children: ReactNode }) {
  return (
    <mark className="rounded bg-washi/25 px-0.5 font-bold text-washi">
      {children}
    </mark>
  );
}

function Message({
  progress,
  at,
  from,
  children,
}: {
  progress: MotionValue<number>;
  at: number;
  from: "charles" | "you";
  children: ReactNode;
}) {
  const opacity = useStep(progress, at, at + 0.03);
  const y = useStep(progress, at, at + 0.04, 20, 0);
  const scale = useTransform(
    progress,
    [at, at + 0.03, at + 0.045],
    [0.6, 1.05, 1],
    { clamp: true },
  );

  return (
    <motion.div
      style={{ opacity, y }}
      className={cn("flex items-end gap-2", from === "you" && "justify-end")}
    >
      {from === "charles" && <Avatar className="h-7 w-7" />}
      <motion.p
        style={{
          scale,
          transformOrigin: from === "you" ? "right bottom" : "left bottom",
        }}
        className={
          from === "you"
            ? "max-w-[80%] rounded-[1.25rem] rounded-br-md bg-(--sticker) px-4 py-2.5 text-sm leading-snug text-washi shadow-sm"
            : "max-w-[80%] rounded-[1.25rem] rounded-bl-md bg-raised px-4 py-2.5 text-sm leading-snug text-sumi shadow-sm ring-1 ring-card-border"
        }
      >
        {children}
      </motion.p>
    </motion.div>
  );
}

// Charles typing — the dots under his avatar, there and then gone.
function Typing({
  progress,
  start,
  end,
}: {
  progress: MotionValue<number>;
  start: number;
  end: number;
}) {
  const opacity = useTransform(
    progress,
    [start, start + 0.01, end - 0.01, end],
    [0, 1, 1, 0],
    { clamp: true },
  );
  const height = useTransform(
    progress,
    [start, start + 0.01, end - 0.01, end],
    [0, 40, 40, 0],
    { clamp: true },
  );

  return (
    <motion.div
      style={{ opacity, height }}
      className="flex items-end gap-2 overflow-hidden"
    >
      <Avatar className="h-7 w-7" />
      <span className="flex items-center gap-1 rounded-[1.25rem] rounded-bl-md bg-raised px-4 py-3 shadow-sm ring-1 ring-card-border">
        {[0, 1, 2].map((dot) => (
          <span
            key={dot}
            className="h-2 w-2 animate-bounce rounded-full bg-sumi-soft/60"
            style={{ animationDelay: `${dot * 150}ms` }}
          />
        ))}
      </span>
    </motion.div>
  );
}

// Charles's light check under a message, with its tail pointing up at it:
// green when it's spot on, golden when there's a better way to say it.
function Feedback({
  progress,
  at,
  tone,
  children,
}: {
  progress: MotionValue<number>;
  at: number;
  tone: "great" | "fix";
  children: ReactNode;
}) {
  const opacity = useStep(progress, at, at + 0.03);
  const y = useStep(progress, at, at + 0.04, -8, 0);
  const border = tone === "great" ? "border-matcha/40" : "border-kin/60";

  return (
    <motion.aside
      style={{ opacity, y }}
      className={cn(
        "relative ml-auto flex w-full max-w-72 flex-wrap items-center rounded-2xl border bg-raised px-3 py-2 text-sm shadow-sm",
        border,
        tone === "great" ? "text-matcha-dark" : "text-acorn",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "absolute -top-1.5 right-6 h-3 w-3 rotate-45 border-t border-l bg-raised",
          border,
        )}
      />
      {children}
    </motion.aside>
  );
}

function FeedbackHead({
  icon,
  children,
}: {
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <span className="relative flex items-center gap-1.5 text-xs font-semibold">
      {icon}
      {children}
    </span>
  );
}

function WordsBadge({ children }: { children: ReactNode }) {
  return (
    <span className="relative ml-auto rounded-full bg-matcha px-1.5 text-[10px] font-semibold text-washi">
      {children}
    </span>
  );
}

// Wrapping up: the report card slides in over the chat — XP stuck on top
// and the four scores filling in turn.
function Report({
  progress,
  labels,
}: {
  progress: MotionValue<number>;
  labels: ChatLabels;
}) {
  const opacity = useStep(progress, 0.72, 0.76);
  const y = useStep(progress, 0.72, 0.77, 60, 0);
  const xpScale = useTransform(progress, [0.9, 0.93, 0.95], [0, 1.4, 1], {
    clamp: true,
  });
  const xpRotate = useStep(progress, 0.9, 0.95, -40, 10);

  return (
    <motion.div
      style={{ opacity, y }}
      className="absolute inset-0 z-10 flex flex-col gap-4 bg-raised px-5 pt-6 pb-5"
    >
      <div className="flex items-start gap-3">
        <Avatar className="h-12 w-12" />
        <div className="min-w-0 flex-1">
          <Text
            variant="eyebrow"
            className="text-(--sticker-ink) dark:text-(--sticker)"
          >
            {labels.reportLabel}
          </Text>
          <Text variant="h3" as="p" className="font-bold">
            {labels.reportTitle}
          </Text>
        </div>
      </div>

      <ul className="flex flex-wrap gap-1.5">
        {WORDS.map((word) => (
          <li
            key={word.term}
            className="inline-flex items-center gap-1 rounded-full bg-matcha-soft py-0.5 pr-2.5 pl-1 text-xs font-semibold text-matcha-dark"
          >
            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-matcha text-washi">
              <Check aria-hidden className="h-2.5 w-2.5" strokeWidth={3.5} />
            </span>
            {word.term}
          </li>
        ))}
      </ul>

      <dl className="flex flex-col gap-3">
        {labels.scores.map(({ label, score }, index) => (
          <ScoreBar
            key={label}
            progress={progress}
            index={index}
            label={label}
            score={score}
          />
        ))}
      </dl>

      <motion.span
        aria-hidden
        style={{
          scale: xpScale,
          rotate: xpRotate,
          ...hueVars(HUES.goldenOchre),
        }}
        className="sticker absolute top-4 right-4 flex h-16 w-16 flex-col items-center justify-center rounded-2xl font-nunito leading-none"
      >
        <Sparkles className="h-3.5 w-3.5" />
        <span className="text-lg font-black">+12</span>
        <span className="text-[10px] font-bold">XP</span>
      </motion.span>
    </motion.div>
  );
}

function ScoreBar({
  progress,
  index,
  label,
  score,
}: {
  progress: MotionValue<number>;
  index: number;
  label: string;
  score: number;
}) {
  const start = 0.78 + index * 0.025;
  const counted = useTransform(progress, [start, start + 0.05], [0, score], {
    clamp: true,
  });
  const shown = useTransform(counted, (value) => value.toFixed(1));
  const width = useTransform(counted, (value) => `${value * 10}%`);

  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <dt className="text-sumi">{label}</dt>
        <dd className="tabular-nums text-sumi">
          <motion.span className="font-semibold">{shown}</motion.span>
          <span className="text-xs text-sumi-soft">/10</span>
        </dd>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-sumi/10">
        <motion.div
          style={{ width }}
          className="h-full rounded-full bg-(--sticker)"
        />
      </div>
    </div>
  );
}
