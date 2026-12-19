"use client";

import { useActionState } from "react";
import { signup } from "@/lib/actions/auth";
import { TextField } from "@/components/ui/text-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { UsernameField } from "@/components/auth/username-field";
import { NativeLanguageField } from "@/components/settings/native-language-field";
import { SpellingPreferenceField } from "@/components/settings/spelling-preference-field";
import { LearningReasonField } from "@/components/settings/learning-reason-field";
import { useTranslations } from "@/components/i18n/locale-provider";
import { Text } from "@/components/ui/text";

export function SignupForm() {
  const t = useTranslations();
  const [state, action, pending] = useActionState(signup, undefined);

  if (state?.message && !state.errors) {
    return <Text variant="small" tone="default">{state.message}</Text>;
  }

  return (
    <form action={action} className="flex flex-col gap-4">
      <TextField
        label={t("auth.first_name_label", "First name")}
        name="firstName"
        autoComplete="given-name"
        placeholder="Yuki"
        errors={state?.errors?.firstName}
      />
      <TextField
        label={t("auth.last_name_label", "Last name")}
        name="lastName"
        autoComplete="family-name"
        placeholder="Tanaka"
        errors={state?.errors?.lastName}
      />
      <UsernameField errors={state?.errors?.username} />
      <NativeLanguageField errors={state?.errors?.nativeLanguage} />
      <SpellingPreferenceField errors={state?.errors?.spellingPreference} />
      <LearningReasonField errors={state?.errors?.learningReason} />
      <TextField
        label={t("auth.email_label", "Email")}
        name="email"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        errors={state?.errors?.email}
      />
      <TextField
        label={t("auth.password_label", "Password")}
        name="password"
        type="password"
        autoComplete="new-password"
        placeholder={t("auth.password_placeholder", "At least 8 characters")}
        errors={state?.errors?.password}
      />
      <SubmitButton pending={pending} pendingText={t("auth.creating_account", "Creating account…")}>
        {t("auth.sign_up_button", "Sign up")}
      </SubmitButton>
    </form>
  );
}
