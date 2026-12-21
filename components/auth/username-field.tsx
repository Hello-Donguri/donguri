"use client";

import { TextField } from "@/components/ui/text-field";
import { useTranslations } from "@/components/i18n/locale-provider";
import { Text } from "@/components/ui/text";

// Shared by the sign-up form and /onboarding — the two places a username is
// chosen. The hint's "can't be changed" is enforced server-side (see
// completeOnboarding in lib/actions/auth.ts and section 39 of
// supabase/schema.sql).
export function UsernameField({
  errors,
  compact = false,
  hint = true,
}: {
  errors?: string[];
  compact?: boolean;
  // Off where the form shows UsernameHint itself (the sign-up steps, under
  // the username and password side by side).
  hint?: boolean;
}) {
  const t = useTranslations();

  return (
    <div className={compact ? "flex flex-col gap-1" : "flex flex-col gap-1.5"}>
      <TextField
        compact={compact}
        label={t("auth.username_label", "Username")}
        name="username"
        autoComplete="username"
        placeholder="yuki_t"
        errors={errors}
      />
      {hint && <UsernameHint compact={compact} />}
    </div>
  );
}

export function UsernameHint({ compact = false }: { compact?: boolean }) {
  const t = useTranslations();
  return (
    <Text variant={compact ? "micro" : "caption"}>
      {t(
        "auth.username_hint",
        "Shown on leaderboards. 3–20 letters, numbers or underscores — you can't change it later.",
      )}
    </Text>
  );
}
