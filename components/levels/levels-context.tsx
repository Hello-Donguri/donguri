"use client";

import { createContext, useContext, type ReactNode } from "react";
import { levelForXp, xpRangeForLevel } from "@/lib/levels";

// Each level's starting XP (level 1 first), from the avatar_levels table —
// handed down by LevelsProvider so browser components can turn XP into a
// level without a request of their own.
const LevelsContext = createContext<number[] | null>(null);

export function LevelsContextProvider({ thresholds, children }: { thresholds: number[]; children: ReactNode }) {
  return <LevelsContext.Provider value={thresholds}>{children}</LevelsContext.Provider>;
}

export function useLevelThresholds(): number[] {
  const thresholds = useContext(LevelsContext);
  if (!thresholds) throw new Error("useLevelThresholds must be used inside LevelsProvider.");
  return thresholds;
}

// The level for `xp`, and that level's XP range — see lib/levels.ts.
export function useLevel(xp: number): { level: number; min: number; max: number | null } {
  const thresholds = useLevelThresholds();
  const level = levelForXp(xp, thresholds);
  return { level, ...xpRangeForLevel(level, thresholds) };
}
