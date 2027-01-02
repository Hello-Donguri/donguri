"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Loader2, Repeat2, Shuffle, X } from "lucide-react";
import { previewWordReview } from "@/lib/actions/admin-content";
import { ReviewSession } from "@/components/vocab/review-session";
import { useTranslations } from "@/components/i18n/locale-provider";
import { Text } from "@/components/ui/text";
import type { QuizQuestion } from "@/lib/definitions";

// The deck page's "Preview review": the real review screen, in a dialog,
// asking this word each way it can come up in the queue (see
// getAdminReviewPreview). Answers are graded but nothing's recorded; the
// last one closes it. "Shuffle" asks again, for other sentences or options.
export function PreviewReviewButton({
  wordId,
  term,
  courseSlug,
  className,
}: {
  wordId: string;
  term: string;
  courseSlug: string;
  className?: string;
}) {
  const t = useTranslations();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [quiz, setQuiz] = useState<{ questions: QuizQuestion[]; round: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  const load = () =>
    startTransition(async () => {
      try {
        const questions = await previewWordReview(wordId);
        setFailed(false);
        setQuiz((current) => ({ questions, round: (current?.round ?? 0) + 1 }));
      } catch {
        setFailed(true);
      }
    });

  const open = () => {
    dialogRef.current?.showModal();
    load();
  };
  const close = () => dialogRef.current?.close();

  // Closed (by Escape, the X or finishing): drop the session so the next
  // open starts fresh.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onClose = () => setQuiz(null);
    dialog.addEventListener("close", onClose);
    return () => dialog.removeEventListener("close", onClose);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={open}
        title={t("admin_category_words.preview_review", "Preview review")}
        className={className}
      >
        <Repeat2 aria-hidden className="h-4 w-4" />
        <span className="sr-only">
          {t("admin_category_words.preview_review", "Preview review")}
        </span>
      </button>

      <dialog
        ref={dialogRef}
        onClick={(event) => {
          if (event.target === dialogRef.current) close();
        }}
        aria-label={t("admin_category_words.preview_review", "Preview review")}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[min(48rem,calc(100vw-2rem))] overflow-y-auto rounded-3xl bg-washi p-4 text-sumi shadow-xl backdrop:bg-sumi/55 sm:p-6"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Text variant="h3" as="h2" tone="inherit" className="truncate font-nunito font-black">
              {t("admin_category_words.preview_review_title", "Review preview: {{term}}", { term })}
            </Text>
            <Text variant="caption">
              {t(
                "admin_category_words.preview_review_hint",
                "Each way this word can come up in review. Answers are checked, but nothing is saved.",
              )}
            </Text>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={load}
              disabled={pending}
              className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-bold text-sumi-soft transition hover:bg-sumi/5 hover:text-sumi disabled:opacity-50"
            >
              <Shuffle aria-hidden className="h-3.5 w-3.5" />
              {t("admin_category_words.preview_review_shuffle", "Shuffle")}
            </button>
            <button
              type="button"
              onClick={close}
              aria-label={t("common.close", "Close")}
              className="flex h-8 w-8 items-center justify-center rounded-full text-sumi-soft transition hover:bg-sumi/5 hover:text-sumi"
            >
              <X aria-hidden className="h-4 w-4" />
            </button>
          </div>
        </div>

        {failed ? (
          <Text variant="small" tone="danger">
            {t("admin_category_words.preview_review_failed", "Couldn't load the preview. Try again.")}
          </Text>
        ) : !quiz ? (
          <div className="flex justify-center py-16 text-sumi-soft">
            <Loader2 aria-hidden className="h-6 w-6 animate-spin" />
          </div>
        ) : quiz.questions.length === 0 ? (
          <Text variant="small">
            {t("admin_category_words.preview_review_none", "This word can't be asked in review yet.")}
          </Text>
        ) : (
          <ReviewSession
            key={quiz.round}
            quiz={quiz.questions}
            courseSlug={courseSlug}
            initialXp={0}
            flaggedWordIds={[]}
            preview
            onClose={close}
          />
        )}
      </dialog>
    </>
  );
}
