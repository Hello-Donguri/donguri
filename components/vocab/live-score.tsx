"use client";

import { motion, useReducedMotion } from "framer-motion";
import { CircleCheck } from "lucide-react";
import { useTranslations } from "@/components/i18n/locale-provider";
import { HUES, hueVars } from "@/components/ui/hue";

// The running score during a review — "7 / 9 correct · 78%" — in a green
// sticker pill, with a muted percentage. Nothing until the first answer, then it fades in; after that
// it gives a small nudge each time it changes.
export function LiveScore({ correct, answered }: { correct: number; answered: number }) {
  const t = useTranslations();
  const reduceMotion = useReducedMotion();
  if (answered === 0) return null;

  const percent = Math.round((correct / answered) * 100);

  return (
    <motion.div
      // Mounts with the first answer, so this runs once: a fade (and a small
      // drift down, unless motion is reduced) into place.
      initial={{ opacity: 0, y: reduceMotion ? 0 : -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      aria-live="polite"
    >
      <motion.div
        // Re-keyed on every answer, so each one gets its own nudge — not on
        // the first, which the fade-in covers.
        key={answered}
        initial={reduceMotion || answered === 1 ? false : { scale: 0.94 }}
        animate={{ scale: 1 }}
        transition={{ type: "spring", stiffness: 420, damping: 22 }}
        style={hueVars(HUES.jadeGreen)}
        className="inline-flex items-center gap-2 rounded-full border-2 border-(--sticker-line) bg-(--sticker-wash) px-3 py-1 font-nunito text-sm font-extrabold text-sumi shadow-[2px_3px_0_0_var(--sticker-line)]"
      >
        <CircleCheck aria-hidden className="h-4 w-4 text-(--sticker-ink) dark:text-(--sticker)" strokeWidth={2.5} />
        <span className="tabular-nums">
          {t("live_score.correct", "{{correct}} / {{answered}} correct", { correct, answered })}
        </span>
        <span aria-hidden className="text-sumi-soft/50">
          ·
        </span>
        <span className="tabular-nums text-sumi-soft">{percent}%</span>
      </motion.div>
    </motion.div>
  );
}
