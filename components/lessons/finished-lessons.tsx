import Link from "next/link";
import { BookOpenText, ChevronRight, CircleCheck } from "lucide-react";
import { HUES, hueVars } from "@/components/ui/hue";
import type { TFunction } from "@/lib/i18n/translate";
import { lessonTitleFor } from "@/lib/lesson-types";
import type { CompletedLesson } from "@/lib/lessons";

// The learnt words page's finished lessons, newest first — each to open and
// go through again, with its test score. Nothing when none are finished.
export function FinishedLessons({
  courseSlug,
  lessons,
  locale,
  t,
}: {
  courseSlug: string;
  lessons: CompletedLesson[];
  locale: string;
  t: TFunction;
}) {
  if (lessons.length === 0) return null;
  const date = new Intl.DateTimeFormat(locale, { month: "short", day: "numeric" });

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
          {t("finished_lessons.heading", "Finished lessons")}
        </h2>
        <span className="rounded-full border-2 border-(--sticker-line) bg-(--sticker-wash) px-3 py-0.5 font-nunito text-xs font-extrabold text-(--sticker-ink) dark:text-(--sticker)">
          {lessons.length}
        </span>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2">
        {lessons.map((lesson) => (
          <li key={lesson.id}>
            <Link
              href={`/dashboard/courses/${courseSlug}/decks/${lesson.deckId}/lessons/${lesson.id}`}
              style={hueVars(HUES.jadeGreen)}
              className="group flex items-center gap-3 rounded-2xl border-2 border-(--sticker-line) bg-(--sticker-wash) px-3 py-2.5 transition hover:-translate-y-0.5"
            >
              <span className="sticker flex h-8 w-8 shrink-0 items-center justify-center rounded-full">
                <CircleCheck aria-hidden className="h-4 w-4" strokeWidth={2.5} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-nunito font-extrabold text-sumi">{lessonTitleFor(lesson, locale)}</span>
                <span className="block truncate text-xs font-semibold text-sumi-soft">
                  {[
                    lesson.deckTitle,
                    lesson.total > 0
                      ? t("finished_lessons.score", "{{correct}}/{{total}} right", {
                          correct: lesson.correct,
                          total: lesson.total,
                        })
                      : null,
                    date.format(lesson.completedAt),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <ChevronRight
                aria-hidden
                className="h-5 w-5 shrink-0 text-(--sticker-ink) transition group-hover:translate-x-0.5 dark:text-(--sticker)"
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
