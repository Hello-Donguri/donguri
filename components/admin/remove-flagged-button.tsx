"use client";

import { useTransition } from "react";
import { Trash2 } from "lucide-react";
import { removeFlaggedRecordingItem } from "@/lib/actions/recording-flags";
import { useTranslations } from "@/components/i18n/locale-provider";
import type { RecordingTarget } from "@/lib/definitions";

// Deletes a flagged word or sentence from the flagged lists, after an "are
// you sure?" naming exactly what goes (see removeFlaggedRecordingItem).
export function RemoveFlaggedButton({
  target,
  id,
  text,
}: {
  target: RecordingTarget;
  id: string;
  text: string;
}) {
  const t = useTranslations();
  const [pending, startTransition] = useTransition();

  const remove = () => {
    const question =
      target === "word"
        ? t(
            "admin_recording_flags.confirm_remove_word",
            'Are you sure you want to delete the word "{{text}}"? This also deletes its sentences, recordings and every learner\'s progress on it, and can\'t be undone.',
            { text },
          )
        : t(
            "admin_recording_flags.confirm_remove_sentence",
            'Are you sure you want to delete the sentence "{{text}}"? Its recordings go too. This can\'t be undone.',
            { text },
          );
    if (!confirm(question)) return;
    startTransition(() => removeFlaggedRecordingItem(target, id));
  };

  return (
    <button
      type="button"
      disabled={pending}
      onClick={remove}
      className="inline-flex items-center gap-1.5 rounded-full border border-shu/30 bg-washi px-3 py-1.5 text-xs font-semibold text-shu-dark transition hover:border-shu/60 hover:bg-shu/5 disabled:opacity-60"
    >
      <Trash2 aria-hidden className="h-3.5 w-3.5" />
      {pending
        ? t("admin_recording_flags.removing", "Removing…")
        : target === "word"
          ? t("admin_recording_flags.remove_word", "Remove word")
          : t("admin_recording_flags.remove_sentence", "Remove sentence")}
    </button>
  );
}
