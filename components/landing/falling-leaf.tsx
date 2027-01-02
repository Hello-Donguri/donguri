"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";
import { fallingImagesFor, type FallingImage } from "@/lib/seasonal-falling";
import { cn } from "@/lib/utils";

// The side-to-side path every leaf follows, in px (scaled by its swing).
const SWING_PATH = [0, 70, -10, 80, 0, 60, 10];

// Where across its area a leaf starts, as a fraction of the room it has.
const randomLeft = () => Math.random();

// The leaf's `left`, worked out so the whole fall — the leaf itself and
// every swing either way, plus a little for its tilt — stays inside the
// area at any width, rather than a plain percentage that lets a leaf near
// the right edge swing out of view on a phone.
const leftFor = (fraction: number, swing: number, maxWidthPx: number) => {
  const offsets = SWING_PATH.map((offset) => offset * swing);
  const leftmost = Math.min(...offsets);
  const rightmost = Math.max(...offsets);
  const tilt = 8;
  const room = rightmost - leftmost + maxWidthPx + tilt * 2;
  return `calc((100% - ${room}px) * ${fraction.toFixed(3)} + ${tilt - leftmost}px)`;
};

// One of today's pictures — leaves, or a season's (see
// lib/seasonal-falling.ts) — picked at random for each fall. Only ever
// called in the browser, so it's the visitor's own date.
const randomImage = (): FallingImage => {
  const images = fallingImagesFor();
  return images[Math.floor(Math.random() * images.length)];
};

// Each leaf's own character, so they never fall in step: when it first
// appears, how long a fall takes, the pause before its next one, its size,
// and how wide it swings (a negative swing sets off the other way).
const LEAVES = [
  { delayMs: 600, fallSeconds: 12, pauseMs: 3000, className: "w-10 sm:w-12", maxWidthPx: 48, swing: 1 },
  { delayMs: 4500, fallSeconds: 14, pauseMs: 2000, className: "w-8 sm:w-9", maxWidthPx: 36, swing: -0.8 },
  { delayMs: 8500, fallSeconds: 10, pauseMs: 4000, className: "w-9 sm:w-11", maxWidthPx: 44, swing: 1.2 },
];

type LeafProps = (typeof LEAVES)[number];

// One leaf, falling again and again: each fall starts somewhere new along
// the top, zigzags side to side, tipping into each swing, and has faded
// away completely well before the bottom. The start position is picked in
// the browser after load, so the server and client renders agree.
function Leaf({ delayMs, fallSeconds, pauseMs, className, maxWidthPx, swing }: LeafProps) {
  // Each fall is its own run: a fresh key restarts the animation, at a new
  // random `left` and picture.
  const [fall, setFall] = useState<{ id: number; left: number; image: FallingImage } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    timer.current = setTimeout(() => setFall({ id: 0, left: randomLeft(), image: randomImage() }), delayMs);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [delayMs]);

  if (!fall) return null;

  const nextFall = () => {
    timer.current = setTimeout(
      () => setFall((current) => ({ id: (current?.id ?? 0) + 1, left: randomLeft(), image: randomImage() })),
      pauseMs,
    );
  };

  const once = { duration: fallSeconds };

  return (
    <motion.div
      key={fall.id}
      className={`absolute ${className}`}
      style={{ left: leftFor(fall.left, swing, maxWidthPx) }}
      initial={{ top: "-12%", x: 0, rotate: -20, opacity: 0 }}
      animate={{
        top: ["-12%", "85%"],
        x: SWING_PATH.map((offset) => offset * swing),
        rotate: [-20, 25, -20, 25, -15, 20, -10].map((angle) => angle * Math.sign(swing)),
        // Gone by 80% of the way down, so it never reaches the bottom.
        opacity: [0, 1, 1, 1, 0.5, 0, 0],
      }}
      transition={{
        top: { ...once, ease: "linear" },
        x: { ...once, ease: "easeInOut" },
        rotate: { ...once, ease: "easeInOut" },
        opacity: { ...once, ease: "linear", times: [0, 0.06, 0.3, 0.55, 0.7, 0.8, 1] },
      }}
      onAnimationComplete={nextFall}
    >
      <Image
        src={fall.image.src}
        alt=""
        width={fall.image.width}
        height={fall.image.height}
        className="h-auto w-full"
      />
    </motion.div>
  );
}

// A few leaves drifting down through the hero at once, as if from a tree
// above the page (see Leaf). Fills its (positioned) parent — and reaches up
// over the hero's top padding (pt-12 / sm:pt-14), so they come out from
// right under the header — sits behind the content, and never takes clicks.
// `className` replaces that top offset for other places (e.g. "top-0" on
// the auth pages, which have no padding to reach over). Nothing at all for
// visitors who've asked for reduced motion.
export function FallingLeaf({ className = "-top-12 sm:-top-14" }: { className?: string }) {
  const reduceMotion = usePrefersReducedMotion();
  if (reduceMotion) return null;

  return (
    <div
      aria-hidden
      className={cn("pointer-events-none absolute inset-x-0 bottom-0 overflow-hidden", className)}
    >
      {LEAVES.map((leaf, index) => (
        <Leaf key={index} {...leaf} />
      ))}
    </div>
  );
}
