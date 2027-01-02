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

// The same variables as hueVars(), written out as Tailwind classes — for
// a component that can only take a class name (lessonAccent's `card`, used
// on elements other components own). Literal strings, so Tailwind finds
// them; worked out with hueVars' own sums.
export const HUE_VAR_CLASSES = {
  raspberry:
    "[--sticker:#c45579] [--sticker-ink:#763349] [--sticker-wash:#c4557914] [--sticker-band:#c4557938] [--sticker-line:#c4557959] [--sticker-line-strong:#c4557999]",
  tangerine:
    "[--sticker:#d77b3c] [--sticker-ink:#814a24] [--sticker-wash:#d77b3c14] [--sticker-band:#d77b3c38] [--sticker-line:#d77b3c59] [--sticker-line-strong:#d77b3c99]",
  oceanBlue:
    "[--sticker:#438db4] [--sticker-ink:#28556c] [--sticker-wash:#438db414] [--sticker-band:#438db438] [--sticker-line:#438db459] [--sticker-line-strong:#438db499]",
  lavender:
    "[--sticker:#8965b8] [--sticker-ink:#523d6e] [--sticker-wash:#8965b814] [--sticker-band:#8965b838] [--sticker-line:#8965b859] [--sticker-line-strong:#8965b899]",
  goldenOchre:
    "[--sticker:#ca9c35] [--sticker-ink:#795e20] [--sticker-wash:#ca9c3514] [--sticker-band:#ca9c3538] [--sticker-line:#ca9c3559] [--sticker-line-strong:#ca9c3599]",
  jadeGreen:
    "[--sticker:#45936d] [--sticker-ink:#295841] [--sticker-wash:#45936d14] [--sticker-band:#45936d38] [--sticker-line:#45936d59] [--sticker-line-strong:#45936d99]",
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
