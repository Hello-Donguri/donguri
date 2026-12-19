"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Check, ListPlus, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTranslations } from "@/components/i18n/locale-provider";
import { addLessonToReviewQueue } from "@/lib/actions/lessons";
import type { LessonQueueStatus } from "@/lib/dal";
import { Text } from "@/components/ui/text";

// The public lesson page's call to action: add the word to the learner's
// review queue, or — already there — a disabled note saying so. Visitors
// (and guests) are sent to log in, and come back here afterwards.
export function AddToReviewButton({
  courseSlug,
  wordId,
  lessonPath,
  status: initialStatus,
}: {
  courseSlug: string;
  wordId: string;
  // This page's own path, to come back to after logging in.
  lessonPath: string;
  status: LessonQueueStatus;
}) {
  const t = useTranslations();
  const [status, setStatus] = useState(initialStatus);
  const [problem, setProblem] = useState<"limit_reached" | "error" | null>(null);
  const [pending, startTransition] = useTransition();

  if (status === "signed_out") {
    return (
      <Button href={`/login?next=${encodeURIComponent(lessonPath)}`} size="lg">
        <LogIn aria-hidden className="h-4 w-4" />
        {t("public_lesson.sign_in_to_add", "Sign in to add to your review queue")}
      </Button>
    );
  }

  if (status === "in_queue" || status === "mastered") {
    return (
      <Button size="lg" variant="outline" disabled>
        <Check aria-hidden className="h-4 w-4" />
        {status === "in_queue"
          ? t("public_lesson.in_queue", "Already in your review queue")
          : t("public_lesson.mastered", "You've already mastered this")}
      </Button>
    );
  }

  const add = () => {
    setProblem(null);
    startTransition(async () => {
      const result = await addLessonToReviewQueue(courseSlug, wordId).catch(() => null);
      if (result?.ok) setStatus("in_queue");
      else if (result?.reason === "signed_out") setStatus("signed_out");
      else setProblem(result?.reason === "limit_reached" ? "limit_reached" : "error");
    });
  };

  return (
    <div className="flex flex-col items-center gap-2">
      <Button size="lg" onClick={add} disabled={pending}>
        <ListPlus aria-hidden className="h-4 w-4" />
        {pending
          ? t("public_lesson.adding", "Adding…")
          : t("public_lesson.add", "Add to review queue")}
      </Button>
      {problem === "limit_reached" && (
        <Text variant="small" className="text-center">
          {t("public_lesson.limit_reached", "You've reached your free word limit.")}{" "}
          <Link href="/dashboard/billing" className="font-semibold text-ai underline-offset-2 hover:underline">
            {t("public_lesson.become_member", "Become a member")}
          </Link>
        </Text>
      )}
      {problem === "error" && (
        <Text variant="small" role="alert" className="text-center text-shu-dark">
          {t("public_lesson.error", "Couldn't add it. Please try again.")}
        </Text>
      )}
    </div>
  );
}
