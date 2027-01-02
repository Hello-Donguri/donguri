import Link from "next/link";
import { BookOpen, Flame, Sparkles, TrendingUp } from "lucide-react";
import { DonguriAvatar } from "@/components/icons/DonguriAvatar";
import { levelRingClass } from "@/components/donguri/level-ring";
import type { Outfit } from "@/lib/levels";
import { cn } from "@/lib/utils";
import { HUES, hueVars } from "@/components/ui/hue";
import { PANEL_CLASS } from "@/components/ui/page-heading";

type Stat = { key: string; label: string; value: string };

// The level pill's colour: Donguri's acorn brown (--acorn in globals.css).
const ACORN = "#7d5733";

// Each stat's hue and icon, the same as the week's stat
// tiles below (see ActivityOverviewCard): words green, streak tangerine,
// XP lavender, this week raspberry.
const STAT_ICONS: Record<string, { icon: typeof BookOpen; hue: string }> = {
  words: { icon: BookOpen, hue: HUES.jadeGreen },
  streak: { icon: Flame, hue: HUES.tangerine },
  xp: { icon: Sparkles, hue: HUES.lavender },
  weekly: { icon: TrendingUp, hue: HUES.raspberry },
};

// One stat as a small tile on a wash of its hue, its icon in a tilted
// sticker box — a compact version of the week's stat tiles.
function StatTile({ stat }: { stat: Stat }) {
  const entry = STAT_ICONS[stat.key];
  const Icon = entry?.icon;
  return (
    <div
      style={entry ? hueVars(entry.hue) : undefined}
      className="flex min-w-0 items-center gap-2.5 rounded-2xl border-2 border-(--sticker-line) bg-(--sticker-wash) px-2.5 py-2"
    >
      {Icon && (
        <span className="sticker flex h-8 w-8 shrink-0 -rotate-6 items-center justify-center rounded-lg">
          <Icon aria-hidden className="h-4 w-4" strokeWidth={2.5} />
        </span>
      )}
      <div className="flex min-w-0 flex-col-reverse">
        <dt className="text-[11px] leading-tight font-semibold text-sumi-soft">
          {stat.label}
        </dt>
        <dd className="font-nunito text-lg leading-tight font-black tabular-nums text-sumi">
          {stat.value}
        </dd>
      </div>
    </div>
  );
}

// Beside the course page's greeting: the learner's Donguri, in their
// outfit and level ring with its level underneath, and four of the stats
// their profile shows, then their latest badges (`badges`) — kept compact
// so the action cards start near the top of the page. Donguri itself opens
// the full profile.
export function ProfileSnapshot({
  outfit,
  level,
  levelLabel,
  stats,
  profileHref,
  profileLabel,
  badges,
  follows,
  today,
}: {
  outfit: Outfit;
  level: number;
  levelLabel: string;
  // Words, streak, XP, XP this week — keyed for their icons.
  stats: Stat[];
  profileHref: string;
  profileLabel: string;
  badges?: React.ReactNode;
  // Followers / following, under the stats (see FollowCounts).
  follows?: React.ReactNode;
  // Today's activity pills — hung over the card's bottom-right border once
  // there's room, inside the card below that.
  today?: React.ReactNode;
}) {
  return (
    // Badges below the stats when narrow, to their right once there's room
    // — sized by Greeting's `hero` container.
    <div
      className={cn(
        PANEL_CLASS,
        "relative flex w-full flex-col gap-4 p-4 sm:p-5 @xl/hero:flex-row @xl/hero:items-center @4xl/hero:w-auto",
        // Room under the card for the hanging pills, and inside it for the
        // badges to clear them.
        today && "@xl/hero:mb-3 @xl/hero:pb-6",
      )}
    >
      {/* Donguri beside the stats. The follow pills go under both, across
          the card, while it's narrow (so they fit side by side), and
          under the stats once there's room. */}
      <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3 @xl/hero:flex-1 @4xl/hero:flex-none">
        <Link
          href={profileHref}
          prefetch
          aria-label={profileLabel}
          title={profileLabel}
          className="group relative shrink-0 self-center rounded-full @xl/hero:row-span-2"
        >
          <div
            className={cn(
              "flex h-20 w-20 items-center justify-center rounded-full bg-raised transition group-hover:scale-105",
              levelRingClass(level),
            )}
          >
            {/* The bob on a wrapper, so it never fights the plain mascot's
                own animation. */}
            <div className="profile-bob">
              <DonguriAvatar outfit={outfit} className="h-16 w-16" />
            </div>
          </div>
          <span
            className="sticker absolute -bottom-2 left-1/2 -translate-x-1/2 -rotate-3 rounded-full px-2 py-0.5 font-nunito text-xs font-black whitespace-nowrap"
            style={hueVars(ACORN)}
          >
            {levelLabel}
          </span>
        </Link>

        <dl className="grid min-w-0 grid-cols-2 gap-2">
          {stats.map((stat) => (
            <StatTile key={stat.key} stat={stat} />
          ))}
        </dl>
        {follows && (
          <div className="col-span-2 min-w-0 @xl/hero:col-span-1 @xl/hero:col-start-2">
            {follows}
          </div>
        )}
      </div>

      {badges && (
        <div className="border-t border-card-border pt-3 empty:hidden @xl/hero:self-stretch @xl/hero:border-t-0 @xl/hero:border-l @xl/hero:pt-0 @xl/hero:pl-4">
          {badges}
        </div>
      )}

      {today && (
        <div className="empty:hidden @xl/hero:absolute @xl/hero:right-5 @xl/hero:bottom-0 @xl/hero:translate-y-1/2">
          {today}
        </div>
      )}
    </div>
  );
}
