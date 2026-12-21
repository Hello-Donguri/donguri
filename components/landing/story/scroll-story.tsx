"use client";

import { useEffect, useRef, type ReactNode } from "react";
import {
  motion,
  useMotionValue,
  useMotionValueEvent,
  useScroll,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";
import { cn } from "@/lib/utils";
import { Text } from "@/components/ui/text";
import { hueVars } from "@/components/landing/hue";

export type StoryCopy = {
  step: number;
  eyebrow: string;
  heading: string;
  body: string;
};

// One step of the landing page's story, pinned while you scroll past it:
// the section is several screens tall, its content sticks to the viewport,
// and `progress` runs 0 → 1 as you scroll through — the mock-up (the
// `children` render prop) plays out in step with it. Scrolling stays
// native, so a swipe or a trackpad works as normal; it's the animation
// that follows the scroll, not the other way round.
//
// With reduced motion asked for, it's an ordinary section at its normal
// height and `progress` is fixed at 1, so every mock-up shows finished.
export function ScrollStory({
  id,
  copy,
  accent,
  tone = "washi",
  screens = 2.6,
  children,
}: {
  id: string;
  copy: StoryCopy;
  // The step's hue, from the landing page's palette (HUES in
  // components/landing/hue.ts) — the same one as its card in the daily
  // routine. It colours the step number's comic-style box (the `sticker`
  // utility), the eyebrow, and the disc behind the mock-up.
  accent: string;
  tone?: "washi" | "washi-soft";
  // How tall the section is, in screens — more is a slower story.
  screens?: number;
  children: (progress: MotionValue<number>) => ReactNode;
}) {
  const reduceMotion = usePrefersReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end end"],
  });
  // One value every mock-up animates from, for the life of the section:
  // it follows the scroll, or sits at 1 (finished) once reduced motion is
  // known to be on — which is only after hydration (see
  // usePrefersReducedMotion), so it can't be picked at first render.
  const progress = useMotionValue(0);
  useMotionValueEvent(scrollYProgress, "change", (value) => {
    if (!reduceMotion) progress.set(value);
  });
  useEffect(() => {
    progress.set(reduceMotion ? 1 : scrollYProgress.get());
  }, [reduceMotion, progress, scrollYProgress]);

  // The text arrives first, and the disc swells behind the mock-up as the
  // step gets going.
  const textOpacity = useTransform(progress, [0, 0.1], [0, 1]);
  const textY = useTransform(progress, [0, 0.12], [60, 0]);
  const discScale = useTransform(progress, [0, 0.35], [0.15, 1]);
  const numberY = useTransform(progress, [0, 1], ["20%", "-20%"]);

  return (
    <section
      id={id}
      ref={ref}
      className={cn(
        "relative scroll-mt-0",
        tone === "washi-soft" ? "bg-washi-soft" : "bg-washi",
      )}
      style={{
        ...hueVars(accent),
        height: reduceMotion ? undefined : `${screens * 100}svh`,
      }}
    >
      <div
        className={cn(
          "relative overflow-hidden",
          reduceMotion ? "py-20" : "sticky top-0 flex h-svh items-center",
          // On phones the "Start learning free" bar (see StickyStart) is
          // pinned over the top of the screen, so the scene is centred in
          // the space below it rather than under it.
          !reduceMotion && "max-sm:pt-[4.5rem]",
        )}
      >
        {/* The step's giant number, drifting up behind everything. */}
        <motion.span
          aria-hidden
          style={{ y: numberY }}
          className="pointer-events-none absolute -left-4 top-1/2 -translate-y-1/2 select-none font-nunito text-[18rem] font-black leading-none text-sumi/[0.04] sm:text-[26rem]"
        >
          {copy.step}
        </motion.span>

        <div className="relative mx-auto grid w-full max-w-6xl items-center gap-8 px-6 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] md:gap-14">
          <motion.div
            style={{ opacity: textOpacity, y: textY }}
            className="text-center md:text-left"
          >
            <Text
              variant="section"
              as="p"
              className="inline-flex items-center gap-2.5 font-nunito font-extrabold tracking-[0.16em] text-(--sticker-ink) dark:text-(--sticker)"
            >
              <span className="sticker flex h-9 w-9 -rotate-6 items-center justify-center rounded-xl text-lg">
                {copy.step}
              </span>
              {copy.eyebrow}
            </Text>
            <Text
              variant="display"
              className="mt-4 leading-[1.05] text-balance lg:text-6xl"
            >
              {copy.heading}
            </Text>
            {/* Dropped on short phone screens, so the pinned scene still fits. */}
            <Text
              variant="body"
              tone="muted"
              className="mx-auto mt-4 max-w-md text-base text-pretty max-md:[@media(max-height:760px)]:hidden sm:text-lg md:mx-0"
            >
              {copy.body}
            </Text>
          </motion.div>

          <div className="relative flex justify-center">
            {/* A solid disc in the step's colour, swelling behind the mock-up. */}
            <motion.span
              aria-hidden
              style={{ scale: discScale }}
              className="absolute top-1/2 left-1/2 -z-0 aspect-square w-[115%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-(--sticker-band)"
            />
            <div className="relative w-full max-w-sm origin-top max-md:[@media(max-height:760px)]:scale-90">
              {children(progress)}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// A motion value that's `from` before `start`, `to` after `end`, and
// eases between — the building block every mock-up uses.
export function useStep(
  progress: MotionValue<number>,
  start: number,
  end: number,
  from = 0,
  to = 1,
) {
  return useTransform(progress, [start, end], [from, to], { clamp: true });
}
