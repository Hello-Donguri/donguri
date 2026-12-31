"use server";

import { getPrefectureLeaderboard } from "@/lib/dal";
import { PREFECTURES, type LeaderboardEntry, type Prefecture } from "@/lib/definitions";

// The course page's prefecture leaderboard, for another prefecture picked
// from its dropdown — admins only (getPrefectureLeaderboard checks).
export async function loadPrefectureLeaderboard(prefecture: Prefecture): Promise<LeaderboardEntry[]> {
  if (!(PREFECTURES as readonly string[]).includes(prefecture)) {
    throw new Error("Unknown prefecture.");
  }
  return getPrefectureLeaderboard(prefecture);
}
