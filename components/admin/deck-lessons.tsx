"use client";

import Link from "next/link";
import { useOptimistic, useTransition } from "react";
import { ArrowDown, ArrowUp, BookOpenText, Pencil, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "@/components/i18n/locale-provider";
import { HUES, hueVars } from "@/components/ui/hue";
import { STICKER_PILL } from "@/components/ui/sticker-card";
import { createLesson, deleteLesson, reorderLessons } from "@/lib/actions/lesson-admin";
import type { LessonSummary } from "@/lib/lessons";

const ICON_PILL =
  "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-(--sticker-line) bg-raised text-(--sticker-ink) transition hover:-translate-y-0.5 hover:bg-(--sticker-wash) disabled:pointer-events-none disabled:opacity-40 dark:text-(--sticker)";

// The admin deck page's Lessons card: the deck's hand-built lessons in
// order — each to open in the builder, move up or down, or delete — and
// "New lesson".
export function DeckLessons({
  deckId,
  deckPath,
  lessons,
}: {
  deckId: string;
  deckPath: string;
  lessons: LessonSummary[];
}) {
  const t = useTranslations();
  const [pending, startTransition] = useTransition();
  const [shown, setShown] = useOptimistic(lessons);

  function move(index: number, by: -1 | 1) {
    const next = [...shown];
    const [lesson] = next.splice(index, 1);
    next.splice(index + by, 0, lesson);
    startTransition(async () => {
      setShown(next);
      await reorderLessons(
        deckId,
        next.map((item) => item.id),
      );
    });
  }

  function remove(lesson: LessonSummary) {
    const sure = window.confirm(
      t("admin_lessons.delete_confirm", "Delete “{{title}}”? Learners' progress on it goes too.", {
        title: lesson.title,
      }),
    );
    if (!sure) return;
    startTransition(async () => {
      setShown(shown.filter((item) => item.id !== lesson.id));
      await deleteLesson(lesson.id);
    });
  }

  return (
    <section
      id="lessons"
      style={hueVars(HUES.oceanBlue)}
      className="flex flex-col gap-4 rounded-4xl border-2 border-(--sticker-line) bg-raised p-5 shadow-[3px_4px_0_0_var(--sticker-line)] sm:p-6"
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="sticker flex h-10 w-10 shrink-0 -rotate-6 items-center justify-center rounded-xl">
          <BookOpenText aria-hidden className="h-5 w-5" strokeWidth={2.5} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-nunito text-lg leading-tight font-black text-sumi">
            {t("admin_lessons.heading", "Lessons")}
          </h2>
          <p className="text-sm text-sumi-soft">
            {t(
              "admin_lessons.hint",
              "Hand-built pages of text, translations, audio and little tests, shown on this deck.",
            )}
          </p>
        </div>
        <form action={createLesson.bind(null, deckId)}>
          <button type="submit" style={hueVars(HUES.jadeGreen)} className={STICKER_PILL}>
            <Plus aria-hidden className="h-4 w-4" strokeWidth={2.5} />
            {t("admin_lessons.new", "New lesson")}
          </button>
        </form>
      </div>

      {shown.length === 0 ? (
        <p className="rounded-2xl border-2 border-dashed border-(--sticker-line) bg-(--sticker-wash) px-4 py-5 text-center font-nunito text-sm font-bold text-sumi-soft">
          {t("admin_lessons.empty", "No lessons on this deck yet.")}
        </p>
      ) : (
        <ol className="flex flex-col gap-2">
          {shown.map((lesson, index) => (
            <li
              key={lesson.id}
              className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-(--sticker-line) bg-(--sticker-wash) px-3 py-2.5"
            >
              <span className="sticker flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-nunito text-sm font-black">
                {index + 1}
              </span>
              <Link
                href={`${deckPath}/lessons/${lesson.id}`}
                className="min-w-0 flex-1 font-nunito font-extrabold text-sumi hover:underline"
              >
                {lesson.title}
                <span className="block text-xs font-semibold text-sumi-soft">
                  {t("admin_lessons.summary", "{{blocks}} blocks · {{questions}} questions · {{xp}} XP", {
                    blocks: lesson.blocks,
                    questions: lesson.questions,
                    xp: lesson.xpReward,
                  })}
                </span>
              </Link>
              <span
                style={hueVars(lesson.published ? HUES.jadeGreen : HUES.goldenOchre)}
                className="rounded-full border-2 border-(--sticker-line) bg-raised px-2.5 py-0.5 font-nunito text-xs font-extrabold text-(--sticker-ink) dark:text-(--sticker)"
              >
                {lesson.published
                  ? t("admin_lessons.published", "Published")
                  : t("admin_lessons.draft", "Draft")}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  className={ICON_PILL}
                  disabled={pending || index === 0}
                  onClick={() => move(index, -1)}
                  aria-label={t("admin_lessons.move_up", "Move up")}
                >
                  <ArrowUp aria-hidden className="h-4 w-4" strokeWidth={2.5} />
                </button>
                <button
                  type="button"
                  className={ICON_PILL}
                  disabled={pending || index === shown.length - 1}
                  onClick={() => move(index, 1)}
                  aria-label={t("admin_lessons.move_down", "Move down")}
                >
                  <ArrowDown aria-hidden className="h-4 w-4" strokeWidth={2.5} />
                </button>
                <Link
                  href={`${deckPath}/lessons/${lesson.id}`}
                  className={ICON_PILL}
                  aria-label={t("admin_lessons.edit", "Edit")}
                >
                  <Pencil aria-hidden className="h-4 w-4" strokeWidth={2.5} />
                </Link>
                <button
                  type="button"
                  style={hueVars(HUES.raspberry)}
                  className={ICON_PILL}
                  disabled={pending}
                  onClick={() => remove(lesson)}
                  aria-label={t("admin_lessons.delete", "Delete")}
                >
                  <Trash2 aria-hidden className="h-4 w-4" strokeWidth={2.5} />
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
