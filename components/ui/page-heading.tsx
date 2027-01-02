import type { CSSProperties, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Text } from "@/components/ui/text";
import { hueVars } from "@/components/ui/hue";

// The page-title/subtitle pair repeated at the top of nearly every
// dashboard, admin and auth page (usually right under <Breadcrumbs />).
// `className` lets a caller add e.g. a top margin for the handful of
// mid-page uses (a session's "done" screen) without duplicating the base
// styling.
export function PageTitle({
  children,
  className,
  style,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <Text variant="h1" className={className} style={style}>
      {children}
    </Text>
  );
}

export function PageSubtitle({
  children,
  className,
  style,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <Text variant="body" tone="muted" className={cn("mt-1", className)} style={style}>
      {children}
    </Text>
  );
}

// The panel each section of a dashboard page sits on (Today, Your words,
// the decks, the leaderboard, the week's progress, the profile card) — the
// same raised, round-cornered panel as the home page's daily routine.
export const PANEL_CLASS =
  "rounded-4xl border border-card-border bg-raised shadow-sm";

// A section's heading on a dashboard page — the small uppercase label that
// opens each card on the course page (Today, Your words, Your active decks,
// the leaderboard, the week's progress), so they all read as one set.
// `action` sits at the other end of the row (e.g. "Browse decks"). With an
// `icon` and `hue` (one of HUES), the label gets a small tilted sticker
// box in front of it, like the home page's chips.
export function SectionHeading({
  children,
  action,
  icon: Icon,
  hue,
  className,
}: {
  children: ReactNode;
  action?: ReactNode;
  icon?: LucideIcon;
  hue?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center justify-between gap-3", className)}>
      <span className="flex min-w-0 items-center gap-2.5">
        {Icon && hue && (
          <span
            className="sticker flex h-8 w-8 shrink-0 -rotate-6 items-center justify-center rounded-xl"
            style={hueVars(hue)}
          >
            <Icon aria-hidden className="h-4 w-4" strokeWidth={2.5} />
          </span>
        )}
        <Text
          variant="section"
          className={cn(Icon && hue && "font-nunito font-extrabold tracking-[0.12em]")}
        >
          {children}
        </Text>
      </span>
      {action}
    </div>
  );
}
