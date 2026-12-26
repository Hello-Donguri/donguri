"use client";

import { Volume2 } from "lucide-react";
import { StickerCard } from "@/components/ui/sticker-card";
import { VisibilityToggle } from "@/components/ui/visibility-toggle";
import { HUES } from "@/components/ui/hue";
import { useTranslations } from "@/components/i18n/locale-provider";
import { setSoundEffects, useSoundEffects } from "@/lib/sound-preference";

// The settings page's switch for the app's sound effects (see
// lib/sound-preference.ts) — saved on this device.
export function SoundSetting() {
  const t = useTranslations();
  const on = useSoundEffects();

  return (
    <StickerCard
      hue={HUES.goldenOchre}
      icon={Volume2}
      title={t("settings_page.sound_title", "Sound effects")}
      description={t(
        "settings_page.sound_description",
        "The chimes for right and wrong answers, and Charles's quack. Recordings you tap to hear always play. Saved on this device.",
      )}
      aside={
        <VisibilityToggle
          active={on}
          toggleAction={async (next) => setSoundEffects(next)}
          label={t("settings_page.sound_title", "Sound effects")}
          plainLabel
          statusLabels={{ on: t("settings_page.sound_on", "On"), off: t("settings_page.sound_off", "Off") }}
        />
      }
    />
  );
}
