import { Fragment } from "react";
import { plainTerm } from "@/lib/grammar-marks";
import { parsePattern, type GrammarPattern, type PatternPartKind } from "@/lib/grammar-pattern";
import { cn } from "@/lib/utils";

const KIND_CLASS: Record<PatternPartKind, string> = {
  key: "border-matcha/80 bg-matcha-soft text-sumi dark:border-matcha/40 dark:bg-matcha-soft/60",
  slot: "border-dashed border-sumi/25 bg-washi/60 text-sumi-soft dark:bg-transparent",
  plain: "border-transparent text-sumi",
};

type SizeClasses = { row: string; stack: string; part: string; plus: string };

// The lesson's chart, in three steps: full size for a short pattern, then
// smaller as it gets longer, so most fit on one line rather than wrapping.
const LESSON_SIZES: SizeClasses[] = [
  {
    row: "gap-x-2 gap-y-3 sm:gap-x-3",
    stack: "gap-1.5",
    part: "rounded-xl border-2 px-3 py-1 text-xl font-bold sm:rounded-2xl sm:px-5 sm:py-1.5 sm:text-3xl",
    plus: "text-2xl font-bold sm:text-3xl",
  },
  {
    row: "gap-x-1.5 gap-y-2.5 sm:gap-x-2.5",
    stack: "gap-1",
    part: "rounded-xl border-2 px-3 py-1 text-xl font-bold sm:px-4 sm:text-2xl",
    plus: "text-2xl font-bold",
  },
  {
    row: "gap-x-1.5 gap-y-2 sm:gap-x-2",
    stack: "gap-1",
    part: "rounded-xl border-2 px-2.5 py-1 text-lg font-bold sm:px-3 sm:text-xl",
    plus: "text-xl font-bold",
  },
];

const SMALL: SizeClasses = {
  row: "gap-x-1 gap-y-1",
  stack: "gap-0.5",
  part: "rounded-md border-[1.5px] px-1.5 py-px text-xs font-bold",
  plus: "text-xs font-black",
};

// Roughly how wide a pattern is, in Latin-letter widths: each slot's widest
// alternative (Japanese and Chinese characters count double), plus room for
// its box and the "+" before it.
function patternWidth(pattern: GrammarPattern): number {
  const textWidth = (text: string) =>
    [...text].reduce((sum, char) => sum + (/[　-鿿＀-￯]/.test(char) ? 2 : 1), 0);
  return pattern.slots.reduce(
    (sum, slot) => sum + Math.max(...slot.alternatives.map((alternative) => textWidth(alternative.text))) + 3,
    0,
  );
}

function lessonSize(pattern: GrammarPattern): SizeClasses {
  const width = patternWidth(pattern);
  return LESSON_SIZES[width <= 30 ? 0 : width <= 50 ? 1 : 2];
}

// Longer than a phone's line can take at the lesson's size — drawn as a
// list there instead (see PatternChart).
const PHONE_LIST_WIDTH = 24;

// A grammar pattern drawn as a chart (see parsePattern in
// lib/grammar-pattern.ts): each slot's alternatives stacked, "+" between —
// "&&&" parts in solid green boxes, "$$" parts in dashed grey ones, the
// rest as plain text. `lg` on the lesson (smaller for a long pattern — see
// lessonSize); `sm` in admin's word lists. The term as written (without
// its marks) is kept for screen readers. Nothing for a term that isn't a
// " + " pattern.
export function PatternChart({
  term,
  size = "lg",
  className,
}: {
  term: string;
  size?: "lg" | "sm";
  className?: string;
}) {
  const pattern = parsePattern(term);
  if (!pattern) return null;
  const s = size === "lg" ? lessonSize(pattern) : SMALL;
  // On a phone, a long pattern reads top to bottom instead — one part a
  // line, centred, with a "+" on the line between each, and a part's
  // alternatives side by side ("a / an") — rather than wrapping somewhere
  // awkward. The usual chart from sm up.
  const phoneList = size === "lg" && patternWidth(pattern) > PHONE_LIST_WIDTH;

  return (
    <>
      <span className="sr-only">{plainTerm(term)}</span>
      {phoneList && (
        <div
          aria-hidden
          className={cn("flex flex-col items-center gap-0.5 sm:hidden", className)}
        >
          {pattern.slots.map((slot, index) => (
            <Fragment key={index}>
              {/* Each part centred on its own line, a "+" on the line
                  between. */}
              {index > 0 && (
                <span className="text-xl leading-none font-bold text-sumi-soft">+</span>
              )}
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                {slot.alternatives.map((alternative, i) => (
                  <Fragment key={`${alternative.text}-${i}`}>
                    {i > 0 && <span className="text-lg font-bold text-sumi-soft">/</span>}
                    <span
                      className={cn(
                        "rounded-xl border-2 px-3 py-0.5 text-xl font-bold whitespace-nowrap",
                        KIND_CLASS[alternative.kind],
                      )}
                    >
                      {alternative.text}
                    </span>
                  </Fragment>
                ))}
                {index === pattern.slots.length - 1 && pattern.ending && (
                  <span className="text-xl font-bold text-sumi">{pattern.ending}</span>
                )}
              </div>
            </Fragment>
          ))}
        </div>
      )}
      <div
        aria-hidden
        className={cn(
          "flex flex-wrap items-center",
          size === "lg" && "justify-center",
          phoneList && "max-sm:hidden",
          s.row,
          className,
        )}
      >
        {pattern.slots.map((slot, index) => (
          <div key={index} className={cn("flex items-center", s.row)}>
            {index > 0 && <span className={cn("text-sumi-soft", s.plus)}>+</span>}
            {/* Stacked on the lesson; side by side, split by "/", when
                small, so a list's rows stay short. */}
            <div
              className={cn(
                "flex",
                size === "lg" ? "flex-col items-stretch" : "flex-wrap items-center",
                s.stack,
              )}
            >
              {slot.alternatives.map((alternative, i) => (
                <span key={`${alternative.text}-${i}`} className={cn("flex items-center", s.stack)}>
                  {size === "sm" && i > 0 && <span className="text-xs font-bold text-sumi-soft">/</span>}
                  <span className={cn("grow text-center whitespace-nowrap", s.part, KIND_CLASS[alternative.kind])}>
                    {alternative.text}
                  </span>
                </span>
              ))}
            </div>
            {index === pattern.slots.length - 1 && pattern.ending && (
              <span className={cn("text-sumi", s.plus)}>{pattern.ending}</span>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
