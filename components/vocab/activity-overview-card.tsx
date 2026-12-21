import { Award, BookOpen, Flame, Sparkles, Target, TrendingUp } from "lucide-react";
import type { DailyActivityCount, WeeklyStats } from "@/lib/definitions";
import { getTranslator } from "@/lib/i18n/server";
import { StreakChart } from "@/components/vocab/streak-chart";
import type { BadgeView } from "@/lib/badges";
import { BadgeTooltip } from "@/components/badges/badge-tooltip";
import { Text } from "@/components/ui/text";
import { PANEL_CLASS, SectionHeading } from "@/components/ui/page-heading";
import { HUES, hueVars } from "@/components/ui/hue";

// The course home page's activity card: "Your progress this week" (words
// learnt, accuracy, XP earned, streak — a 2x2 grid — then the badges earned
// this week, once badges exist) beside the day-by-day
// activity chart. Level/total XP live in the header instead (see
// HeaderStats in components/dashboard/header-actions.tsx).
export async function ActivityOverviewCard({
  dailyActivity,
  currentStreak,
  longestStreak,
  activeToday,
  weeklyStats,
  weeklyBadges,
  hasBadges,
}: {
  dailyActivity: DailyActivityCount[];
  currentStreak: number;
  longestStreak: number;
  activeToday: boolean;
  weeklyStats: WeeklyStats;
  // Badges earned in the same trailing week, newest first.
  weeklyBadges: BadgeView[];
  // Whether this course has any badges to earn at all — the strip is left
  // out until it does.
  hasBadges: boolean;
}) {
  const { t } = await getTranslator();

  return (
    <div data-tour="activity" className={`overflow-hidden ${PANEL_CLASS}`}>
      <div className="grid min-w-0 grid-cols-1 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="flex flex-col border-b border-card-border p-4 sm:p-5 lg:border-b-0 lg:border-r">
          <SectionHeading icon={TrendingUp} hue={HUES.raspberry}>
            {t("weekly_stats.title", "Your progress this week")}
          </SectionHeading>
          <div className="@container mt-4 grid flex-1 auto-rows-fr grid-cols-2 gap-3">
            <StatTile
              icon={BookOpen}
              hue={HUES.jadeGreen}
              value={String(weeklyStats.wordsLearnt)}
              label={t("weekly_stats.words_learnt", "Words learnt")}
            />
            <StatTile
              icon={Target}
              hue={HUES.oceanBlue}
              value={
                weeklyStats.accuracy === null ? "—" : `${weeklyStats.accuracy}%`
              }
              label={t("weekly_stats.review_accuracy", "Review accuracy")}
            />
            <StatTile
              icon={Sparkles}
              hue={HUES.lavender}
              value={String(weeklyStats.xpEarned)}
              label={t("weekly_stats.xp_earned", "XP earned")}
            />
            <StatTile
              icon={Flame}
              hue={HUES.tangerine}
              value={String(currentStreak)}
              label={t("weekly_stats.day_streak", "Day streak")}
            />
          </div>
        </div>

        <StreakChart
          data={dailyActivity}
          currentStreak={currentStreak}
          longestStreak={longestStreak}
          activeToday={activeToday}
        />
      </div>

      {/* Across the whole card, under the stats and the chart alike: just
          the badge images, named on hover and for screen readers. */}
      {hasBadges && (
        <div style={hueVars(HUES.goldenOchre)}
          className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-card-border bg-(--sticker-wash) px-6 py-3">
          <Text variant="eyebrow" className="flex shrink-0 items-center gap-2 font-nunito font-extrabold tracking-[0.12em] text-(--sticker-ink) dark:text-(--sticker)">
            <span className="sticker flex h-7 w-7 -rotate-6 items-center justify-center rounded-lg">
              <Award aria-hidden className="h-4 w-4" strokeWidth={2.5} />
            </span>
            {t("weekly_stats.badges", "Badges this week")}
          </Text>
          {weeklyBadges.length > 0 ? (
            <ul className="flex flex-wrap items-center gap-2">
              {weeklyBadges.map((badge) => (
                <li key={badge.id}>
                  <BadgeTooltip name={badge.name}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- an admin-uploaded bunny.net image. */}
                    <img
                      src={badge.imageUrl}
                      alt=""
                      className="h-10 w-10 object-contain transition group-hover/badge:-translate-y-0.5"
                    />
                  </BadgeTooltip>
                </li>
              ))}
            </ul>
          ) : (
            <Text variant="small">
              {t(
                "weekly_stats.no_badges",
                "None yet this week — keep going and you'll earn one.",
              )}
            </Text>
          )}
        </div>
      )}
    </div>
  );
}

// A week's stat on a light wash of its hue, its icon in a tilted sticker
// box like the home page's chips.
function StatTile({
  icon: Icon,
  hue,
  value,
  label,
}: {
  icon: typeof BookOpen;
  hue: string;
  value: string;
  label: string;
}) {
  // Three layouts, keyed off the width of the stats grid (the @container):
  // narrow — icon, value, label stacked; mid (≥16.5rem, ~1150px viewport on
  // the course page) — icon beside value, label underneath; wide (@md) —
  // icon on the left with value and label stacked beside it.
  return (
    <div
      style={hueVars(hue)}
      className="grid grid-cols-1 content-center items-center gap-x-2 gap-y-1 rounded-2xl border-2 border-(--sticker-line) bg-(--sticker-wash) px-4 py-4 @min-[16.5rem]:grid-cols-[auto_minmax(0,1fr)] @min-[16.5rem]:px-3 @md:gap-x-3 @md:px-4"
    >
      <span className="sticker mb-2 flex h-10 w-10 shrink-0 -rotate-6 items-center justify-center rounded-xl @min-[16.5rem]:mb-0 @md:row-span-2">
        <Icon aria-hidden className="h-5 w-5" strokeWidth={2.5} />
      </span>
      <Text variant="lead" tone="default" className="min-w-0 self-center font-nunito text-2xl @md:self-end font-black leading-none tabular-nums">
        {value}
      </Text>
      <Text variant="caption" className="min-w-0 self-start @min-[16.5rem]:col-span-2 @min-[16.5rem]:mt-1 @md:col-span-1 @md:col-start-2 @md:mt-0">
        {label}
      </Text>
    </div>
  );
}
