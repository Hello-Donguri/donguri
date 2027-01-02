"use client";

import { useActionState, useEffect, useRef } from "react";
import { login } from "@/lib/actions/auth";
import { TextField } from "@/components/ui/text-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { useTranslations } from "@/components/i18n/locale-provider";
import { Text } from "@/components/ui/text";
import { translateAuthMessage } from "@/lib/i18n/auth-messages";
import { TextLink } from "@/components/ui/text-link";

export function LoginForm() {
  const t = useTranslations();
  const [state, action, pending] = useActionState(login, undefined);
  const formRef = useRef<HTMLFormElement>(null);

  // A failed try: the email stays (`defaultValue`, from what came back)
  // and the cursor goes to the password, ready for another go — or to the
  // email, if that's what was wrong.
  useEffect(() => {
    if (!state) return;
    const field = state.errors?.email ? "email" : "password";
    formRef.current?.querySelector<HTMLInputElement>(`input[name="${field}"]`)?.focus();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-4">
      <TextField
        label={t("auth.email_label", "Email")}
        name="email"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        defaultValue={state?.email}
        errors={state?.errors?.email}
      />
      <TextField
        label={t("auth.password_label", "Password")}
        name="password"
        type="password"
        autoComplete="current-password"
        placeholder="••••••••"
        errors={state?.errors?.password}
      />
      <div className="-mt-1 text-right text-sm">
        <TextLink href="/forgot-password">
          {t("auth.forgot_password_link", "Forgot password?")}
        </TextLink>
      </div>
      {state?.message && (
        <Text variant="small" tone="danger">
          {translateAuthMessage(t, state.message)}
        </Text>
      )}
      <SubmitButton
        pending={pending}
        pendingText={t("auth.logging_in", "Logging in…")}
      >
        {t("auth.log_in_button", "Log in")}
      </SubmitButton>
    </form>
  );
}
