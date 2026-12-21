"use client";

import {
  useActionState,
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bean,
  Briefcase,
  CircleHelp,
  Clapperboard,
  Crown,
  GraduationCap,
  Heart,
  House,
  Leaf,
  Moon,
  Plane,
  Sandwich,
  Shuffle,
  Smile,
  Sparkles,
  Sprout,
  Sun,
  Sunrise,
  Sunset,
  TreeDeciduous,
  Users,
} from "lucide-react";
import {
  checkAccountStep,
  completeOnboarding,
  signup,
} from "@/lib/actions/auth";
import { TextField } from "@/components/ui/text-field";
import { Button } from "@/components/ui/button";
import { UsernameField, UsernameHint } from "@/components/auth/username-field";
import { ChoiceField, type Choice } from "@/components/auth/choice-field";
import { SpellingPreferenceField } from "@/components/settings/spelling-preference-field";
import { useTranslations } from "@/components/i18n/locale-provider";
import { HUES, hueVars } from "@/components/ui/hue";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { translateAuthMessage } from "@/lib/i18n/auth-messages";
import type {
  LearningReason,
  NativeLanguage,
  SpellingPreference,
  StudyTime,
  ToeicLevel,
} from "@/lib/options";

type Mode = "signup" | "onboarding";
type Errors = Partial<Record<string, string[]>>;

const ICON = "h-4 w-4";

// Which step asks for each field — so an error from the final submit takes
// the learner back to the step it's on.
const STEP_FIELDS = [
  ["firstName", "lastName", "email", "username", "password"],
  ["learningReasons", "toeicLevel"],
  ["nativeLanguage", "studyTimes", "spellingPreference"],
];

// Each step's hue (components/ui/hue.ts): its number, its picked choices
// and its heading.
const STEP_HUES = [HUES.jadeGreen, HUES.oceanBlue, HUES.lavender];

export type AccountStepsDefaults = {
  firstName?: string;
  lastName?: string;
  // Already chosen (onboarding) — shown, not asked, since it can't change.
  username?: string | null;
  nativeLanguage?: NativeLanguage | null;
  spellingPreference?: SpellingPreference | null;
  learningReasons?: LearningReason[];
  toeicLevel?: ToeicLevel | null;
  studyTimes?: StudyTime[];
};

