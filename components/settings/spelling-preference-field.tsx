"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "@/components/i18n/locale-provider";
import { setSpellingPreference } from "@/lib/actions/profile";
import { SPELLING_PREFERENCES, type SpellingPreference } from "@/lib/options";
import { cn } from "@/lib/utils";
import { Text } from "@/components/ui/text";
import { HUES, hueVars } from "@/components/ui/hue";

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
  hue,
  compact = false,
}: {
  defaultValue?: SpellingPreference | null;
  errors?: string[];
  // The step's hue on sign-up (see AccountSteps); blue otherwise.
  hue?: string;
  // Just the two cards — their example words show the difference — so the
  // sign-up step fits a phone screen.
  compact?: boolean;
}) {
  const t = useTranslations();
  const [value, setValue] = useState(defaultValue ?? null);

  return (
    <fieldset
      className={compact ? "flex flex-col gap-1.5" : "flex flex-col gap-2"}
      aria-invalid={errors && errors.length > 0}
    >
      <legend
        className={cn(
          "font-nunito text-sm font-extrabold text-sumi",
          compact ? "mb-0.5 sm:mb-1" : "mb-1",
        )}
      >
        {t("spelling_prompt.title", "UK or US spelling?")}
      </legend>
      {!compact && <SpellingExplanation />}
      <input type="hidden" name="spellingPreference" value={value ?? ""} />
      <div className={compact ? undefined : "mt-1"}>
        <SpellingChoice
          value={value}
          onPick={setValue}
          hue={hue}
          compact={compact}
        />
      </div>
      {!compact && (
        <Text variant="caption">
          {t(
            "spelling_prompt.change_later",
            "You can change this any time in Account settings.",
          )}
        </Text>
      )}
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
// Sticker cards, like the sign-up steps' choices (see ChoiceField): the
// picked one solid in `hue`, with a dark rim and hard offset shadow.
function SpellingChoice({
  value,
  onPick,
  disabled,
  hue = HUES.oceanBlue,
  compact = false,
}: {
  value: SpellingPreference | null;
  onPick: (preference: SpellingPreference) => void;
  disabled?: boolean;
  hue?: string;
  // Sized like the sign-up steps' other choices (ChoiceField's chips):
  // always side by side, with two example words rather than four.
  compact?: boolean;
}) {
  const t = useTranslations();
  const titles: Record<SpellingPreference, string> = {
    uk: t("spelling_preference.uk_title", "UK spelling"),
    us: t("spelling_preference.us_title", "US spelling"),
  };

  return (
    <div
      className={cn(
        "grid",
        compact
          ? "grid-cols-2 gap-1.5 sm:gap-2"
          : "grid-cols-1 gap-2 min-[380px]:grid-cols-2",
      )}
      role="radiogroup"
      style={hueVars(hue)}
    >
      {SPELLING_PREFERENCES.map((preference) => (
        <button
          key={preference}
          type="button"
          role="radio"
          aria-checked={value === preference}
          disabled={disabled}
          onClick={() => onPick(preference)}
          className={cn(
            "flex cursor-pointer flex-col items-start gap-0.5 border-2 text-left transition disabled:opacity-60",
            compact ? "rounded-xl px-2.5 py-1" : "rounded-2xl px-3 py-2",
            value === preference
              ? "border-(--sticker-ink) bg-(--sticker) shadow-[2px_3px_0_0_var(--sticker-ink)]"
              : "border-(--sticker-line) bg-raised hover:-translate-y-0.5 hover:bg-(--sticker-wash)",
          )}
        >
          <span
            className={cn(
              "font-nunito font-extrabold",
              compact ? "text-xs" : "text-sm",
              value === preference ? "text-white" : "text-sumi",
            )}
          >
            {titles[preference]}
          </span>
          <span
            className={cn(
              "font-semibold",
              compact ? "text-[10px] leading-snug" : "text-xs",
              value === preference ? "text-white/85" : "text-sumi-soft",
            )}
          >
            {(compact
              ? EXAMPLES[preference].slice(0, 2)
              : EXAMPLES[preference]
            ).join(", ")}
          </span>
        </button>
      ))}
    </div>
  );
}

// Account settings: the same choice, changeable any time.
export function SpellingPreferenceSetting({
  initial,
}: {
  initial: SpellingPreference | null;
}) {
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
        <Text variant="small" tone="success">
          {t("spelling_preference.saved", "Saved.")}
        </Text>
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
        <Text
          variant="h1"
          as="h2"
          id="spelling-prompt-title"
          className="font-black text-balance"
        >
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
          {t(
            "spelling_prompt.change_later",
            "You can change this any time in Account settings.",
          )}
        </Text>
      </div>
    </div>
  );
}
