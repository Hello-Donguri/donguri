import type { CSSProperties } from "react";

// Donguri's six sticker hues — the landing page's chips, routine steps and
// deck levels, and the dashboard's cards, stats and section labels.
export const HUES = {
  raspberry: "#c45579",
  tangerine: "#d77b3c",
  oceanBlue: "#438db4",
  lavender: "#8965b8",
  goldenOchre: "#ca9c35",
  jadeGreen: "#45936d",
} as const;

// The CSS variables a hue's comic-style box and tinted surfaces read (see
// the `sticker` utility in app/globals.css). Every shade is worked out
// here as a plain colour — a darker ink, and see-through tints that lay
// the hue over whatever is behind, so they darken with the page in dark
// mode — rather than with CSS color-mix(), which older phones don't
// support and which Tailwind falls back from to the full-strength hue.
export function hueVars(hex: string): CSSProperties {
  const n = parseInt(hex.slice(1), 16);
  const ink = [16, 8, 0]
    .map((shift) =>
      Math.round(((n >> shift) & 255) * 0.6)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");
  return {
    "--sticker": hex,
    "--sticker-ink": `#${ink}`,
    "--sticker-wash": `${hex}14`, // 8%
    "--sticker-band": `${hex}38`, // 22%
    "--sticker-line": `${hex}59`, // 35%
    "--sticker-line-strong": `${hex}99`, // 60%
  } as CSSProperties;
}
