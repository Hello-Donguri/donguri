"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, UserPlus } from "lucide-react";
import { FollowBurst } from "@/components/social/follow-burst";
import { DonguriAvatar } from "@/components/icons/DonguriAvatar";
import { useTranslations } from "@/components/i18n/locale-provider";
import type { LeaderboardEntry } from "@/lib/definitions";
import { Text } from "@/components/ui/text";
import { HUES, hueVars } from "@/components/ui/hue";
import { cn } from "@/lib/utils";

// The top three's sticker colours — gold, then blue and orange for
// second and third, from the home page's palette (components/ui/hue.ts).
const PODIUM_HUES = [HUES.goldenOchre, HUES.oceanBlue, HUES.tangerine];

// The top three as tilted sticker tiles (a crown on first), the rest as
// plain numbers.
function Rank({ rank }: { rank: number }) {
  const hue = PODIUM_HUES[rank - 1];
  if (!hue) {
    return (
      <span className="font-nunito text-sm font-black tabular-nums text-sumi-soft">
        {rank}
      </span>
    );
  }
  return (
    <span
      style={hueVars(hue)}
      className={cn(
        "sticker flex h-6 w-6 items-center justify-center rounded-lg font-nunito text-xs font-black tabular-nums",
        rank % 2 ? "-rotate-6" : "rotate-6",
      )}
      aria-label={rank === 1 ? "1st place" : undefined}
    >
      {rank === 1 ? (
        <svg
          viewBox="0 0 32 28"
          fill="none"
          className="h-3.5 w-3.5"
          aria-hidden
        >
          <path
            d="m2 7 7.5 7L16 2l6.5 12L30 7l-3 18H5L2 7Z"
            fill="currentColor"
          />
        </svg>
      ) : (
        rank
      )}
    </span>
  );
}

// The top 10's quick follow: a small round + for someone you don't follow
// yet, which bursts (FollowBurst) and becomes a tick once you do.
function MiniFollowButton({
  name,
  followed,
  onFollow,
}: {
  name: string;
  followed: boolean;
  onFollow: () => void;
}) {
  const t = useTranslations();
  const [burst, setBurst] = useState<number | null>(null);

  if (followed) {
    return (
      <span
        title={t("follow.following", "Following")}
        style={hueVars(HUES.jadeGreen)}
        className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-(--sticker-wash) text-(--sticker-ink) dark:text-(--sticker)"
      >
        <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={2.5} />
        <span className="sr-only">{t("follow.following", "Following")}</span>
        <FollowBurst burst={burst} />
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        setBurst(Date.now());
        onFollow();
      }}
      aria-label={t("leaderboard.follow_aria", "Follow {{name}}", { name })}
      title={t("leaderboard.follow_aria", "Follow {{name}}", { name })}
      style={hueVars(HUES.oceanBlue)}
      className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-(--sticker-line-strong) bg-raised text-(--sticker-ink) transition hover:-translate-y-0.5 hover:bg-(--sticker) hover:text-white active:scale-90 dark:text-(--sticker)"
    >
      <UserPlus aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />
    </button>
  );
}

export function LeaderboardRow({
  rank,
  entry,
  followed,
  onFollow,
}: {
  rank: number;
  entry: LeaderboardEntry;
  // The top 10's quick follow — whether you follow them, and how to.
  followed?: boolean;
  onFollow?: () => void;
}) {
  const t = useTranslations();

  return (
    <li
      style={entry.isSelf ? hueVars(HUES.jadeGreen) : undefined}
      className={cn(
        "flex min-w-0 items-center gap-2.5 px-2.5 py-1.5 sm:gap-3 sm:px-3",
        // You: a jade sticker card among the rows.
        entry.isSelf
          ? "my-1 rounded-xl border-2 border-(--sticker-line-strong) bg-(--sticker-wash) shadow-[2px_3px_0_0_var(--sticker-line-strong)]"
          : "border-b border-sumi/10 last:border-b-0",
      )}
    >
      <span className="flex w-6 shrink-0 justify-center">
        <Rank rank={rank} />
      </span>

      <DonguriAvatar outfit={entry.outfit} className="h-8 w-8 shrink-0" />

      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-baseline gap-1 text-sm font-semibold text-sumi">
          {entry.profileHref ? (
            <Link
              href={entry.profileHref}
              className="truncate hover:underline focus-visible:underline"
            >
              {entry.name}
            </Link>
          ) : (
            <span className="truncate">{entry.name}</span>
          )}
          {entry.isSelf && (
            <span className="shrink-0 text-xs font-bold text-(--sticker-ink) dark:text-(--sticker)">
              {t("leaderboard.you_suffix", "(you)")}
            </span>
          )}
        </div>
        <span
          style={hueVars(HUES.lavender)}
          className="mt-0.5 inline-block rounded-full bg-(--sticker-wash) px-1.5 py-px text-[10px] font-semibold leading-4 text-(--sticker-ink) dark:text-(--sticker)"
        >
          {t("leaderboard.total_xp_pill", "Total {{xp}} XP", { xp: entry.xp })}
        </span>
      </div>

      <div style={hueVars(HUES.lavender)} className="shrink-0 text-right">
        <Text
          variant="small"
          tone="inherit"
          className="font-nunito font-black leading-4 tabular-nums text-(--sticker-ink) dark:text-(--sticker)"
        >
          {t("leaderboard.xp_value", "{{xp}} XP", { xp: entry.weeklyXp })}
        </Text>
        <Text variant="micro" className="text-[10px] leading-4">
          {t("leaderboard.this_week", "this week")}
        </Text>
      </div>

      {onFollow && !entry.isSelf && (
        <MiniFollowButton
          name={entry.name}
          followed={Boolean(followed)}
          onFollow={onFollow}
        />
      )}
    </li>
  );
}

