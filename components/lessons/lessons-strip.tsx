import Link from "next/link";
import { ArrowRight, BookOpenText, Check } from "lucide-react";
import { HUES, hueVars } from "@/components/ui/hue";
import { PANEL_CLASS, SectionHeading } from "@/components/ui/page-heading";
import type { TFunction } from "@/lib/i18n/translate";
import { lessonTitleFor } from "@/lib/lesson-types";
import type { LessonSummary } from "@/lib/lessons";
import { cn } from "@/lib/utils";

// The course page's Lessons panel: every lesson in the course as a little
// numbered card in a row (scrolling sideways on a phone) — ticked once
// finished, the first not yet finished marked "Up next" — with how many
// are done and a way to the full Lessons page.
export function LessonsStrip({
  lessons,
  href,
  locale,
  sourceLanguage,
  t,
}: {
  lessons: LessonSummary[];
  href: string;
  locale: string;
  sourceLanguage: string;
  t: TFunction;
}) {
  if (lessons.length === 0) return null;
  const done = lessons.filter((lesson) => lesson.completed).length;
  const upNext = lessons.find((lesson) => !lesson.completed)?.id;

  return (
    <section className={`${PANEL_CLASS} p-4 sm:p-6`}>
      <SectionHeading
        icon={BookOpenText}
        hue={HUES.oceanBlue}
        className="mb-4"
        action={
          <Link
            href={href}
            className="group inline-flex shrink-0 items-center gap-1 font-nunito text-sm font-extrabold text-sumi-soft transition hover:text-sumi"
          >
            {t("lessons_page.progress", "{{done}} of {{total}} done", { done, total: lessons.length })}
            <span aria-hidden>·</span>
            {t("lessons_page.see_all", "See all")}
            <ArrowRight aria-hidden className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        }
      >
        {t("lessons_page.title", "Lessons")}
      </SectionHeading>
      <ol className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pt-2 pb-2">
        {lessons.map((lesson, index) => {
          const next = lesson.id === upNext;
          return (
            <li
              key={lesson.id}
              style={hueVars(lesson.completed ? HUES.jadeGreen : HUES.oceanBlue)}
              className="w-36 shrink-0 snap-start"
            >
              <Link
                href={`${href}/${lesson.id}`}
                className={cn(
                  "group relative flex h-full flex-col gap-2 rounded-2xl border-2 p-3 transition hover:-translate-y-0.5",
                  lesson.completed
                    ? "border-(--sticker-line) bg-(--sticker-wash)"
                    : next
                      ? "border-(--sticker-line-strong) bg-raised shadow-[2px_3px_0_0_var(--sticker-line-strong)]"
                      : "border-(--sticker-line) bg-raised",
                )}
              >
                <span
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-lg font-nunito text-sm font-black",
                    lesson.completed || next
                      ? "sticker -rotate-6"
                      : "border-2 border-(--sticker-line) text-(--sticker-ink) dark:text-(--sticker)",
                  )}
                >
                  {lesson.completed ? <Check aria-hidden className="h-4 w-4" strokeWidth={3.5} /> : index + 1}
                </span>
                <span className="line-clamp-2 font-nunito text-sm leading-snug font-extrabold text-sumi">
                  {lessonTitleFor(lesson, locale, sourceLanguage)}
                </span>
                {next && (
                  <span className="sticker absolute -top-2 right-2 rotate-3 rounded-full px-2 py-px font-nunito text-[10px] font-black">
                    {t("lessons_page.up_next", "Up next")}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
