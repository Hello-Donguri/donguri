import Link from "next/link";
import { ArrowRight, Check, ListChecks, Sparkles } from "lucide-react";
import { HUES, hueVars } from "@/components/ui/hue";
import type { TFunction } from "@/lib/i18n/translate";
import { lessonTitleFor } from "@/lib/lesson-types";
import type { LessonSummary } from "@/lib/lessons";
import { cn } from "@/lib/utils";

// Each card takes the next hue round, so the grid reads as a set of
// stickers rather than a list.
const CARD_HUES = [HUES.oceanBlue, HUES.raspberry, HUES.lavender, HUES.tangerine, HUES.jadeGreen, HUES.goldenOchre];
const TILTS = ["-rotate-6", "rotate-3", "-rotate-3", "rotate-6"];

// The course's Lessons page: a card for each lesson, open in any order —
// its number, title, how many questions and the XP it's worth, ticked and
// stamped once it's finished. The first not yet finished is marked "Up
// next".
export function LessonGrid({
  lessons,
  hrefFor,
  locale,
  sourceLanguage,
  t,
}: {
  lessons: LessonSummary[];
  hrefFor: (lessonId: string) => string;
  locale: string;
  sourceLanguage: string;
  t: TFunction;
}) {
  const upNext = lessons.find((lesson) => !lesson.completed)?.id;

  return (
    <ol className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {lessons.map((lesson, index) => {
        const title = lessonTitleFor(lesson, locale, sourceLanguage);
        const other = title === lesson.title ? lesson.titleSource : lesson.title;
        const hue = lesson.completed ? HUES.jadeGreen : CARD_HUES[index % CARD_HUES.length];
        return (
          <li key={lesson.id} style={hueVars(hue)} className="@container">
            <Link
              href={hrefFor(lesson.id)}
              className={cn(
                "group relative flex h-full flex-col gap-3 rounded-3xl border-2 border-(--sticker-line) p-4 shadow-[3px_4px_0_0_var(--sticker-line)] transition hover:-translate-y-0.5 hover:border-(--sticker-line-strong) hover:shadow-[4px_6px_0_0_var(--sticker-line-strong)]",
                lesson.completed ? "bg-(--sticker-wash)" : "bg-raised",
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <span
                  className={cn(
                    "sticker flex h-11 w-11 shrink-0 items-center justify-center rounded-xl font-nunito text-lg font-black transition-transform group-hover:rotate-0",
                    TILTS[index % TILTS.length],
                  )}
                >
                  {lesson.completed ? <Check aria-hidden className="h-5 w-5" strokeWidth={3.5} /> : index + 1}
                </span>
                {lesson.completed ? (
                  <span className="sticker rotate-6 rounded-md px-1.5 py-0.5 font-nunito text-[10px] font-black tracking-wider uppercase">
                    {t("today_todo.stamp", "Done!")}
                  </span>
                ) : (
                  lesson.id === upNext && (
                    <span className="sticker -rotate-3 rounded-full px-2.5 py-0.5 font-nunito text-xs font-black">
                      {t("lessons_page.up_next", "Up next")}
                    </span>
                  )
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-nunito text-xs font-black tracking-wider text-(--sticker-ink) uppercase dark:text-(--sticker)">
                  {t("lessons_page.lesson_n", "Lesson {{n}}", { n: index + 1 })}
                </p>
                <h2 className="font-nunito text-lg leading-snug font-black text-sumi">{title}</h2>
                {other && <p className="mt-0.5 text-sm font-semibold text-sumi-soft">{other}</p>}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-bold text-sumi-soft">
                {lesson.questions > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <ListChecks aria-hidden className="h-3.5 w-3.5" />
                    {t("lessons_page.questions", "{{n}} questions", { n: lesson.questions })}
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <Sparkles aria-hidden className="h-3.5 w-3.5" />
                  {t("lesson_player.xp_chip", "{{xp}} XP", { xp: lesson.xpReward })}
                </span>
                <span className="ml-auto inline-flex items-center gap-1 font-nunito font-extrabold text-(--sticker-ink) dark:text-(--sticker)">
                  {lesson.completed ? t("lessons_page.again", "Read again") : t("lessons_page.start", "Start")}
                  <ArrowRight aria-hidden className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