function LeaderboardPodium({ entries }: { entries: LeaderboardEntry[] }) {
  const t = useTranslations();
  const placements = [
    {
      entry: entries[1],
      hue: PODIUM_HUES[1],
      left: "34%",
      bottom: "40%",
      width: "14%",
    },
    {
      entry: entries[0],
      hue: PODIUM_HUES[0],
      left: "50%",
      bottom: "48%",
      width: "16%",
    },
    {
      entry: entries[2],
      hue: PODIUM_HUES[2],
      left: "66%",
      bottom: "38%",
      width: "14%",
    },
  ];

  return (
    // Extra room above, unclipped: a Donguri in a tall hat, with its name
    // tag on top, can stand well above the podium's picture. The box inside
    // is the one the placements above were measured against — keep it as
    // it is, or they'll stand off their blocks.
    <div className="pt-6">
      <div className="relative pt-14">
        {/* Place leaderboard-podium.png in public/images. Its own size
          establishes the height, so the podium cannot collapse. */}
        <img
          src="/images/podium2.webp"
          width={1774}
          height={887}
          alt={t(
            "leaderboard.podium_alt",
            "Winners' podium in front of a cheering crowd",
          )}
          className="block h-auto w-full mb-4"
        />
        {placements.map(
          ({ entry, hue, left, bottom, width }) =>
            entry && (
              <div
                key={entry.id}
                className="absolute -translate-x-1/2"
                style={{ left, bottom, width, ...hueVars(hue) }}
                aria-hidden="true"
              >
                <span
                  title={entry.name}
                  className="sticker absolute bottom-full left-1/2 mb-1.5 block max-w-[115%] -translate-x-1/2 truncate rounded-full px-2 py-0.5 font-nunito text-[10px] font-black leading-4"
                >
                  {entry.name}
                </span>
                <DonguriAvatar
                  outfit={entry.outfit}
                  className="h-auto w-full drop-shadow-sm"
                />
              </div>
            ),
        )}
      </div>
    </div>
  );
}

export function LeaderboardList({
  entries,
  selfTotalXp,
  emptyMessage,
  followingIds,
  onFollow,
  heading = false,
}: {
  entries: LeaderboardEntry[];
  // Its own "Leaderboard" title — for where nothing around it says so (the
  // home page). The course page's panel has the heading already.
  heading?: boolean;
  selfTotalXp: number | null;
  emptyMessage: string;
  // The quick follow buttons, for the top 10 (see MiniFollowButton).
  followingIds?: Set<string>;
  onFollow?: (id: string) => void;
}) {
  const t = useTranslations();

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          {heading && (
            <Text variant="section">
              {t("leaderboard.heading", "Leaderboard")}
            </Text>
          )}
          <Text
            variant="caption"
            className={heading ? "mt-0.5" : "font-semibold"}
          >
            {t("leaderboard.xp_this_week", "XP this week")}
          </Text>
        </div>
        {selfTotalXp !== null && (
          <span
            style={hueVars(HUES.lavender)}
            className="rounded-full border-2 border-(--sticker-line-strong) bg-raised px-2.5 py-0.5 font-nunito text-xs font-extrabold text-(--sticker-ink) shadow-[2px_3px_0_0_var(--sticker-line-strong)] dark:text-(--sticker)"
          >
            {t("leaderboard.your_total_xp", "Your total: {{xp}} XP", {
              xp: selfTotalXp,
            })}
          </span>
        )}
      </div>

      {entries.length === 0 ? (
        <Text
          variant="small"
          style={hueVars(HUES.goldenOchre)}
          className="rounded-2xl border-2 border-dashed border-(--sticker-line) bg-(--sticker-wash) py-6 text-center"
        >
          {emptyMessage}
        </Text>
      ) : (
        <div
          style={hueVars(HUES.goldenOchre)}
          className="rounded-2xl border-2 border-(--sticker-line) bg-(--sticker-wash) p-2 shadow-[3px_4px_0_0_var(--sticker-line)] sm:p-3"
        >
          <LeaderboardPodium entries={entries.slice(0, 3)} />
          <ol className="mt-2">
            {entries.slice(0, 10).map((entry, index) => (
              <LeaderboardRow
                key={entry.id}
                rank={index + 1}
                entry={entry}
                followed={followingIds?.has(entry.id)}
                onFollow={onFollow ? () => onFollow(entry.id) : undefined}
              />
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
