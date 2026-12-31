"use client";

import { useCallback, useState, useTransition } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { follow, type FollowState } from "@/lib/actions/friends";
import { UserSearch } from "@/components/social/user-search";
import { toast } from "@/components/ui/toast";
import { announceFollows, useFollowsChanged } from "@/components/social/follow-events";
import { LeaderboardList } from "@/components/leaderboard/leaderboard-row";
import { useLocale, useTranslations } from "@/components/i18n/locale-provider";
import { loadPrefectureLeaderboard } from "@/lib/actions/leaderboard";
import { PREFECTURES, type Prefecture } from "@/lib/options";
import { prefectureName } from "@/lib/prefectures";
import type { LeaderboardEntry } from "@/lib/definitions";
import { Trophy } from "lucide-react";
import { HUES, hueVars } from "@/components/ui/hue";
import { PANEL_CLASS, SectionHeading } from "@/components/ui/page-heading";

type TabKey = "top" | "friends" | "prefecture";

const slideVariants = {
  enter: (direction: number) => ({ x: direction > 0 ? 24 : -24, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (direction: number) => ({ x: direction > 0 ? -24 : 24, opacity: 0 }),
};

// The course page's leaderboards: this week's top 10, each with a quick
// follow button, and the people you follow (Instagram-style — see
// lib/actions/friends.ts). Admins also get a third, the top 10 of any one
// prefecture (`prefectureBoard`, null for everyone else while it's tried
// out).
export function LeaderboardTabs({
  topEntries,
  initialFriends,
  prefectureBoard = null,
}: {
  topEntries: LeaderboardEntry[];
  initialFriends: LeaderboardEntry[];
  prefectureBoard?: { prefecture: Prefecture; entries: LeaderboardEntry[] } | null;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const [prefecture, setPrefecture] = useState<Prefecture>(prefectureBoard?.prefecture ?? "tokyo");
  const [prefectureEntries, setPrefectureEntries] = useState(prefectureBoard?.entries ?? []);
  const [loadingPrefecture, startLoadingPrefecture] = useTransition();

  const pickPrefecture = (next: Prefecture) => {
    setPrefecture(next);
    startLoadingPrefecture(async () => {
      try {
        setPrefectureEntries(await loadPrefectureLeaderboard(next));
      } catch {
        toast({ title: t("leaderboard.prefecture_failed", "Couldn't load that prefecture."), tone: "error" });
      }
    });
  };
  const [activeTab, setActiveTab] = useState<TabKey>("top");
  const [direction, setDirection] = useState(0);

  const [friends, setFriends] = useState(initialFriends);


  // The friends list always includes the viewer (see getFriendsLeaderboard).
  const selfTotalXp = friends.find((entry) => entry.isSelf)?.xp ?? null;

  const tabs: { key: TabKey; label: string }[] = [
    { key: "top", label: t("leaderboard.top_10", "Top 10") },
    { key: "friends", label: t("leaderboard.following", "Following") },
    ...(prefectureBoard ? [{ key: "prefecture" as const, label: t("leaderboard.prefecture", "Prefecture") }] : []),
  ];

  function switchTo(tab: TabKey) {
    if (tab === activeTab) return;
    const index = (key: TabKey) => tabs.findIndex((entry) => entry.key === key);
    setDirection(index(tab) > index(activeTab) ? 1 : -1);
    setActiveTab(tab);
  }

  // Everyone you follow, so the top 10 shows a tick instead of a +. A
  // quick follow adds them straight away and takes it back if it fails.
  const [quickFollowed, setQuickFollowed] = useState<Set<string>>(() => new Set());

  // A follow or unfollow anywhere (a profile, the followers list, a quick
  // follow here) brings the server's list, which replaces the quick ones.
  useFollowsChanged(
    useCallback((state: FollowState) => {
      setFriends(state.friends);
      setQuickFollowed(new Set());
    }, []),
  );
  const followingIds = new Set([
    ...friends.filter((entry) => !entry.isSelf).map((entry) => entry.id),
    ...quickFollowed,
  ]);

  async function handleQuickFollow(id: string) {
    setQuickFollowed((current) => new Set(current).add(id));
    const result = await follow(id);
    if ("error" in result) {
      setQuickFollowed((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
      toast({ title: result.error, tone: "error" });
      return;
    }
    announceFollows(result);
  }

  return (
    <section className={`flex flex-col p-4 sm:p-5 ${PANEL_CLASS}`}>
      <SectionHeading icon={Trophy} hue={HUES.goldenOchre} className="mb-4">
        {t("leaderboard.title", "Leaderboard")}
      </SectionHeading>

      {/* Find people to follow — above both tabs, so it's always there. */}
      <div className="mb-3">
        <UserSearch />
      </div>

      {/* The tabs, like the home page's level picker: the chosen one a
          gold sticker, the other on a light wash of the same hue. */}
      <div
        style={hueVars(HUES.goldenOchre)}
        className="relative flex rounded-full border-2 border-(--sticker-line) bg-(--sticker-wash) p-1"
      >
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => switchTo(tab.key)}
            className={`relative flex-1 cursor-pointer rounded-full ${tabs.length > 2 ? "px-2" : "px-4"} py-2 font-nunito text-sm font-black transition-colors ${
              activeTab === tab.key
                ? "text-white"
                : "text-(--sticker-ink) hover:bg-(--sticker-band) dark:text-(--sticker)"
            }`}
          >
            {activeTab === tab.key && (
              <motion.span
                layoutId="leaderboard-tab-pill"
                className="sticker absolute inset-0 rounded-full"
                transition={{ type: "spring", stiffness: 400, damping: 32 }}
              />
            )}
            <span className="relative">{tab.label}</span>
          </button>
        ))}
      </div>

      <div className="relative mt-4 overflow-hidden">
        <AnimatePresence mode="wait" initial={false} custom={direction}>
          {activeTab === "top" ? (
            <motion.div
              key="top"
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.2, ease: "easeInOut" }}
            >
              <LeaderboardList
                entries={topEntries}
                followingIds={followingIds}
                onFollow={handleQuickFollow}
                selfTotalXp={selfTotalXp}
                emptyMessage={t("leaderboard.no_xp_yet", "No one has earned XP yet.")}
              />
            </motion.div>
          ) : activeTab === "friends" ? (
            <motion.div
              key="friends"
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.2, ease: "easeInOut" }}
            >
              <LeaderboardList
                entries={friends}
                selfTotalXp={selfTotalXp}
                emptyMessage={t("leaderboard.no_following_yet", "Follow someone by username or email to compare XP.")}
              />
            </motion.div>
          ) : (
            <motion.div
              key="prefecture"
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.2, ease: "easeInOut" }}
            >
              {/* Admins only for now — said on the board, so it's clear
                  learners don't see it yet. */}
              <div className="mb-3 flex items-center gap-2">
                <select
                  aria-label={t("leaderboard.prefecture", "Prefecture")}
                  value={prefecture}
                  onChange={(event) => pickPrefecture(event.target.value as Prefecture)}
                  style={hueVars(HUES.goldenOchre)}
                  className="min-w-0 flex-1 cursor-pointer rounded-2xl border-2 border-(--sticker-line) bg-raised px-3 py-2 font-nunito text-sm font-extrabold text-sumi outline-none focus-visible:border-(--sticker)"
                >
                  {PREFECTURES.map((option) => (
                    <option key={option} value={option}>
                      {prefectureName(option, locale)}
                    </option>
                  ))}
                </select>
                <span className="shrink-0 rounded-full border-2 border-dashed border-card-border px-2 py-0.5 text-[10px] font-bold tracking-wide text-sumi-soft uppercase">
                  {t("leaderboard.admins_only", "Admins only")}
                </span>
              </div>
              <div className={loadingPrefecture ? "opacity-50 transition-opacity" : "transition-opacity"} aria-busy={loadingPrefecture}>
                <LeaderboardList
                  entries={prefectureEntries}
                  followingIds={followingIds}
                  onFollow={handleQuickFollow}
                  selfTotalXp={selfTotalXp}
                  emptyMessage={t("leaderboard.prefecture_empty", "No one from here has joined yet.")}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
