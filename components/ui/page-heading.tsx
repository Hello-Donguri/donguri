import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Text } from "@/components/ui/text";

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

// A section's heading on a dashboard page — the small uppercase label that
// opens each card on the course page (Today, Your words, Your active decks,
// the leaderboard, the week's progress), so they all read as one set.
// `action` sits at the other end of the row (e.g. "Browse decks").
export function SectionHeading({
  children,
  action,
  className,
}: {
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center justify-between gap-3", className)}>
      <Text variant="section">{children}</Text>
      {action}
    </div>
  );
}
