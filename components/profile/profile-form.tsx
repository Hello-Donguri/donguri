"use client";

import { useActionState } from "react";
import { updateProfile } from "@/lib/actions/profile";
import { TextareaField } from "@/components/ui/textarea";
import { SubmitButton } from "@/components/ui/submit-button";
import { useTranslations } from "@/components/i18n/locale-provider";
import { Text } from "@/components/ui/text";

type ProfileFormProps = {
  donguriConfigText: string;
};

// Name editing lives in account settings (components/settings/name-form).
export function ProfileForm({ donguriConfigText }: ProfileFormProps) {
  const t = useTranslations();
  const [state, action, pending] = useActionState(updateProfile, undefined);

  return (
    <form action={action} className="flex flex-col gap-4">
      <TextareaField
        label={t("profile_form.donguri_config", "Donguri configuration")}
        name="donguriConfig"
        placeholder="{}"
        rows={8}
        defaultValue={donguriConfigText}
        errors={state?.errors?.donguriConfig}
      />
      {state?.message && (
        <Text variant="small" tone={state.success ? "success" : "danger"}>{state.message}</Text>
      )}
      <SubmitButton pending={pending} pendingText={t("profile_form.saving", "Saving…")}>
        {t("profile_form.save_changes", "Save changes")}
      </SubmitButton>
    </form>
  );
}
