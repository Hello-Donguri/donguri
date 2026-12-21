"use client";

import { motion, useTransform, type MotionValue } from "framer-motion";
import { Check, Sparkles } from "lucide-react";
import {
  ScrollStory,
  useStep,
  type StoryCopy,
} from "@/components/landing/story/scroll-story";
import { HUES, hueVars } from "@/components/landing/hue";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Text } from "@/components/ui/text";

export type QuizLabels = {
  quiz: string;
  typeYourAnswer: string;
  check: string;
  whatDoesThisMean: string;
  fillBlank: string;
  greatJob: string;
};

const OPTIONS = ["皿", "麺", "箸", "スープ"];
const RIGHT = 1;
const ANSWER = "noodles";

// Little dots that burst out of the right answer, in the landing page's
// six hues.
const CONFETTI = [
  { x: -70, y: -50, colour: HUES.raspberry },
  { x: 60, y: -60, colour: HUES.goldenOchre },
  { x: -50, y: 40, colour: HUES.oceanBlue },
  { x: 80, y: 30, colour: HUES.jadeGreen },
  { x: 0, y: -80, colour: HUES.tangerine },
  { x: 20, y: 60, colour: HUES.lavender },
];

// Step 2: a quiz playing out as you scroll — the options fly in, the right
// one is tapped and goes green with a burst and +1 XP, then the card flips
// to a fill-in-the-blank that's typed in and marked right. Styled after
// the quiz screens (components/vocab/test-session.tsx, session-ui.tsx),
// with its accents in the step's tangerine — the hue variables ScrollStory
// sets (see hueVars in components/landing/hue.ts) — "Check" as the app's
// solid green primary button, and right answers in the app's green.
export function QuizStory({
  copy,
  labels,
}: {
  copy: StoryCopy;
  labels: QuizLabels;
}) {
  return (
    <ScrollStory
      id="quizzes"
      copy={copy}
      accent={HUES.tangerine}
      tone="washi-soft"
    >
      {(progress) => <QuizCard progress={progress} labels={labels} />}
    </ScrollStory>
  );
}

