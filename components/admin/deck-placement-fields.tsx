"use client";

import { SelectField } from "@/components/ui/select";
import { useTranslations } from "@/components/i18n/locale-provider";
import { DECK_LEVELS, deckLevelLabel, type DeckTier } from "@/lib/options";
import { Text } from "@/components/ui/text";

// Where a deck sits in the learners' deck library (its Explore tab): core
// or extra, and the levels it's listed under — any number of them. Shared
// by the new-deck and edit-deck forms.
export function DeckPlacementFields({
  targetLanguage,
  tier = "core",
  levels = [],
  errors,
}: {
  targetLanguage: string;
  tier?: DeckTier;
  levels?: number[];
  errors?: { tier?: string[]; levels?: string[] };
}) {
  const t = useTranslations();
  return (
    <>
      <SelectField
        label={t("admin_deck_placement.tier_label", "Type")}
        name="tier"
        defaultValue={tier}
        options={[
          { value: "core", label: t("admin_deck_placement.tier_core", "Core — a main deck for its level") },
          { value: "extra", label: t("admin_deck_placement.tier_extra", "Extra — optional, to explore more") },
        ]}
        errors={errors?.tier}
      />
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-medium text-sumi-soft">
          {t("admin_deck_placement.levels_label", "Levels")}
        </legend>
        <div className="flex flex-wrap gap-2">
          {DECK_LEVELS.map((value) => (
            <label
              key={value}
              className="cursor-pointer rounded-full border border-sumi/15 bg-washi px-3 py-1.5 text-sm text-sumi transition has-checked:border-matcha has-checked:bg-matcha has-checked:text-washi has-focus-visible:ring-2 has-focus-visible:ring-matcha-soft"
            >
              <input
                type="checkbox"
                name="levels"
                value={value}
                defaultChecked={levels.includes(value)}
                className="sr-only"
              />
              {deckLevelLabel(value, targetLanguage)}
            </label>
          ))}
        </div>
        <Text variant="caption">
          {t(
            "admin_deck_placement.levels_hint",
            "Tick every level it suits — it's listed under each. With none ticked it's listed under “Other”.",
          )}
        </Text>
        {errors?.levels?.map((error) => (
          <Text variant="small" tone="danger" key={error}>
            {error}
          </Text>
        ))}
      </fieldset>
    </>
  );
}
