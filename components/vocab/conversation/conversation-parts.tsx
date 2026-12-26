"use client";

import Image from "next/image";
import { useState, useTransition } from "react";
import { Bookmark, BookmarkCheck, BookOpen } from "lucide-react";
import { saveSentence } from "@/lib/actions/conversation";
import { LessonButton } from "@/components/vocab/word-lesson";
import { useTranslations } from "@/components/i18n/locale-provider";
import type { ConversationTarget, ScoreKey, TargetReason } from "@/lib/conversation-types";
import { cn } from "@/lib/utils";

// Small pieces shared by the conversation's start screen, chat and report.

export function CharlesAvatar({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <Image
      src="/images/charles-profile.svg"
      alt=""
      width={96}
      height={96}
      className={cn("shrink-0 rounded-full bg-washi-soft object-cover shadow-sm ring-2 ring-washi", className)}
    />
  );
}

export function useScoreLabels() {
  const t = useTranslations();
  return (key: ScoreKey) => {
    switch (key) {
      case "grammar":
        return t("conversation.score_grammar", "Grammar");
      case "naturalness":
        return t("conversation.score_naturalness", "Sounding natural");
      case "relevance":
        return t("conversation.score_relevance", "Answering Charles");
      case "complexity":
        return t("conversation.score_complexity", "Saying more");
    }
  };
}

export function useReasonLabel() {
  const t = useTranslations();
  return (reason: TargetReason) => {
    switch (reason) {
      case "flagged":
        return t("conversation.reason_flagged", "You flagged it");
      case "due":
        return t("conversation.reason_due", "Due for review");
      case "tricky":
        return t("conversation.reason_tricky", "Often tricky");
      case "new":
        return t("conversation.reason_new", "Just learnt");
      case "nearly_mastered":
        return t("conversation.reason_nearly_mastered", "Nearly mastered");
      case "practice":
        return t("conversation.reason_practice", "Good practice");
    }
  };
}

export function TargetLessonButton({ courseSlug, target }: { courseSlug: string; target: ConversationTarget }) {
  const t = useTranslations();
  return (
    <LessonButton
      courseSlug={courseSlug}
      wordId={target.wordId}
      className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 border-(--sticker-line,var(--color-card-border)) bg-raised text-(--sticker-ink,var(--color-matcha-dark)) transition hover:-translate-y-0.5 hover:bg-(--sticker-wash,var(--color-washi-soft)) dark:text-(--sticker,var(--color-matcha))"
    >
      <BookOpen aria-hidden className="h-4 w-4" />
      <span className="sr-only">
        {t("daily_challenge.open_lesson", "Open the lesson for {{term}}", { term: target.term })}
      </span>
    </LessonButton>
  );
}

// Keeps a sentence for later (see the saved sentences list).
export function SaveSentenceButton({
  courseSlug,
  sentence,
  onSaved,
  className,
}: {
  courseSlug: string;
  sentence: { text: string; romanization: string | null; translation: string | null; note: string | null };
  onSaved?: (saved: { id: string; text: string; romanization: string | null; translation: string | null; note: string | null }) => void;
  className?: string;
}) {
  const t = useTranslations();
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={saved || pending}
      onClick={() =>
        startTransition(async () => {
          const result = await saveSentence(courseSlug, sentence).catch(() => ({ ok: false as const }));
          if (result.ok) {
            setSaved(true);
            onSaved?.({ id: result.id, ...sentence });
          }
        })
      }
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold transition disabled:cursor-default",
        saved ? "text-matcha-dark" : "text-sumi-soft hover:bg-sumi/5 hover:text-sumi",
        className,
      )}
    >
      {saved ? <BookmarkCheck aria-hidden className="h-3.5 w-3.5" /> : <Bookmark aria-hidden className="h-3.5 w-3.5" />}
      {saved ? t("conversation.saved", "Saved") : t("conversation.save", "Save")}
    </button>
  );
}
