"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "@/components/i18n/locale-provider";
import { setLearningReasons } from "@/lib/actions/profile";
import { LEARNING_REASONS, type LearningReason } from "@/lib/options";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

function useReasonOptions() {
  const t = useTranslations();
  const labels: Record<LearningReason, string> = {
    friends: t("learning_reason.friends", "Make new friends"),
    travel: t("learning_reason.travel", "Travel"),
    work: t("learning_reason.work", "Work and business"),
    study: t("learning_reason.study", "School or exams"),
    living_abroad: t("learning_reason.living_abroad", "Living abroad"),
    culture: t("learning_reason.culture", "Films, music and games"),
    family: t("learning_reason.family", "Family or a partner"),
    fun: t("learning_reason.fun", "Just for fun"),
    other: t("learning_reason.other", "Something else"),
  };
  return LEARNING_REASONS.map((value) => ({ value, label: labels[value] }));
}

// The profile page: why they're learning — as many reasons as apply, each
// a toggle, saved as soon as it changes. The last one can't be turned off.
export function LearningReasonSetting({ initial }: { initial: LearningReason[] }) {
  const t = useTranslations();
  const options = useReasonOptions();
  const [value, setValue] = useState<LearningReason[]>(initial);
  const [pending, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);

  const toggle = (reason: LearningReason) => {
    const next = value.includes(reason)
      ? value.filter((item) => item !== reason)
      : [...value, reason];
    if (next.length === 0) return;
    setValue(next);
    setSaved(false);
    startTransition(async () => {
      await setLearningReasons(next);
      setSaved(true);
    });
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div
        role="group"
        aria-label={t("learning_reason.label", "Why are you learning?")}
        className="flex flex-wrap gap-2"
      >
        {options.map((option) => {
          const on = value.includes(option.value);
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={on}
              disabled={pending}
              onClick={() => toggle(option.value)}
              className={cn(
                "cursor-pointer rounded-full border px-3.5 py-1.5 text-sm font-semibold transition disabled:cursor-wait",
                on
                  ? "border-matcha bg-matcha text-washi"
                  : "border-sumi/15 bg-washi text-sumi hover:bg-sumi/5",
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
      <Text variant="caption">
        {t("learning_reason.pick_any", "Pick as many as you like")}
      </Text>
      {saved && !pending && <Text variant="small" tone="success">{t("learning_reason.saved", "Saved.")}</Text>}
    </div>
  );
}
