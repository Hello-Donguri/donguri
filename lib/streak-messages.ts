import { HUES } from "@/components/ui/hue";
import type { TFunction } from "@/lib/i18n/translate";

// Shared by the streak celebration modal and its share picture
// (app/api/streak-card), so both say the same thing in the same colour.

// The streak's colour, by how long it's run: tangerine for the first week,
// then a new colour as it reaches a week, four weeks, three months, six
// months — and gold for a year or more, the most special of all.
const STREAK_TIERS = [
  { from: 365, hue: HUES.goldenOchre, spark: HUES.tangerine },
  { from: 180, hue: HUES.jadeGreen, spark: HUES.goldenOchre },
  { from: 90, hue: HUES.oceanBlue, spark: HUES.goldenOchre },
  { from: 28, hue: HUES.lavender, spark: HUES.goldenOchre },
  { from: 7, hue: HUES.raspberry, spark: HUES.goldenOchre },
  { from: 0, hue: HUES.tangerine, spark: HUES.goldenOchre },
] as const;

export function streakTier(streak: number) {
  return STREAK_TIERS.find((tier) => streak >= tier.from)!;
}

// What to say: day one starts it, a week is a big deal (and every week
// after), and so are four weeks, a month, three, six and nine months and a
// year; any other day keeps it going.
export function streakMessage(
  streak: number,
  t: TFunction,
): { title: string; body: string } {
  if (streak === 1) {
    return {
      title: t("streak_celebration.first_title", "Your streak has started!"),
      body: t(
        "streak_celebration.first_body",
        "Day one done, come back tomorrow to make it two.",
      ),
    };
  }
  // The first week, day by day, counting down to a full week.
  const firstWeek: Record<number, { title: string; body: string }> = {
    2: {
      title: t("streak_celebration.day2_title", "Two days in a row!"),
      body: t("streak_celebration.day2_body", "You're on your way. Five more days to a full week streak!"),
    },
    3: {
      title: t("streak_celebration.day3_title", "Three days in a row!"),
      body: t("streak_celebration.day3_body", "Nearly halfway to a week. Keep it going!"),
    },
    4: {
      title: t("streak_celebration.day4_title", "Four days in a row!"),
      body: t("streak_celebration.day4_body", "Over halfway to a week streak. Don't stop now!"),
    },
    5: {
      title: t("streak_celebration.day5_title", "Five days in a row!"),
      body: t("streak_celebration.day5_body", "Just two more days to a full week. You've got this!"),
    },
    6: {
      title: t("streak_celebration.day6_title", "Six days in a row!"),
      body: t("streak_celebration.day6_body", "One more day and you'll have a whole week. See you tomorrow!"),
    },
  };
  if (firstWeek[streak]) return firstWeek[streak];
  if (streak === 7) {
    return {
      title: t("streak_celebration.week_title", "One whole week!"),
      body: t(
        "streak_celebration.week_body",
        "Well done for learning every day for a week. Keep going!",
      ),
    };
  }
  if (streak === 28) {
    return {
      title: t("streak_celebration.four_weeks_title", "Four weeks strong!"),
      body: t(
        "streak_celebration.four_weeks_body",
        "Four weeks of learning every day. It's a real habit now, keep going!",
      ),
    };
  }
  if (streak === 90) {
    return {
      title: t("streak_celebration.three_months_title", "Three months!"),
      body: t(
        "streak_celebration.three_months_body",
        "90 days in a row. Think how far you've come since day one!",
      ),
    };
  }
  if (streak === 180) {
    return {
      title: t("streak_celebration.six_months_title", "Half a year!"),
      body: t(
        "streak_celebration.six_months_body",
        "Six months of learning every single day. Incredible dedication!",
      ),
    };
  }
  if (streak === 270) {
    return {
      title: t("streak_celebration.nine_months_title", "Nine months!"),
      body: t(
        "streak_celebration.nine_months_body",
        "270 days in a row. A whole year is in sight!",
      ),
    };
  }
  if (streak === 365) {
    return {
      title: t("streak_celebration.year_title", "One whole year!"),
      body: t(
        "streak_celebration.year_body",
        "365 days of learning in a row. You're a Donguri legend, thank you for learning with us!",
      ),
    };
  }
  if (streak === 30) {
    return {
      title: t("streak_celebration.month_title", "A whole month!"),
      body: t(
        "streak_celebration.month_body",
        "30 days of learning in a row. Amazing work, keep it up!",
      ),
    };
  }
  if (streak % 7 === 0) {
    return {
      title: t("streak_celebration.weeks_title", "{{count}} weeks in a row!", {
        count: streak / 7,
      }),
      body: t(
        "streak_celebration.weeks_body",
        "That's real dedication, keep it going!",
      ),
    };
  }
  return {
    title: t("streak_celebration.days_title", "{{count}} days in a row!", {
      count: streak,
    }),
    body: t("streak_celebration.days_body", "Keep it going, see you tomorrow!"),
  };
}
