"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "@/components/i18n/locale-provider";
import { setSpellingPreference } from "@/lib/actions/profile";
import { SPELLING_PREFERENCES, type SpellingPreference } from "@/lib/options";
import { cn } from "@/lib/utils";
import { Text } from "@/components/ui/text";

// A few of the everyday words that differ — shown beside each choice so
// the difference is plain without having to explain it.
const EXAMPLES: Record<SpellingPreference, string[]> = {
  uk: ["colour", "centre", "organise", "travelling"],
  us: ["color", "center", "organize", "traveling"],
};

// What the difference is, and that it's only spelling — shown with the
// choice on the sign-up and onboarding forms and in the one-off prompt.
function SpellingExplanation() {
  const t = useTranslations();
  return (
    <>
      <Text variant="small">
        {t(
          "spelling_prompt.body",
          "Some English words are spelt differently in the UK and the US. They mean the same thing and sound the same, only the spelling changes: “colour” and “color”, “centre” and “center”, “organise” and “organize”.",
        )}
      </Text>
      <Text variant="small">
        {t(
          "spelling_prompt.body_choice",
          "Pick the one you'd like to learn. We'll show words that way, and you can type either.",
        )}
      </Text>
    </>
  );
}

// The spelling question on the sign-up and onboarding forms, alongside the
// username — the two choices as cards, explained, submitted with the rest
// of the form as `spellingPreference`.
export function SpellingPreferenceField({
  defaultValue,
  errors,
}: {
  defaultValue?: SpellingPreference | null;
  errors?: string[];
}) {
  const t = useTranslations();
  const [value, setValue] = useState(defaultValue ?? null);

  return (
    <fieldset className="flex flex-col gap-2" aria-invalid={errors && errors.length > 0}>
      <legend className="mb-1.5 text-sm font-medium text-sumi-soft">
        {t("spelling_prompt.title", "UK or US spelling?")}
      </legend>
      <SpellingExplanation />
      <input type="hidden" name="spellingPreference" value={value ?? ""} />
      <div className="mt-1">
        <SpellingChoice value={value} onPick={setValue} />
      </div>
      <Text variant="caption">
        {t("spelling_prompt.change_later", "You can change this any time in Account settings.")}
      </Text>
      {errors?.map((error) => (
        <Text variant="small" tone="danger" key={error}>
          {error}
        </Text>
      ))}
    </fieldset>
  );
}

// The two choices side by side, each with its example words — used by
// account settings and the one-off prompt. Saved as soon as one is picked.
function SpellingChoice({
  value,
  onPick,
  disabled,
}: {
  value: SpellingPreference | null;
  onPick: (preference: SpellingPreference) => void;
  disabled?: boolean;
}) {
  const t = useTranslations();
  const titles: Record<SpellingPreference, string> = {
    uk: t("spelling_preference.uk_title", "UK spelling"),
    us: t("spelling_preference.us_title", "US spelling"),
  };

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" role="radiogroup">
      {SPELLING_PREFERENCES.map((preference) => (
        <button
          key={preference}
          type="button"
          role="radio"
          aria-checked={value === preference}
          disabled={disabled}
          onClick={() => onPick(preference)}
          className={cn(
            "flex flex-col items-start gap-1 rounded-xl border-2 bg-washi px-4 py-3 text-left transition disabled:opacity-60",
            value === preference
              ? "border-ai ring-2 ring-ai-soft"
              : "border-sumi/15 hover:border-ai/60",
          )}
        >
          <span className="font-semibold text-sumi">{titles[preference]}</span>
          <span className="text-sm text-sumi-soft">{EXAMPLES[preference].join(", ")}</span>
        </button>
      ))}
    </div>
  );
}

// Account settings: the same choice, changeable any time.
export function SpellingPreferenceSetting({ initial }: { initial: SpellingPreference | null }) {
  const t = useTranslations();
  const [value, setValue] = useState(initial);
  const [pending, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);

  return (
    <div className="flex flex-col gap-1.5">
      <SpellingChoice
        value={value}
        disabled={pending}
        onPick={(next) => {
          setValue(next);
          setSaved(false);
          startTransition(async () => {
            await setSpellingPreference(next);
            setSaved(true);
          });
        }}
      />
      {saved && !pending && (
        <Text variant="small" tone="success">{t("spelling_preference.saved", "Saved.")}</Text>
      )}
    </div>
  );
}

// Asked once of everyone who signed up before the question was on the
// sign-up form (their preference is still null — see
// DashboardSpellingPrompt), over whatever
// dashboard page they land on. There's no wrong answer, so it can't be
// dismissed without one: picking either saves it and closes the prompt.
export function SpellingPreferencePrompt() {
  const t = useTranslations();
  const [open, setOpen] = useState(true);
  const [value, setValue] = useState<SpellingPreference | null>(null);
  const [pending, startTransition] = useTransition();

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="spelling-prompt-title"
      className="fixed inset-0 z-50 flex overflow-y-auto bg-sumi/70 p-4"
    >
      <div className="relative m-auto w-full max-w-lg rounded-3xl bg-washi-soft p-6 shadow-2xl sm:p-8">
        <Text variant="h1" as="h2" id="spelling-prompt-title" className="font-black text-balance">
          {t("spelling_prompt.title", "UK or US spelling?")}
        </Text>
        <div className="mt-3 flex flex-col gap-2">
          <SpellingExplanation />
        </div>
        <div className="mt-5">
          <SpellingChoice
            value={value}
            disabled={pending}
            onPick={(next) => {
              setValue(next);
              startTransition(async () => {
                await setSpellingPreference(next);
                setOpen(false);
              });
            }}
          />
        </div>
        <Text variant="caption" className="mt-4">
          {t("spelling_prompt.change_later", "You can change this any time in Account settings.")}
        </Text>
      </div>
    </div>
  );
}
