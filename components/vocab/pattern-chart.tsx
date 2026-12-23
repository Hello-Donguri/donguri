import { plainTerm } from "@/lib/grammar-marks";
import { parsePattern, type PatternPartKind } from "@/lib/grammar-pattern";
import { cn } from "@/lib/utils";

const KIND_CLASS: Record<PatternPartKind, string> = {
  key: "border-matcha/80 bg-matcha-soft text-sumi dark:border-matcha/40 dark:bg-matcha-soft/60",
  slot: "border-dashed border-sumi/25 bg-washi/60 text-sumi-soft dark:bg-transparent",
  plain: "border-transparent text-sumi",
};

const SIZES = {
  lg: {
    row: "gap-x-2 gap-y-3 sm:gap-x-3",
    stack: "gap-1.5",
    part: "rounded-2xl border-2 px-4 py-1.5 text-2xl font-bold sm:px-5 sm:text-3xl",
    plus: "text-3xl font-bold",
  },
  sm: {
    row: "gap-x-1 gap-y-1",
    stack: "gap-0.5",
    part: "rounded-md border-[1.5px] px-1.5 py-px text-xs font-bold",
    plus: "text-xs font-black",
  },
} as const;

// A grammar pattern drawn as a chart (see parsePattern in
// lib/grammar-pattern.ts): each slot's alternatives stacked, "+" between —
// "&&&" parts in solid green boxes, "$$" parts in dashed grey ones, the
// rest as plain text. `lg` on the lesson; `sm` in admin's word lists. The
// term as written (without its marks) is kept for screen readers. Nothing
// for a term that isn't a " + " pattern.
export function PatternChart({
  term,
  size = "lg",
  className,
}: {
  term: string;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const pattern = parsePattern(term);
  if (!pattern) return null;
  const s = SIZES[size];

  return (
    <>
      <span className="sr-only">{plainTerm(term)}</span>
      <div
        aria-hidden
        className={cn(
          "flex flex-wrap items-center",
          size === "lg" && "justify-center",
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
                  <span className={cn("grow text-center", s.part, KIND_CLASS[alternative.kind])}>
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
