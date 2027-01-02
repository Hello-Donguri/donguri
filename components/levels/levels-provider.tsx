import type { ReactNode } from "react";
import { getLevelThresholds } from "@/lib/avatar";
import { LevelsContextProvider } from "@/components/levels/levels-context";

// Loads the levels (cached — see getAvatarLevels) for everything under it:
// the dashboard's header, XP counters and level-ups.
export async function LevelsProvider({ children }: { children: ReactNode }) {
  const thresholds = await getLevelThresholds();
  return <LevelsContextProvider thresholds={thresholds}>{children}</LevelsContextProvider>;
}
