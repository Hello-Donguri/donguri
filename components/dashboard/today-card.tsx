import type { ReactNode } from "react";
import { Lock } from "lucide-react";
import { hueVars } from "@/components/ui/hue";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

// How a Today card behaves: `live` lifts on hover like the home page's
// routine steps; `idle` (caught up, done for the day) sits still and a
// little faded; `locked` (guests, free accounts) is greyed out but still
// a link to sign up or membership.
export type TodayCardState = "live" | "idle" | "locked";

// The outer box of a course-page Today card — the same comic-style card as
// the home page's daily routine steps (components/landing/hero.tsx): a
// light wash of the card's hue, a thick hue border with a hard offset
// shadow, and the picture in a tinted band down its right side. Set on
// whichever element wraps the card (a Link, a button or a plain div), with
// hueVars(hue) as its style.
export function todayCardClass(state: TodayCardState, className?: string) {
  return cn(
    "group @container relative flex h-full w-full overflow-hidden rounded-3xl border-2 border-(--sticker-line) bg-(--sticker-wash) text-left shadow-[3px_4px_0_0_var(--sticker-line)]",
    state === "live" &&
      "cursor-pointer transition duration-200 ease-out hover:-translate-y-1 hover:border-(--sticker-line-strong) hover:shadow-[4px_6px_0_0_var(--sticker-line-strong)]",
    state === "idle" && "pointer-events-none select-none saturate-75",
    state === "locked" && "opacity-60 grayscale transition hover:opacity-75",
    className,
  );
}

export function todayCardStyle(hue: string) {
  return hueVars(hue);
}

// What goes inside a Today card. Its layout follows the card's own width
// (a container query on todayCardClass's box), not the screen's: under
// 23rem — a phone, or two cards side by side on a small desktop — the
// picture sits in the top corner and the text takes the width; wider, the
// picture has its band down the right side.
// `glyph` is the card's kanji (学, 復, 挑) in
// its tilted sticker box, with `badge` pinned to its corner (a count) — or
// a lock when `locked`. `tall` cards (Learn, Review) stack the title, text
// and call to action; `wide` ones (the daily challenge, across both
// columns) set them in a row.
export function TodayCardBody({
  glyph,
  label,
  title,
  subtitle,
  extra,
  cta,
  picture,
  badge,
  tag,
  locked = false,
  layout = "tall",
  titleLive = false,
}: {
  glyph: ReactNode;
  label: string;
  title: ReactNode;
  subtitle?: ReactNode;
  extra?: ReactNode;
  cta?: ReactNode;
  picture: ReactNode;
  badge?: ReactNode;
  // A small chip after the label, in the header row (Next lesson's
  // "Deeper topic") — there rather than under the text, so the card stays
  // as short as the others.
  tag?: ReactNode;
  locked?: boolean;
  layout?: "tall" | "wide";
  // Announce title changes (the review card's live count).
  titleLive?: boolean;
}) {
  const wide = layout === "wide";
  const labelClass =
    "font-nunito text-sm font-black tracking-[0.16em] text-(--sticker-ink) uppercase dark:text-(--sticker)";
  return (
    <>
      <div
        className={cn(
          "relative z-10 flex min-w-0 flex-1 flex-col p-5 @[23rem]:p-6",
          wide ? "gap-5 @[23rem]:flex-row @[23rem]:items-center @[23rem]:gap-4" : "@[23rem]:min-h-56",
        )}
      >
        {/* On a phone the picture sits in the card's top-right corner
            instead of a band down its side, leaving the text the width. */}
        <div className="absolute top-3 right-3 h-24 w-24 overflow-hidden rounded-2xl bg-(--sticker-band) @[23rem]:hidden">
          <div className="absolute inset-1.5 flex items-center justify-center">
            {picture}
          </div>
        </div>

        {/* Phones lay every card out the same way — the glyph and label,
            then the title — and wide cards set it in a row from sm up. */}
        <div className={cn("min-w-0", wide && "@[23rem]:flex @[23rem]:flex-1 @[23rem]:items-center @[23rem]:gap-4")}>
          <div className="flex items-center gap-3">
            <span className="sticker relative flex h-11 w-11 shrink-0 -rotate-6 items-center justify-center rounded-2xl font-nunito text-2xl leading-none font-black transition-transform group-hover:rotate-0">
              {glyph}
              {locked ? (
                <span className="absolute -top-1.5 -right-1.5 flex h-5 w-5 rotate-6 items-center justify-center rounded-full bg-sumi text-washi shadow-sm">
                  <Lock aria-hidden className="h-3 w-3" strokeWidth={2.5} />
                </span>
              ) : (
                badge
              )}
            </span>
            <span
              className={cn(
                labelClass,
                "@max-[23rem]:max-w-[calc(100%-9rem)]",
                wide && "@[23rem]:hidden",
                tag && "whitespace-nowrap",
              )}
            >
              {label}
            </span>
            {/* Not on a phone, where the picture sits in that corner. */}
            {tag && <span className="hidden @[23rem]:contents">{tag}</span>}
          </div>

          <div className={cn("mt-4", wide && "@[23rem]:mt-0")}>
            {wide && (
              <span className={cn(labelClass, "hidden text-xs @[23rem]:block")}>
                {label}
              </span>
            )}
            <Text
              variant="h1"
              as="h2"
              className={cn(
                "leading-tight text-sumi @max-[23rem]:pr-24",
                wide ? "@[23rem]:mt-0.5 @[23rem]:text-lg" : "@[23rem]:text-3xl",
              )}
              aria-live={titleLive ? "polite" : undefined}
            >
              {title}
            </Text>
            {subtitle && (
              <Text
                variant="small"
                className={cn(
                  "mt-2 font-medium leading-relaxed",
                  wide && "@[23rem]:mt-0.5 @[23rem]:leading-snug",
                )}
              >
                {subtitle}
              </Text>
            )}
            {extra}
          </div>
        </div>

        {/* Full width on a phone, like the home page's start button. */}
        {cta && (
          <div className={cn("shrink-0 @max-[23rem]:*:w-full", !wide && "mt-auto pt-5")}>
            {cta}
          </div>
        )}
      </div>

      {/* From sm up, the picture is centred in a tinted band down the
          card's right side — a tall column, as on the home page's routine
          cards. */}
      <div className="relative hidden w-36 shrink-0 overflow-hidden bg-(--sticker-band) @[23rem]:block">
        <div className="absolute inset-2 flex items-center justify-center transition-transform duration-300 group-hover:-rotate-3 group-hover:scale-105">
          {picture}
        </div>
      </div>
    </>
  );
}
