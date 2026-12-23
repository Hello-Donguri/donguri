"use client";

import { useActionState } from "react";
import { updateName } from "@/lib/actions/profile";
import { TextField } from "@/components/ui/text-field";
import { STICKER_PILL } from "@/components/ui/sticker-card";
import { cn } from "@/lib/utils";
import { useTranslations } from "@/components/i18n/locale-provider";
import { Text } from "@/components/ui/text";

// In the sticker card it sits on — its save button takes that card's hue.
export function NameForm({
  firstName,
  lastName,
}: {
  firstName: string;
  lastName: string;
}) {
  const t = useTranslations();
  const [state, action, pending] = useActionState(updateName, undefined);

  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t("auth.first_name_label", "First name")}
          name="firstName"
          autoComplete="given-name"
          defaultValue={firstName}
          errors={state?.errors?.firstName}
        />
        <TextField
          label={t("auth.last_name_label", "Last name")}
          name="lastName"
          autoComplete="family-name"
          defaultValue={lastName}
          errors={state?.errors?.lastName}
        />
      </div>
      {state?.message && (
        <Text variant="small" tone={state.success ? "success" : "danger"}>
          {state.message}
        </Text>
      )}
      <button
        type="submit"
        disabled={pending}
        className={cn(
          STICKER_PILL,
          "cursor-pointer disabled:cursor-wait disabled:opacity-70",
        )}
      >
        {pending
          ? t("profile_form.saving", "Saving…")
          : t("profile_form.save_changes", "Save changes")}
      </button>
    </form>
  );
}
