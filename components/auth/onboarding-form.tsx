"use client";

import { useActionState } from "react";
import { completeOnboarding } from "@/lib/actions/auth";
import { TextField } from "@/components/ui/text-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { UsernameField } from "@/components/auth/username-field";
import { NativeLanguageField } from "@/components/settings/native-language-field";
import { SpellingPreferenceField } from "@/components/settings/spelling-preference-field";
import { LearningReasonField } from "@/components/settings/learning-reason-field";
import type { LearningReason, NativeLanguage, SpellingPreference } from "@/lib/definitions";
import { useTranslations } from "@/components/i18n/locale-provider";
import { Text } from "@/components/ui/text";

type OnboardingFormProps = {
  firstName: string;
  lastName: string;
  // Already chosen — shown for reference only, since it can't change.
  username: string | null;
  nativeLanguage: NativeLanguage | null;
  spellingPreference: SpellingPreference | null;
  learningReason: LearningReason | null;
};

export function OnboardingForm({
  firstName,
  lastName,
  username,
  nativeLanguage,
  spellingPreference,
  learningReason,
}: OnboardingFormProps) {
  const t = useTranslations();
  const [state, action, pending] = useActionState(completeOnboarding, undefined);

  return (
    <form action={action} className="flex flex-col gap-4">
      <TextField
        label={t("auth.first_name_label", "First name")}
        name="firstName"
        autoComplete="given-name"
        placeholder="Yuki"
        defaultValue={firstName}
        errors={state?.errors?.firstName}
      />
      <TextField
        label={t("auth.last_name_label", "Last name")}
        name="lastName"
        autoComplete="family-name"
        placeholder="Tanaka"
        defaultValue={lastName}
        errors={state?.errors?.lastName}
      />
      {username ? (
        <Text variant="small">
          {t("auth.username_label", "Username")}:{" "}
          <span className="font-medium text-sumi">@{username}</span>
        </Text>
      ) : (
        <UsernameField errors={state?.errors?.username} />
      )}
      <NativeLanguageField defaultValue={nativeLanguage} errors={state?.errors?.nativeLanguage} />
      <SpellingPreferenceField
        defaultValue={spellingPreference}
        errors={state?.errors?.spellingPreference}
      />
      <LearningReasonField defaultValue={learningReason} errors={state?.errors?.learningReason} />
      {state?.message && <Text variant="small" tone="danger">{state.message}</Text>}
      <SubmitButton pending={pending} pendingText={t("onboarding.saving", "Saving…")}>
        {t("onboarding.continue", "Continue")}
      </SubmitButton>
    </form>
  );
}
