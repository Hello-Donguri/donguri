"use client";

import { useActionState } from "react";
import { importWords } from "@/lib/actions/admin-content";
import { SubmitButton } from "@/components/ui/submit-button";
import { WordImage } from "@/components/ui/word-image";
import { useTranslations } from "@/components/i18n/locale-provider";
import type { AdminWordSummary } from "@/lib/definitions";
import { Text } from "@/components/ui/text";

type ImportWordsFormProps = {
  targetLanguageDeckId: string;
  // `imageSrc` is precomputed server-side (via `wordImagePath`, which pulls
  // in the server-only bunny.net client) so this client component never has
  // to import that chain itself.
  words: (AdminWordSummary & { imageSrc: string })[];
};

export function ImportWordsForm({ targetLanguageDeckId, words }: ImportWordsFormProps) {
  const t = useTranslations();
  const [state, action, pending] = useActionState(importWords, undefined);

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="targetLanguageDeckId" value={targetLanguageDeckId} />

      <div className="flex flex-col gap-2">
        {words.map((word) => (
          <label
            key={word.id}
            className="flex items-center gap-3 rounded-lg border border-sumi/10 bg-washi p-3"
          >
            <input type="checkbox" name="wordIds" value={word.id} className="size-4" />
            <WordImage
              src={word.imageSrc}
              alt={word.term}
              className="h-10 w-10 rounded-md object-cover"
            />
            <span className="text-sm text-sumi">
              {word.term} — {word.translation}
            </span>
          </label>
        ))}
      </div>

      {state?.errors?.wordIds?.map((error) => (
        <Text variant="small" tone="danger" key={error}>
          {error}
        </Text>
      ))}
      {state?.message && <Text variant="small" tone="danger">{state.message}</Text>}

      <SubmitButton pending={pending} pendingText={t("admin_import_form.importing", "Importing…")}>
        {t("admin_import_form.submit", "Import selected words")}
      </SubmitButton>
    </form>
  );
}
