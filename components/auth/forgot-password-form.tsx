"use client";

import { useActionState } from "react";
import { forgotPassword } from "@/lib/actions/auth";
import { TextField } from "@/components/ui/text-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { useTranslations } from "@/components/i18n/locale-provider";
import { Text } from "@/components/ui/text";

export function ForgotPasswordForm() {
  const t = useTranslations();
  const [state, action, pending] = useActionState(forgotPassword, undefined);

  if (state?.success) {
    return (
      <Text variant="small" tone="default">
        {state.message}
      </Text>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-4">
      <TextField
        label={t("auth.email_label", "Email")}
        name="email"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        errors={state?.errors?.email}
      />
      {state?.message && (
        <Text variant="small" tone="danger">
          {state.message}
        </Text>
      )}
      <SubmitButton
        pending={pending}
        pendingText={t("auth.sending", "Sending…")}
      >
        {t("auth.send_reset_link", "Send reset link")}
      </SubmitButton>
    </form>
  );
}
