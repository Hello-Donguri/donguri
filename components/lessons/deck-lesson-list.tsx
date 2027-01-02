import Link from "next/link";
import { BookOpenText, ChevronRight, CircleCheck } from "lucide-react";
import { HUES, hueVars } from "@/components/ui/hue";
import type { TFunction } from "@/lib/i18n/translate";
import { lessonTitleFor } from "@/lib/lesson-types";
import type { LessonSummary } from "@/lib/lessons";
import { cn } from "@/lib/utils";

// A deck page's lessons (see lib/lessons.ts), in order — each a row to
// open, ticked once it's finished. Nothing when the deck has none.
export function DeckLessonList({
  lessons,
  hrefFor,
  locale,
  t,
}: {
  lessons: LessonSummary[];
  hrefFor: (lessonId: string) => string;
  locale: string;
  t: TFunction;
}) {
  if (lessons.length === 0) return null;
  const done = lessons.filter((lesson) => lesson.completed).length;

  return (
    <section
      style={hueVars(HUES.oceanBlue)}
      className="flex flex-col gap-4 rounded-4xl border-2 border-(--sticker-line) bg-raised p-5 shadow-[3px_4px_0_0_var(--sticker-line)] sm:p-6"
    >
      <div className="flex items-center gap-3">
        <span className="sticker flex h-10 w-10 shrink-0 -rotate-6 items-center justify-center rounded-xl">
          <BookOpenText aria-hidden className="h-5 w-5" strokeWidth={2.5} />
        </span>
        <h2 className="flex-1 font-nunito text-lg leading-tight font-black text-sumi">
          {t("deck_lessons.heading", "Lessons")}
        </h2>
        <span className="rounded-full border-2 border-(--sticker-line) bg-(--sticker-wash) px-3 py-0.5 font-nunito text-xs font-extrabold text-(--sticker-ink) dark:text-(--sticker)">
          {t("deck_lessons.progress", "{{done}} of {{total}} done", { done, total: lessons.length })}
        </span>
      </div>
      <ol className="flex flex-col gap-2">
        {lessons.map((lesson, index) => (
          <li key={lesson.id}>
            <Link
              href={hrefFor(lesson.id)}
              style={lesson.completed ? hueVars(HUES.jadeGreen) : undefined}
              className="group flex items-center gap-3 rounded-2xl border-2 border-(--sticker-line) bg-(--sticker-wash) px-3 py-2.5 transition hover:-translate-y-0.5"
            >
              <span
                className={cn(
                  "flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-nunito text-sm font-black",
                  lesson.completed ? "sticker" : "border-2 border-(--sticker-line) bg-raised text-(--sticker-ink) dark:text-(--sticker)",
                )}
              >
                {lesson.completed ? <CircleCheck aria-hidden className="h-4 w-4" strokeWidth={2.5} /> : index + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-nunito font-extrabold text-sumi">{lessonTitleFor(lesson, locale)}</span>
                <span className="block text-xs font-semibold text-sumi-soft">
                  {lesson.completed
                    ? t("deck_lessons.done", "Finished")
                    : t("deck_lessons.reward", "{{xp}} XP", { xp: lesson.xpReward })}
                </span>
              </span>
              <ChevronRight
                aria-hidden
                className="h-5 w-5 shrink-0 text-(--sticker-ink) transition group-hover:translate-x-0.5 dark:text-(--sticker)"
              />
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
