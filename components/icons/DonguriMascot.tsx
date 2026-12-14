"use client";

import * as React from "react";
import { motion, type SVGMotionProps } from "framer-motion";
import type { AvatarLayer, Outfit } from "@/lib/levels";
import {
  MASCOT_CAP,
  MASCOT_EYE,
  MASCOT_FACE,
  MASCOT_FACE_ELLIPSE,
  MASCOT_HEIGHT,
  MASCOT_LEFT_EYE,
  MASCOT_NOSE,
  MASCOT_NOSE_CIRCLE,
  MASCOT_NOSE_STROKE,
  MASCOT_PATHS,
  MASCOT_RIGHT_EYE,
  MASCOT_SKIN,
  MASCOT_STROKE,
  MASCOT_WIDTH,
  outfitViewBox,
} from "@/lib/mascot-shapes";

type DonguriMascotProps = Omit<
  SVGMotionProps<SVGSVGElement>,
  "ref" | "children"
> & {
  // Clothing to draw over (or behind) the mascot, in drawing order (see
  // sortOutfit).
  outfit?: Outfit;
  // Holds still — no bounce, wave or blink — e.g. while placing clothing.
  still?: boolean;
};

export { MASCOT_HEIGHT, MASCOT_WIDTH, outfitViewBox } from "@/lib/mascot-shapes";

const LOOP_DURATION = 6;

// Below 0 in the stack, an item is drawn behind Donguri — a cape, wings.
function isBehind(layer: AvatarLayer): boolean {
  return (layer.stackOrder ?? 0) < 0;
}

// One item of clothing, drawn inside the bouncing group so it moves with
// Donguri: centred on its x/y, in a square as wide as its scale, the picture
// fitted inside — mirrored around its centre when flipped (either way, or
// both), which leaves the square (and so the frame) where it was. Each side
// of the stack keeps the outfit's order (see sortOutfit).
function renderLayer(layer: AvatarLayer) {
  const size = layer.scale * MASCOT_WIDTH;
  const cx = layer.x * MASCOT_WIDTH;
  const cy = layer.y * MASCOT_HEIGHT;
  const flipped = layer.flip || layer.flipVertical;
  return (
    <image
      key={layer.id}
      href={layer.image}
      x={cx - size / 2}
      y={cy - size / 2}
      width={size}
      height={size}
      preserveAspectRatio="xMidYMid meet"
      transform={
        flipped
          ? `translate(${layer.flip ? 2 * cx : 0} ${layer.flipVertical ? 2 * cy : 0}) scale(${layer.flip ? -1 : 1} ${layer.flipVertical ? -1 : 1})`
          : undefined
      }
    />
  );
}

const DonguriMascot = ({ outfit, still = false, ...props }: DonguriMascotProps) => {
  const titleId = React.useId();
  const descriptionId = React.useId();

  return (
    <motion.svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={outfitViewBox(outfit)}
      role="img"
      aria-labelledby={`${titleId} ${descriptionId}`}
      {...props}
    >
      <title id={titleId}>Donguri acorn character</title>

      <desc id={descriptionId}>
        A cute acorn character bouncing, waving and blinking.
      </desc>

      <motion.g
        animate={still ? undefined : {
          y: [0, -14, 0, -5, 0, 0],
          scaleX: [1, 0.992, 1.012, 0.998, 1, 1],
          scaleY: [1, 1.012, 0.986, 1.004, 1, 1],
        }}
        transition={{
          duration: LOOP_DURATION,
          ease: "easeInOut",
          repeat: Infinity,
          times: [0, 0.07, 0.14, 0.2, 0.26, 1],
        }}
        style={{
          transformBox: "fill-box",
          transformOrigin: "center bottom",
        }}
      >
        {/* Clothing stacked behind Donguri (stacking order below 0). */}
        {outfit?.filter(isBehind).map(renderLayer)}

        <g stroke={MASCOT_STROKE} strokeLinecap="round" strokeLinejoin="round">
          {/* Enthusiastic wave after the bounce */}
          <motion.path
            fill={MASCOT_SKIN}
            strokeWidth={14}
            d={MASCOT_PATHS.arm}
            animate={still ? undefined : {
              rotate: [0, 0, -18, 16, -20, 17, -18, 14, -10, 0, 0],
            }}
            transition={{
              duration: LOOP_DURATION,
              ease: "easeInOut",
              repeat: Infinity,
              times: [
                0, 0.33, 0.38, 0.43, 0.48, 0.53, 0.58, 0.63, 0.68, 0.73, 1,
              ],
            }}
            style={{
              transformBox: "fill-box",
              transformOrigin: "right center",
            }}
          />

          {/* Body and legs */}
          <path
            fill={MASCOT_SKIN}
            strokeWidth={15}
            d={MASCOT_PATHS.body}
          />

          {/* Acorn cap */}
          <path
            fill={MASCOT_CAP}
            strokeWidth={15}
            d={MASCOT_PATHS.cap}
          />

          <path
            fill={MASCOT_CAP}
            strokeWidth={14}
            d={MASCOT_PATHS.stem}
          />

          <path
            fill="none"
            strokeWidth={12}
            d={MASCOT_PATHS.capLines}
          />

          {/* Face */}
          <ellipse
            {...MASCOT_FACE_ELLIPSE}
            fill={MASCOT_FACE}
            strokeWidth={13}
          />

          {/* Left blinking eye */}
          <motion.circle
            {...MASCOT_LEFT_EYE}
            fill={MASCOT_EYE}
            stroke="none"
            animate={still ? undefined : {
              scaleY: [1, 1, 0.08, 1, 1, 0.08, 1, 1],
              scaleX: [1, 1, 1.18, 1, 1, 1.18, 1, 1],
            }}
            transition={{
              duration: LOOP_DURATION,
              repeat: Infinity,
              times: [0, 0.76, 0.79, 0.82, 0.87, 0.9, 0.93, 1],
            }}
            style={{
              transformBox: "fill-box",
              transformOrigin: "center",
            }}
          />

          {/* Right blinking eye */}
          <motion.circle
            {...MASCOT_RIGHT_EYE}
            fill={MASCOT_EYE}
            stroke="none"
            animate={still ? undefined : {
              scaleY: [1, 1, 0.08, 1, 1, 0.08, 1, 1],
              scaleX: [1, 1, 1.18, 1, 1, 1.18, 1, 1],
            }}
            transition={{
              duration: LOOP_DURATION,
              repeat: Infinity,
              times: [0, 0.76, 0.79, 0.82, 0.87, 0.9, 0.93, 1],
            }}
            style={{
              transformBox: "fill-box",
              transformOrigin: "center",
            }}
          />

          <circle
            {...MASCOT_NOSE_CIRCLE}
            fill={MASCOT_NOSE}
            stroke={MASCOT_NOSE_STROKE}
            strokeWidth={13}
          />

          <path
            fill="none"
            strokeWidth={13}
            d={MASCOT_PATHS.smile}
          />

          <path fill="none" strokeWidth={10} d={MASCOT_PATHS.whiskerOuter} />

          <path fill="none" strokeWidth={9} d={MASCOT_PATHS.whiskerInner} />
        </g>

        {/* Clothing stacked over Donguri (stacking order 0 or more). */}
        {outfit?.filter((layer) => !isBehind(layer)).map(renderLayer)}
      </motion.g>
    </motion.svg>
  );
};

export default DonguriMascot;
