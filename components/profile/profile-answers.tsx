"use client";

import { useState, useTransition } from "react";
import {
  Check,
  Clock,
  Heart,
  Languages,
  MapPin,
  SpellCheck,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import type { Choice } from "@/components/auth/choice-field";
import { useOnboardingChoices } from "@/components/settings/onboarding-choices";
import { useLocale, useTranslations } from "@/components/i18n/locale-provider";
import { HUES } from "@/components/ui/hue";
import { StickerCard } from "@/components/ui/sticker-card";
import {
  setLearningReasons,
  setNativeLanguage,
  setPrefecture,
  setSpellingPreference,
  setStudyTimes,
  setToeicLevel,
} from "@/lib/actions/profile";
import type {
  LearningReason,
  NativeLanguage,
  Prefecture,
  SpellingPreference,
  StudyTime,
  ToeicLevel,
} from "@/lib/options";
import { PREFECTURES } from "@/lib/options";
import { prefectureName } from "@/lib/prefectures";
import { cn } from "@/lib/utils";

// One question from sign-up as a sticker card in its own hue: the
// question, and its answers as chips — the picked ones solid in the hue
// with a dark rim and hard offset shadow, like the sign-up steps'
// choices. Saved as soon as one's tapped; a question that takes several
// answers keeps at least one.
function AnswerCard<T extends string>({
  title,
  description,
  hint,
  icon,
  hue,
  choices,
  initial,
  multiple = false,
  columns,
  save,
  className,
}: {
  title: string;
  description: string;
  // Beside the title — e.g. "Pick as many as you like".
  hint?: string;
  icon: LucideIcon;
  hue: string;
  choices: Choice<T>[];
  initial: T[];
  multiple?: boolean;
  // Chips across on wider screens (two on a phone).
  columns: 2 | 3;
  save: (next: T[]) => Promise<void>;
  className?: string;
}) {
  const t = useTranslations();
  const [value, setValue] = useState<T[]>(initial);
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");

  const pick = (choice: T) => {
    const next = multiple
      ? value.includes(choice)
        ? value.filter((item) => item !== choice)
        : [...value, choice]
      : [choice];
    if (next.length === 0 || (!multiple && value[0] === choice)) return;
    const previous = value;
    setValue(next);
    setStatus("idle");
    startTransition(async () => {
      try {
        await save(next);
        setStatus("saved");
      } catch {
        setValue(previous);
        setStatus("error");
      }
    });
  };

  return (
    <StickerCard
      hue={hue}
      icon={icon}
      title={title}
      hint={hint}
      description={description}
      className={className}
      aside={
        <span aria-live="polite">
          {pending ? (
            <span className="text-xs font-semibold text-sumi-soft">
              {t("profile_page.saving", "Saving…")}
            </span>
          ) : status === "saved" ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-(--sticker-wash) px-2 py-0.5 text-xs font-bold text-(--sticker-ink) dark:text-(--sticker)">
              <Check aria-hidden className="h-3 w-3" strokeWidth={3} />
              {t("profile_page.saved", "Saved")}
            </span>
          ) : status === "error" ? (
            <span className="text-xs font-semibold text-shu">
              {t("profile_page.save_failed", "Couldn't save. Try again.")}
            </span>
          ) : null}
        </span>
      }
    >
      <div
        role={multiple ? "group" : "radiogroup"}
        aria-label={title}
        className={cn(
          "grid grid-cols-2 gap-2",
          columns === 3 && "sm:grid-cols-3",
        )}
      >
        {choices.map((choice, index) => {
          const on = value.includes(choice.value);
          return (
            <button
              key={choice.value}
              type="button"
              role={multiple ? undefined : "radio"}
              aria-pressed={multiple ? on : undefined}
              aria-checked={multiple ? undefined : on}
              disabled={pending}
              onClick={() => pick(choice.value)}
              className={cn(
                "group flex min-w-0 cursor-pointer items-center gap-2 rounded-2xl border-2 px-2 py-1.5 text-left transition disabled:cursor-wait focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--sticker)",
                on
                  ? "border-(--sticker-ink) bg-(--sticker) shadow-[2px_3px_0_0_var(--sticker-ink)]"
                  : "border-(--sticker-line) bg-raised hover:-translate-y-0.5 hover:bg-(--sticker-wash)",
              )}
            >
              {choice.icon && (
                <span
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 font-nunito text-[11px] font-black transition [&_svg]:h-4 [&_svg]:w-4",
                    on
                      ? "border-white/40 bg-white/20 text-white"
                      : cn(
                          "border-(--sticker-ink) bg-(--sticker) text-white shadow-[1px_2px_0_0_var(--sticker-ink)] group-hover:rotate-0",
                          index % 2 ? "rotate-6" : "-rotate-6",
                        ),
                  )}
                >
                  {choice.icon}
                </span>
              )}
              <span className="min-w-0">
                <span
                  className={cn(
                    "block font-nunito text-sm leading-tight font-extrabold",
                    on ? "text-white" : "text-sumi",
                  )}
                >
                  {choice.label}
                </span>
                {choice.hint && (
                  <span
                    className={cn(
                      "mt-0.5 block text-[11px] leading-snug font-semibold",
                      on ? "text-white/85" : "text-sumi-soft",
                    )}
                  >
                    {choice.hint}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </StickerCard>
  );
}

// The profile page's answers to everything sign-up asked about them —
// why they're learning, their level, when they study, their native
// language and which spelling they see — each changeable in place.
export function ProfileAnswers({
  reasons,
  level,
  times,
  language,
  spelling,
  prefecture,
}: {
  reasons: LearningReason[];
  level: ToeicLevel | null;
  times: StudyTime[];
  language: NativeLanguage | null;
  spelling: SpellingPreference | null;
  prefecture: Prefecture | null;
}) {
  const t = useTranslations();
  const choices = useOnboardingChoices();
  const pickAny = t("learning_reason.pick_any", "Pick as many as you like");

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <AnswerCard
        className="md:col-span-2"
        title={t("profile_page.reason_title", "Why you're learning")}
        description={t(
          "profile_page.reasons_description",
          "What brought you here. Change it whenever it changes.",
        )}
        hint={pickAny}
        icon={Heart}
        hue={HUES.raspberry}
        choices={choices.reasons}
        initial={reasons}
        multiple
        columns={3}
        save={setLearningReasons}
      />
      <AnswerCard
        title={t("profile_page.level_title", "Your English level")}
        description={t(
          "profile_page.level_description",
          "Where you'd put yourself. New courses start you on a deck at this level.",
        )}
        icon={TrendingUp}
        hue={HUES.jadeGreen}
        choices={choices.levels}
        initial={level ? [level] : []}
        columns={2}
        save={([next]) => setToeicLevel(next)}
      />
      <AnswerCard
        title={t("profile_page.times_title", "When you study")}
        description={t(
          "profile_page.times_description",
          "The times of day that suit you best.",
        )}
        hint={pickAny}
        icon={Clock}
        hue={HUES.tangerine}
        choices={choices.times}
        initial={times}
        multiple
        columns={2}
        save={setStudyTimes}
      />
      <NativeLanguageAnswer initial={language} />
      <SpellingAnswer initial={spelling} />
      <PrefectureAnswer initial={prefecture} className="md:col-span-2" />
    </div>
  );
}

// Their native language and which spelling they see — on the profile page
// with the rest of their answers, and on account settings.
export function NativeLanguageAnswer({
  initial,
  className,
}: {
  initial: NativeLanguage | null;
  className?: string;
}) {
  const t = useTranslations();
  const choices = useOnboardingChoices();
  return (
    <AnswerCard
      className={className}
      title={t("settings_page.native_language_title", "Native language")}
      description={t(
        "settings_page.native_language_description",
        "The language you grew up speaking.",
      )}
      icon={Languages}
      hue={HUES.oceanBlue}
      choices={choices.languages}
      initial={initial ? [initial] : []}
      columns={3}
      save={([next]) => setNativeLanguage(next)}
    />
  );
}

export function SpellingAnswer({
  initial,
  className,
}: {
  initial: SpellingPreference | null;
  className?: string;
}) {
  const t = useTranslations();
  const choices = useOnboardingChoices();
  return (
    <AnswerCard
      className={className}
      title={t("settings_page.spelling_title", "English spelling")}
      description={t(
        "profile_page.spelling_description",
        "Which spelling you see. Either is accepted when you type an answer.",
      )}
      icon={SpellCheck}
      hue={HUES.lavender}
      choices={choices.spellings}
      initial={initial ? [initial] : []}
      columns={2}
      save={([next]) => setSpellingPreference(next)}
    />
  );
}

// Where they live — 48 choices, so a dropdown rather than chips, saved as
// soon as one's picked.
export function PrefectureAnswer({
  initial,
  className,
}: {
  initial: Prefecture | null;
  className?: string;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const [value, setValue] = useState<Prefecture | "">(initial ?? "");
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");

  const pick = (next: Prefecture) => {
    const previous = value;
    setValue(next);
    setStatus("idle");
    startTransition(async () => {
      try {
        await setPrefecture(next);
        setStatus("saved");
      } catch {
        setValue(previous);
        setStatus("error");
      }
    });
  };

  return (
    <StickerCard
      hue={HUES.goldenOchre}
      icon={MapPin}
      title={t("profile_page.prefecture_title", "Where you live")}
      description={t("profile_page.prefecture_description", "The prefecture you live in.")}
      className={className}
      aside={
        <span aria-live="polite">
          {pending ? (
            <span className="text-xs font-semibold text-sumi-soft">{t("profile_page.saving", "Saving…")}</span>
          ) : status === "saved" ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-(--sticker-wash) px-2 py-0.5 text-xs font-bold text-(--sticker-ink) dark:text-(--sticker)">
              <Check aria-hidden className="h-3 w-3" strokeWidth={3} />
              {t("profile_page.saved", "Saved")}
            </span>
          ) : status === "error" ? (
            <span className="text-xs font-semibold text-shu">
              {t("profile_page.save_failed", "Couldn't save. Try again.")}
            </span>
          ) : null}
        </span>
      }
    >
      <select
        aria-label={t("profile_page.prefecture_title", "Where you live")}
        value={value}
        disabled={pending}
        onChange={(event) => pick(event.target.value as Prefecture)}
        className="w-full max-w-sm cursor-pointer rounded-2xl border-2 border-(--sticker-line) bg-raised px-3 py-2 font-nunito text-sm font-extrabold text-sumi outline-none transition focus-visible:border-(--sticker) disabled:cursor-wait"
      >
        <option value="" disabled>
          {t("prefecture.placeholder", "Choose your prefecture")}
        </option>
        {PREFECTURES.map((prefecture) => (
          <option key={prefecture} value={prefecture}>
            {prefectureName(prefecture, locale)}
          </option>
        ))}
      </select>
    </StickerCard>
  );
}
