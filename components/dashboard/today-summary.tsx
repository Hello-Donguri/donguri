import { BookOpen, BookOpenText, Clock, MessageCircle } from "lucide-react";
import type { DailyActivityCount } from "@/lib/definitions";
import type { TFunction } from "@/lib/i18n/translate";
import { cn } from "@/lib/utils";
import { HUES, hueVars } from "@/components/ui/hue";

// In the course page's profile card: what the learner has done so far
// today, as pills in the activity chart's colours — words learnt (vocab and
// grammar), reviews, and the daily challenge. Nothing until they've done
// something today; the streak line beside the greeting already nudges them
// to start. Solid stickers in the Today cards' hues (Learn green, Review
// raspberry, the chat lavender), as the card hangs them over its bottom
// border.
export function TodaySummary({
  today,
  t,
  className,
}: {
  today: DailyActivityCount | undefined;
  t: TFunction;
  className?: string;
}) {
  if (!today) return null;
  const learnt = today.vocab + today.grammar;

  const pills = [
    learnt > 0 && {
      key: "learnt",
      icon: BookOpen,
      hue: HUES.jadeGreen,
      label: t("course_home.today_learnt", "{{count}} learnt today", { count: learnt }),
    },
    today.review > 0 && {
      key: "review",
      icon: Clock,
      hue: HUES.raspberry,
      label: t("course_home.today_reviewed", "{{count}} reviewed today", { count: today.review }),
    },
    today.lesson > 0 && {
      key: "lesson",
      icon: BookOpenText,
      hue: HUES.oceanBlue,
      label:
        today.lesson === 1
          ? t("course_home.today_lesson_one", "1 lesson done")
          : t("course_home.today_lessons", "{{count}} lessons done", { count: today.lesson }),
    },
    today.challenge > 0 && {
      key: "challenge",
      icon: MessageCircle,
      hue: HUES.lavender,
      label: t("course_home.today_challenge", "Daily challenge done"),
    },
  ].filter((pill) => pill !== false);

  if (pills.length === 0) return null;

  return (
    <ul className={cn("flex flex-wrap gap-1.5", className)}>
      {pills.map((pill) => (
        <li
          key={pill.key}
          style={hueVars(pill.hue)}
          className="sticker flex items-center gap-1.5 rounded-full px-2.5 py-1 font-nunito text-xs font-black whitespace-nowrap odd:-rotate-2 even:rotate-2"
        >
          <pill.icon aria-hidden className="h-3.5 w-3.5" strokeWidth={2.5} />
          {pill.label}
        </li>
      ))}
    </ul>
  );
}
