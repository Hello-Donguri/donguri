"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Wardrobe } from "@/components/donguri/wardrobe";
import { ShareButton } from "@/components/ui/share-button";
import { Button } from "@/components/ui/button";
import { PageTitle, PageSubtitle } from "@/components/ui/page-heading";
import { useTranslations } from "@/components/i18n/locale-provider";
import { Text } from "@/components/ui/text";

const CONFETTI_COLORS = ["#c0392b", "#3f8f5f", "#3d7dc4", "#e0a92e", "#b5548f"];

type ConfettiPiece = { id: number; x: number; rotate: number; delay: number; color: string };

function randomConfetti(count: number): ConfettiPiece[] {
  return Array.from({ length: count }, (_, index) => ({
    id: index,
    x: (Math.random() - 0.5) * 340,
    rotate: Math.random() * 360,
    delay: Math.random() * 0.3,
    color: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
  }));
}

// Randomness has to happen outside of render (component render must stay a
// pure function), so the burst starts empty and is generated once in an
// effect right after mount — imperceptible, since this only ever mounts
// client-side in response to a user finishing a quiz.
function useConfetti(count: number): ConfettiPiece[] {
  const [confetti, setConfetti] = useState<ConfettiPiece[]>([]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time random burst generated after mount, since render itself must stay pure (no Math.random there).
    setConfetti(randomConfetti(count));
  }, [count]);

  return confetti;
}

type LevelUpModalProps = {
  newLevel: number;
  onDone: () => void;
};

// A level-up: a burst of confetti, then the learner's wardrobe — to choose
// the clothing this level's picks allow (this level's items marked new) and
// dress their Donguri.
export function LevelUpModal({ newLevel, onDone }: LevelUpModalProps) {
  const t = useTranslations();
  const [phase, setPhase] = useState<"celebrate" | "choose">("celebrate");
  const confetti = useConfetti(18);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-sumi/60 p-4">
      <motion.div
        initial={{ scale: 0.7, opacity: 0, y: 30 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 20 }}
        // Never taller than the screen: on a short one the look picker
        // scrolls inside it, so Continue always stays in reach.
        className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-md flex-col overflow-hidden rounded-3xl bg-washi-soft p-6 text-center shadow-xl sm:p-8"
      >
        {phase === "celebrate" && (
          <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-center">
            {confetti.map((piece) => (
              <motion.span
                key={piece.id}
                initial={{ x: 0, y: -20, opacity: 1, rotate: 0 }}
                animate={{ x: piece.x, y: 220, opacity: 0, rotate: piece.rotate }}
                transition={{ duration: 1.4, delay: piece.delay, ease: "easeOut" }}
                className="absolute h-2.5 w-2.5 rounded-sm"
                style={{ backgroundColor: piece.color }}
              />
            ))}
          </div>
        )}

        {phase === "celebrate" ? (
          <>
            <motion.div
              initial={{ scale: 0, rotate: -20 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: "spring", stiffness: 300, damping: 14, delay: 0.15 }}
              className="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-ai text-4xl font-bold text-washi shadow-lg"
            >
              {newLevel}
            </motion.div>

            <PageTitle className="mt-5">{t("level_up.title", "Level up!")}</PageTitle>

            <PageSubtitle className="mt-2">
              {t(
                "level_up.reached_with_clothes",
                "You've reached Level {{level}} — choose new clothes for your Donguri.",
                { level: newLevel },
              )}
            </PageSubtitle>

            <Button
              size="lg"
              fullWidth
              onClick={() => setPhase("choose")}
              className="mt-7 shadow-sm hover:-translate-y-0.5 hover:shadow-md"
            >
              {t("level_up.choose_look", "Choose your look")}
            </Button>
          </>
        ) : (
          <>
            <Text variant="h2" as="h1" className="font-semibold">
              {t("level_up.pick_a_look", "Pick a look")}
            </Text>

            {/* Padded (and pulled back out by the same) so the "new" tags
                poking above each tile aren't clipped by the scroll edge. */}
            <div className="-mx-2 mt-4 min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pt-2 pb-1 text-left">
              <Wardrobe highlightLevel={newLevel} />
            </div>

            <div className="mt-6 flex shrink-0 flex-col gap-3">
              <ShareButton
                title={t("level_up.share_title", "Donguri")}
                text={t("level_up.share_text", "I just reached Level {{level}} in Donguri! 🌰", {
                  level: newLevel,
                })}
              />
              <Button
                size="lg"
                fullWidth
                onClick={onDone}
                className="shadow-sm hover:-translate-y-0.5 hover:shadow-md"
              >
                {t("common.continue", "Continue")}
              </Button>
            </div>
          </>
        )}
      </motion.div>
    </div>
  );
}