function QuizCard({
  progress,
  labels,
}: {
  progress: MotionValue<number>;
  labels: QuizLabels;
}) {
  const cardScale = useTransform(progress, [0.02, 0.12, 0.16], [0.4, 1.06, 1], {
    clamp: true,
  });
  const cardRotate = useStep(progress, 0.02, 0.16, -14, 2);
  const cardOpacity = useStep(progress, 0.02, 0.08);

  // First half: multiple choice. Second half: the cloze, flipped in.
  const choiceOpacity = useStep(progress, 0.56, 0.62, 1, 0);
  const clozeOpacity = useStep(progress, 0.6, 0.66);
  const flip = useTransform(progress, [0.56, 0.66], [0, 360], { clamp: true });

  const picked = useStep(progress, 0.4, 0.44);
  const xpY = useStep(progress, 0.44, 0.56, 0, -90);
  const xpOpacity = useTransform(
    progress,
    [0.44, 0.47, 0.54, 0.56],
    [0, 1, 1, 0],
    { clamp: true },
  );
  const burst = useStep(progress, 0.43, 0.52);
  const burstOpacity = useTransform(progress, [0.43, 0.46, 0.52], [0, 1, 0], {
    clamp: true,
  });

  // Typed into the answer box, as in the real quiz — the blank in the
  // sentence stays empty until Check is pressed, then fills in green.
  const typed = useTransform(progress, [0.7, 0.8], [0, ANSWER.length], {
    clamp: true,
  });
  const typedText = useTransform(typed, (count) =>
    ANSWER.slice(0, Math.round(count)),
  );
  const placeholderOpacity = useTransform(typed, (count) =>
    count < 0.5 ? 1 : 0,
  );
  const checkScale = useTransform(progress, [0.82, 0.84, 0.86], [1, 0.92, 1], {
    clamp: true,
  });
  const checkOpacity = useStep(progress, 0.87, 0.89, 1, 0);
  const correct = useStep(progress, 0.86, 0.89);
  const answerScale = useTransform(
    progress,
    [0.86, 0.89, 0.91],
    [0.4, 1.15, 1],
    { clamp: true },
  );
  const bannerOpacity = useStep(progress, 0.88, 0.92);
  const bannerScale = useTransform(
    progress,
    [0.88, 0.92, 0.94],
    [0.96, 1.04, 1],
    { clamp: true },
  );

  return (
    <motion.div
      style={{ scale: cardScale, rotate: cardRotate, opacity: cardOpacity }}
      className="relative rounded-4xl border border-card-border bg-raised p-5 shadow-xl sm:p-6"
    >
      <motion.div
        style={{ rotateY: flip }}
        className="relative min-h-[23rem] [transform-style:preserve-3d]"
      >
        {/* Multiple choice */}
        <motion.div
          style={{ opacity: choiceOpacity }}
          className="absolute inset-0"
        >
          <span className="rounded-full bg-(--sticker-band) px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-(--sticker-ink) dark:text-(--sticker)">
            {labels.quiz}
          </span>
          <div className="mt-4 rounded-3xl border border-card-border bg-washi-soft p-5 text-center">
            <Text variant="eyebrow" className="font-medium">
              {labels.whatDoesThisMean}
            </Text>
            <Text
              variant="display"
              as="p"
              className="mt-2 font-extrabold tracking-normal sm:text-4xl"
            >
              noodles
            </Text>
          </div>

          <div className="relative mt-4 grid grid-cols-2 gap-2.5">
            {OPTIONS.map((option, index) => (
              <Option
                key={option}
                progress={progress}
                index={index}
                picked={picked}
                right={index === RIGHT}
              >
                {option}
              </Option>
            ))}

            {/* The burst and the XP, from the right answer. */}
            <div
              aria-hidden
              className="pointer-events-none absolute top-6 left-[75%]"
            >
              {CONFETTI.map((dot, index) => (
                <Confetti
                  key={index}
                  burst={burst}
                  opacity={burstOpacity}
                  {...dot}
                />
              ))}
              <motion.span
                style={{
                  ...hueVars(HUES.goldenOchre),
                  y: xpY,
                  opacity: xpOpacity,
                }}
                className="sticker absolute -translate-x-1/2 whitespace-nowrap rounded-full px-3 py-1 font-nunito text-sm font-black"
              >
                <Sparkles aria-hidden className="mr-1 inline h-3.5 w-3.5" />
                +1 XP
              </motion.span>
            </div>
          </div>
        </motion.div>

        {/* Fill in the blank — swapped in mid-spin, so the card comes
            round the right way with the new question on it. */}
        <motion.div
          style={{ opacity: clozeOpacity }}
          className="absolute inset-0"
        >
          <span className="rounded-full bg-(--sticker-band) px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-(--sticker-ink) dark:text-(--sticker)">
            {labels.quiz}
          </span>

          {/* As ClozeCard (components/vocab/session-ui.tsx) draws it. */}
          <div className="mt-4 rounded-3xl border border-card-border bg-washi-soft p-5 text-center shadow-sm">
            <Text variant="eyebrow" className="font-medium">
              {labels.fillBlank}
            </Text>
            <Text variant="body" tone="muted" lang="ja" className="mt-2">
              今日はお昼に
              <mark className="rounded-md bg-(--sticker-band) px-1 font-semibold text-(--sticker-ink) dark:text-(--sticker)">
                麺
              </mark>
              を食べました。
            </Text>
            <Text
              variant="lead"
              tone="default"
              className="mt-2 text-xl font-semibold leading-relaxed"
            >
              I had
              <span className="relative mx-1.5 inline-block min-w-[2.5em] rounded-lg bg-(--sticker-band) px-2 align-baseline text-(--sticker-ink) ring-2 ring-(--sticker-line-strong) dark:text-(--sticker)">
                <motion.span
                  aria-hidden
                  style={{ opacity: correct }}
                  className="absolute inset-0 rounded-lg bg-matcha-soft ring-2 ring-matcha"
                />
                <motion.span
                  style={{ opacity: correct, scale: answerScale }}
                  className="relative inline-block text-matcha-dark"
                >
                  {ANSWER}
                </motion.span>
              </span>
              for lunch today.
            </Text>
          </div>

          {/* The answer box, focused — the test session's input. */}
          <div className="relative mt-4 flex h-14 items-center rounded-2xl border-2 border-(--sticker-line-strong) bg-washi px-6 text-xl text-sumi ring-4 ring-(--sticker-wash)">
            <motion.span
              aria-hidden
              style={{ opacity: placeholderOpacity }}
              className="absolute left-6 text-sumi-soft/70"
            >
              {labels.typeYourAnswer}
            </motion.span>
            <motion.span className="relative">{typedText}</motion.span>
            <span className="relative ml-0.5 h-6 w-0.5 animate-pulse bg-(--sticker)" />
          </div>

          {/* Check, pressed — then the result banner in its place. */}
          <div className="relative mt-4 h-16">
            <motion.span
              style={{ scale: checkScale, opacity: checkOpacity }}
              className={cn(
                buttonVariants({ size: "lg", fullWidth: true }),
                "absolute inset-x-0 top-1 h-14 text-lg shadow-sm",
              )}
            >
              {labels.check}
            </motion.span>
            <motion.div
              style={{ opacity: bannerOpacity, scale: bannerScale }}
              className="absolute inset-0 flex items-center gap-3 rounded-3xl bg-matcha-soft px-4 text-matcha-dark ring-2 ring-matcha/30"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-matcha text-washi shadow-sm">
                <Check aria-hidden className="h-6 w-6" strokeWidth={3} />
              </span>
              <Text variant="lead" tone="inherit" className="font-bold">
                {labels.greatJob}
              </Text>
            </motion.div>
          </div>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}

// One answer button: flies in on its own beat, and — once picked — the
// right one goes green with a tick while the rest fade back.
function Option({
  progress,
  index,
  picked,
  right,
  children,
}: {
  progress: MotionValue<number>;
  index: number;
  picked: MotionValue<number>;
  right: boolean;
  children: string;
}) {
  const start = 0.16 + index * 0.05;
  const x = useStep(
    progress,
    start,
    start + 0.08,
    index % 2 === 0 ? -160 : 160,
    0,
  );
  const opacity = useStep(progress, start, start + 0.06);
  const fade = useTransform(picked, [0, 1], [1, right ? 1 : 0.4]);
  const press = useTransform(progress, [0.38, 0.4, 0.43], [1, 0.9, 1.05], {
    clamp: true,
  });

  return (
    <motion.div style={{ x, opacity }} className="relative">
      <motion.div
        style={{ opacity: fade, scale: right ? press : 1 }}
        className="relative flex h-14 items-center justify-center overflow-hidden rounded-2xl border-2 border-card-border bg-raised text-xl font-semibold text-sumi"
        lang="ja"
      >
        {right && (
          <motion.span
            aria-hidden
            style={{ opacity: picked }}
            className="absolute inset-0 rounded-2xl bg-matcha-soft ring-2 ring-inset ring-matcha"
          />
        )}
        <span
          className={cn(
            "relative flex items-center gap-1.5",
            right && "text-sumi",
          )}
        >
          {right && (
            <motion.span style={{ scale: picked }} className="text-matcha">
              <Check aria-hidden className="h-5 w-5" strokeWidth={3} />
            </motion.span>
          )}
          {children}
        </span>
      </motion.div>
    </motion.div>
  );
}

function Confetti({
  burst,
  opacity,
  x,
  y,
  colour,
}: {
  burst: MotionValue<number>;
  opacity: MotionValue<number>;
  x: number;
  y: number;
  colour: string;
}) {
  const dx = useTransform(burst, [0, 1], [0, x]);
  const dy = useTransform(burst, [0, 1], [0, y]);
  return (
    <motion.span
      style={{ x: dx, y: dy, opacity, backgroundColor: colour }}
      className="absolute h-2.5 w-2.5 rounded-full"
    />
  );
}