// Sign-up, and /onboarding for accounts that arrived another way (Google,
// LINE), in three short steps: the account (names, email, username,
// password — just names and username on onboarding), their goals (why
// they're learning, their TOEIC/CEFR level) and about them (native
// language, when they'd like to study, UK or US spelling). One form, so
// everything's submitted together at the end; each step is checked before
// the next shows — the first on the server too, so a taken username is
// caught while they're still on it. `beforeAccount` sits above the form
// while the first step shows (the Google / LINE buttons on sign-up).
export function AccountSteps({
  mode,
  defaults = {},
  beforeAccount,
}: {
  mode: Mode;
  defaults?: AccountStepsDefaults;
  beforeAccount?: ReactNode;
}) {
  const t = useTranslations();
  const [state, action, pending] = useActionState(
    mode === "signup" ? signup : completeOnboarding,
    undefined,
  );
  const [step, setStep] = useState(0);
  const [clientErrors, setClientErrors] = useState<Errors>({});
  const [checking, startChecking] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const stepRefs = useRef<(HTMLFieldSetElement | null)[]>([]);

  // An error back from the final submit: show it on the step it belongs to.
  const serverErrors: Errors = state?.errors ?? {};
  useEffect(() => {
    if (!state?.errors) return;
    const first = STEP_FIELDS.findIndex((fields) =>
      fields.some((field) => state.errors?.[field as never]),
    );
    // eslint-disable-next-line react-hooks/set-state-in-effect -- jumps back to the step a server error is on.
    if (first !== -1) setStep(first);
  }, [state]);

  // Moving between steps (not on first load): back to the top of the
  // card, focus on the step.
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) {
      moved.current = true;
      return;
    }
    stepRefs.current[step]?.focus({ preventScroll: true });
    formRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [step]);

  // Signed up, waiting on the confirmation email.
  if (state && "success" in state && state.success) {
    return (
      <div
        style={hueVars(HUES.jadeGreen)}
        className="rounded-3xl border-2 border-(--sticker-line) bg-(--sticker-wash) p-5 text-center shadow-[3px_4px_0_0_var(--sticker-line)]"
      >
        <span className="sticker mx-auto flex h-12 w-12 -rotate-6 items-center justify-center rounded-2xl">
          <Sparkles aria-hidden className="h-6 w-6" strokeWidth={2.5} />
        </span>
        <Text variant="small" tone="default" className="mt-3 font-medium">
          {translateAuthMessage(t, state.message ?? "")}
        </Text>
      </div>
    );
  }

  const errorsFor = (field: string) =>
    (clientErrors[field] ?? serverErrors[field])?.map((error) => translateAuthMessage(t, error));

  // The step's own checks: the browser's for typed fields (required,
  // email), and one of each set of choices picked.
  const checkStep = (index: number): boolean => {
    const fieldset = stepRefs.current[index];
    if (!fieldset || !formRef.current) return false;
    for (const element of Array.from(fieldset.elements)) {
      if (
        element instanceof HTMLInputElement &&
        element.type !== "radio" &&
        element.type !== "checkbox" &&
        element.type !== "hidden"
      ) {
        if (!element.reportValidity()) return false;
      }
    }
    const data = new FormData(formRef.current);
    const missing: Errors = {};
    for (const field of STEP_FIELDS[index]) {
      const input = fieldset.querySelector(`[name="${field}"]`);
      if (!input || index === 0) continue;
      if (!data.get(field))
        missing[field] = [
          field === "learningReasons" || field === "studyTimes"
            ? t("signup_steps.choose_some", "Choose at least one.")
            : t("signup_steps.choose_one", "Please choose one."),
        ];
    }
    setClientErrors(missing);
    return Object.keys(missing).length === 0;
  };

  const next = () => {
    if (!checkStep(step)) return;
    if (step === 0) {
      const data = new FormData(formRef.current!);
      const fields = Object.fromEntries(
        STEP_FIELDS[0].map((field) => [field, String(data.get(field) ?? "")]),
      );
      startChecking(async () => {
        const errors = await checkAccountStep(mode, fields);
        if (errors) {
          setClientErrors(errors);
          return;
        }
        setClientErrors({});
        setStep(1);
      });
      return;
    }
    setStep(step + 1);
  };

  const back = () => {
    setClientErrors({});
    setStep(step - 1);
  };

  const steps = [
    {
      title: t("signup_steps.account_title", "Your account"),
      body:
        mode === "signup"
          ? t(
              "signup_steps.account_body",
              "The basics, so your progress is saved.",
            )
          : t(
              "signup_steps.account_body_onboarding",
              "Your name and a username for the leaderboards.",
            ),
    },
    {
      title: t("signup_steps.goals_title", "Your goals"),
      body: t(
        "signup_steps.goals_body",
        "So we can point you to the right decks.",
      ),
    },
    {
      title: t("signup_steps.about_title", "About you"),
      body: t(
        "signup_steps.about_body",
        "A few last things to make lessons fit you.",
      ),
    },
  ];

  const reasons: Choice<LearningReason>[] = [
    {
      value: "friends",
      icon: <Users className={ICON} />,
      label: t("learning_reason.friends", "Make new friends"),
    },
    {
      value: "travel",
      icon: <Plane className={ICON} />,
      label: t("learning_reason.travel", "Travel"),
    },
    {
      value: "work",
      icon: <Briefcase className={ICON} />,
      label: t("learning_reason.work", "Work and business"),
    },
    {
      value: "study",
      icon: <GraduationCap className={ICON} />,
      label: t("learning_reason.study", "School or exams"),
    },
    {
      value: "living_abroad",
      icon: <House className={ICON} />,
      label: t("learning_reason.living_abroad", "Living abroad"),
    },
    {
      value: "culture",
      icon: <Clapperboard className={ICON} />,
      label: t("learning_reason.culture", "Films, music and games"),
    },
    {
      value: "family",
      icon: <Heart className={ICON} />,
      label: t("learning_reason.family", "Family or a partner"),
    },
    {
      value: "fun",
      icon: <Smile className={ICON} />,
      label: t("learning_reason.fun", "Just for fun"),
    },
    {
      value: "other",
      icon: <Sparkles className={ICON} />,
      label: t("learning_reason.other", "Something else"),
    },
  ];

  // ETS's TOEIC Listening & Reading cut scores for each CEFR level.
  const levels: Choice<ToeicLevel>[] = [
    {
      value: "a1",
      icon: <Bean className={ICON} />,
      label: t("toeic_level.a1", "Just starting"),
      hint: "TOEIC 0–220 · A1",
    },
    {
      value: "a2",
      icon: <Sprout className={ICON} />,
      label: t("toeic_level.a2", "Elementary"),
      hint: "TOEIC 225–545 · A2",
    },
    {
      value: "b1",
      icon: <Leaf className={ICON} />,
      label: t("toeic_level.b1", "Intermediate"),
      hint: "TOEIC 550–780 · B1",
    },
    {
      value: "b2",
      icon: <TreeDeciduous className={ICON} />,
      label: t("toeic_level.b2", "Upper intermediate"),
      hint: "TOEIC 785–940 · B2",
    },
    {
      value: "c1",
      icon: <Crown className={ICON} />,
      label: t("toeic_level.c1", "Advanced"),
      hint: "TOEIC 945–990 · C1",
    },
    {
      value: "not_sure",
      icon: <CircleHelp className={ICON} />,
      label: t("toeic_level.not_sure", "Not sure"),
      hint: t("toeic_level.not_sure_hint", "We'll help you find it"),
    },
  ];

  const languages: Choice<NativeLanguage>[] = [
    {
      value: "ja",
      icon: "あ",
      label: t("native_language.ja", "Japanese"),
    },
    { value: "en", icon: "A", label: t("native_language.en", "English") },
    { value: "other", icon: "…", label: t("native_language.other", "Other") },
  ];

  const times: Choice<StudyTime>[] = [
    {
      value: "morning",
      icon: <Sunrise className={ICON} />,
      label: t("study_time.morning", "Morning"),
    },
    {
      value: "lunchtime",
      icon: <Sandwich className={ICON} />,
      label: t("study_time.lunchtime", "Lunchtime"),
    },
    {
      value: "afternoon",
      icon: <Sun className={ICON} />,
      label: t("study_time.afternoon", "Afternoon"),
    },
    {
      value: "evening",
      icon: <Sunset className={ICON} />,
      label: t("study_time.evening", "Evening"),
    },
    {
      value: "late_night",
      icon: <Moon className={ICON} />,
      label: t("study_time.late_night", "Late night"),
    },
    {
      value: "varies",
      icon: <Shuffle className={ICON} />,
      label: t("study_time.varies", "It varies"),
    },
  ];

  const last = step === steps.length - 1;

  return (
    // `beforeAccount` outside the form — the Google / LINE buttons are
    // forms of their own, which can't nest.
    <div className="flex flex-col gap-2.5 sm:gap-5">
      {step === 0 && beforeAccount}
      <form
        ref={formRef}
        action={action}
        noValidate
        // Picking an answer clears that question's "choose one" error.
        onChange={(event) => {
          const target = event.target;
          if (!(target instanceof HTMLInputElement) || !clientErrors[target.name]) return;
          const { name } = target;
          setClientErrors((current) => {
            const rest = { ...current };
            delete rest[name];
            return rest;
          });
        }}
        onSubmit={(event) => {
          // Enter on an earlier step moves on rather than submitting.
          if (!last || !checkStep(step)) {
            event.preventDefault();
            if (!last) next();
          }
        }}
        className="flex scroll-mt-4 flex-col gap-3 sm:gap-5"
      >
        <StepTracker steps={steps.map((s) => s.title)} current={step} />

        {steps.map((info, index) => (
          <fieldset
            key={index}
            ref={(element) => {
              stepRefs.current[index] = element;
            }}
            hidden={index !== step}
            tabIndex={-1}
            style={hueVars(STEP_HUES[index])}
            className="flex min-w-0 flex-col gap-2.5 outline-none sm:gap-4"
          >
            {/* The tracker above already names the step — here just a
                line on what it's for, so the step fits a phone screen. */}
            <div>
              <Text variant="h2" as="h2" className="sr-only">
                {info.title}
              </Text>
              <Text
                variant="small"
                className="font-semibold text-(--sticker-ink) max-sm:hidden dark:text-(--sticker)"
              >
                {info.body}
              </Text>
            </div>

            {index === 0 && (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <TextField
                    compact
                    label={t("auth.first_name_label", "First name")}
                    name="firstName"
                    autoComplete="given-name"
                    placeholder="Yuki"
                    defaultValue={defaults.firstName}
                    errors={errorsFor("firstName")}
                  />
                  <TextField
                    compact
                    label={t("auth.last_name_label", "Last name")}
                    name="lastName"
                    autoComplete="family-name"
                    placeholder="Tanaka"
                    defaultValue={defaults.lastName}
                    errors={errorsFor("lastName")}
                  />
                </div>
                {mode === "signup" && (
                  <TextField
                    compact
                    label={t("auth.email_label", "Email")}
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    errors={errorsFor("email")}
                  />
                )}
                {defaults.username ? (
                  <Text variant="small">
                    {t("auth.username_label", "Username")}:{" "}
                    <span className="font-medium text-sumi">
                      @{defaults.username}
                    </span>
                  </Text>
                ) : (
                  // Side by side with the password on sign-up, the
                  // username's hint under both.
                  <div className="flex flex-col gap-1">
                    <div
                      className={cn(
                        "grid gap-2.5",
                        mode === "signup" && "grid-cols-2",
                      )}
                    >
                      <UsernameField
                        compact
                        hint={false}
                        errors={errorsFor("username")}
                      />
                      {mode === "signup" && (
                        <TextField
                          compact
                          label={t("auth.password_label", "Password")}
                          name="password"
                          type="password"
                          autoComplete="new-password"
                          placeholder={t(
                            "signup_steps.password_placeholder",
                            "8+ characters",
                          )}
                          errors={errorsFor("password")}
                        />
                      )}
                    </div>
                    <UsernameHint compact />
                  </div>
                )}
              </>
            )}

            {index === 1 && (
              <>
                <ChoiceField
                  name="learningReasons"
                  legend={t("learning_reason.label", "Why are you learning?")}
                  legendHint={t("learning_reason.pick_any", "Pick as many as you like")}
                  multiple
                  choices={reasons}
                  defaultValue={defaults.learningReasons}
                  errors={errorsFor("learningReasons")}
                  chips
                />
                <ChoiceField
                  name="toeicLevel"
                  legend={t(
                    "toeic_level.label",
                    "What's your English level now?",
                  )}
                  description={t(
                    "toeic_level.description",
                    "Your TOEIC score, or the CEFR level it matches.",
                  )}
                  choices={levels}
                  defaultValue={defaults.toeicLevel}
                  errors={errorsFor("toeicLevel")}
                  columns={2}
                />
              </>
            )}

            {index === 2 && (
              <>
                <ChoiceField
                  name="nativeLanguage"
                  legend={t("native_language.label", "Native language")}
                  choices={languages}
                  defaultValue={defaults.nativeLanguage}
                  errors={errorsFor("nativeLanguage")}
                  chips
                />
                <ChoiceField
                  name="studyTimes"
                  legendHint={t("study_time.pick_any", "Pick any")}
                  multiple
                  legend={t(
                    "study_time.label",
                    "When would you like to study?",
                  )}
                  choices={times}
                  defaultValue={defaults.studyTimes}
                  errors={errorsFor("studyTimes")}
                  chips
                />
                <SpellingPreferenceField
                  hue={HUES.lavender}
                  compact
                  // UK unless they've already chosen.
                  defaultValue={defaults.spellingPreference ?? "uk"}
                  errors={errorsFor("spellingPreference")}
                />
              </>
            )}
          </fieldset>
        ))}

        {state?.message && (
          <Text variant="small" tone="danger">
            {translateAuthMessage(t, state.message)}
          </Text>
        )}

        <div className="flex items-center gap-2">
          {step > 0 && (
            <Button
              type="button"
              variant="secondary"
              onClick={back}
              className="cursor-pointer px-4"
            >
              <ArrowLeft aria-hidden className="h-4 w-4" />
              {t("signup_steps.back", "Back")}
            </Button>
          )}
          {last ? (
            <Button
              // Keyed apart from Next, so the click that moves to this
              // step can never land on this button and submit the form.
              key="submit"
              type="submit"
              disabled={pending}
              className="flex-1 cursor-pointer"
            >
              {pending
                ? mode === "signup"
                  ? t("auth.creating_account", "Creating account…")
                  : t("onboarding.saving", "Saving…")
                : mode === "signup"
                  ? t("signup_steps.create_account", "Create my account")
                  : t("signup_steps.finish", "Start learning")}
            </Button>
          ) : (
            <Button
              key="next"
              type="button"
              onClick={next}
              disabled={checking}
              className="group flex-1 cursor-pointer disabled:cursor-wait"
            >
              {checking
                ? t("common.please_wait", "Please wait…")
                : t("signup_steps.next", "Next")}
              {!checking && (
                <ArrowRight
                  aria-hidden
                  className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                />
              )}
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}

// The three steps across the top: a numbered sticker each, in its hue —
// solid once reached, a light outline still to come — on one track behind
// them, from the first number's centre to the last's, filled up to the
// current step in its hue.
function StepTracker({ steps, current }: { steps: string[]; current: number }) {
  const t = useTranslations();
  return (
    <div className="relative">
      {/* The track runs from the first number's centre to the last's —
          each step takes an equal share, so those centres sit half a share
          in from the ends. A flex row as tall as a number box centres it on
          them without any offsets. */}
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 flex h-7 items-center"
        style={{
          paddingLeft: `${50 / steps.length}%`,
          paddingRight: `${50 / steps.length}%`,
        }}
      >
        <span className="block h-1 w-full overflow-hidden rounded-full bg-sumi/10">
          <span
            className="block h-full rounded-full bg-(--sticker) transition-[width] duration-300"
            style={{
              ...hueVars(STEP_HUES[current]),
              width: `${(current / (steps.length - 1)) * 100}%`,
            }}
          />
        </span>
      </div>
      <ol
        className="relative flex items-start"
        aria-label={t(
          "signup_steps.progress",
          "Step {{current}} of {{total}}",
          {
            current: current + 1,
            total: steps.length,
          },
        )}
      >
        {steps.map((title, index) => {
          const reached = index <= current;
          return (
            <li
              key={title}
              style={hueVars(STEP_HUES[index])}
              aria-current={index === current ? "step" : undefined}
              className="flex flex-1 flex-col items-center gap-1 text-center"
            >
              <span
                className={cn(
                  "relative z-10 flex h-7 w-7 items-center justify-center rounded-lg border-2 font-nunito text-sm font-black transition",
                  index % 2 ? "rotate-6" : "-rotate-6",
                  reached
                    ? "border-(--sticker-ink) bg-(--sticker) text-white shadow-[2px_3px_0_0_var(--sticker-ink)]"
                    : "border-(--sticker-line) bg-raised text-(--sticker-ink) dark:text-(--sticker)",
                  index === current && "scale-110",
                )}
              >
                {index + 1}
              </span>
              <span
                className={cn(
                  "font-nunito text-[10px] leading-tight font-extrabold sm:text-[11px]",
                  index === current ? "text-sumi" : "text-sumi-soft",
                )}
              >
                {title}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
