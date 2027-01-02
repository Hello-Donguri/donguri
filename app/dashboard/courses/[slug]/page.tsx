import type { Metadata } from "next";
import Link from "next/link";
import { cacheLife } from "next/cache";

import {
  getCourseDecks,
  getCourseTitle,
  getDailyActivityCounts,
  getDailyChallengeStatus,
  getEnrolledCourseCount,
  getWordListCounts,
  getLearningAllowance,
  getCourseStreak,
  getWeeklyStats,
  getLeaderboards,
  getPrefectureLeaderboard,
  getReviewQueueDebug,
  getReviewQueueSummary,
  getStarterStatus,
  requireProfile,
} from "@/lib/dal";
import { getTranslator } from "@/lib/i18n/server";
import { getCompletedLessons, getCourseLessons } from "@/lib/lessons";
import { lessonTitleFor } from "@/lib/lesson-types";
import { LessonDevTools } from "@/components/lessons/lesson-dev-tools";
import { LessonsStrip } from "@/components/lessons/lessons-strip";
import {
  ArrowLeft,
  BookMarked,
  Globe,
  Layers,
  Sparkles,
  Sun,
} from "lucide-react";
import { HUES } from "@/components/ui/hue";
import {
  TodayCardBody,
  todayCardClass,
  todayCardStyle,
} from "@/components/dashboard/today-card";
import { GuestLimitModal } from "@/components/access/guest-limit-modal";
import { StartChoiceModal } from "@/components/access/start-choice-modal";

import { ActivityOverviewCard } from "@/components/vocab/activity-overview-card";
import { Greeting } from "@/components/dashboard/greeting";
import { ProfileSnapshot } from "@/components/dashboard/profile-snapshot";
import { FollowCounts } from "@/components/social/follow-counts";
import { TodaySummary } from "@/components/dashboard/today-summary";
import {
  TODAY_TODO_ICONS,
  TodayTodo,
  type TodayTodoItem,
} from "@/components/dashboard/today-todo";
import { AppTour } from "@/components/tour/app-tour";
import { TourButton } from "@/components/tour/tour-button";
import { formatXp } from "@/lib/levels";
import { getLevelForXp, getOutfit } from "@/lib/avatar";
import { getCourseGreeting } from "@/lib/course-greetings";
import { LeaderboardTabs } from "@/components/leaderboard/leaderboard-tabs";
import { DeckCompleteCelebration } from "@/components/vocab/deck-complete-celebration";
import { BadgeCelebration } from "@/components/badges/badge-celebration";
import { LevelUpCelebration } from "@/components/donguri/level-up-celebration";
import {
  StreakCelebration,
  StreakDevTools,
} from "@/components/vocab/streak-celebration";
import { CourseBadges } from "@/components/badges/course-badges";
import { badgeShelf, startOfBadgeWeek } from "@/lib/badges";
import {
  BrowseDecksTrigger,
  FindDeckModal,
} from "@/components/vocab/find-deck-modal";
import { ResetProgressButton } from "@/components/vocab/reset-progress-button";
import { ReviewQueueDevPanel } from "@/components/vocab/review-queue-dev-panel";
import { DailyChallengeDevReset } from "@/components/vocab/daily-challenge-dev-reset";
import ReadingRabbit from "@/components/icons/ReadingRabbit";
import { FakeButton } from "@/components/ui/fake-button";
import { ReviewCard } from "@/components/vocab/review-card";
import { CountBadge } from "@/components/ui/count-badge";
import SleepingDuck from "@/components/icons/SleepingDuck";
import { WordShortcuts } from "@/components/vocab/word-shortcuts";
import { WorldShortcuts } from "@/components/world/world-shortcuts";
import { DevModeOnly } from "@/components/dashboard/dev-mode-only";
import { getRoomItemCount } from "@/lib/world";
import { PANEL_CLASS, SectionHeading } from "@/components/ui/page-heading";
import DuckOnThePhone from "@/components/icons/DuckOnPhone";
import { Text } from "@/components/ui/text";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  return {
    title: `${await getCourseTitle(slug)} — Donguri`,
  };
}

// Everything the page shows for this learner, in one private cache scope:
// the result lives only in this user's browser (never on the server), which
// is what lets a `<Link prefetch>` to this page carry the real content
// instead of the loading skeleton. `stale: 30` is the minimum that still
// counts for per-link prefetching; the session-completion actions in
// lib/actions/vocab.ts revalidate, which clears the client cache outright,
// so finishing a learn/test/review session never shows stale numbers here.
async function loadCourseHome(slug: string) {
  "use cache: private";
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });

  const [
    { course, decks, activeDeckIds },
    { currentStreak, longestStreak, activeToday },
    dailyActivity,
    leaderboards,
    reviewQueue,
    profile,
    weeklyStats,
    challengeStatus,
    enrolledCourseCount,
    allowance,
    wordCounts,
    starter,
    courseLessons,
    completedLessons,
  ] = await Promise.all([
    getCourseDecks(slug),
    getCourseStreak(slug),
    getDailyActivityCounts(slug),
    getLeaderboards(),
    getReviewQueueSummary(slug),
    requireProfile(),
    getWeeklyStats(slug),
    getDailyChallengeStatus(slug),
    getEnrolledCourseCount(),
    getLearningAllowance(),
    getWordListCounts(slug),
    getStarterStatus(slug),
    getCourseLessons(slug),
    getCompletedLessons(slug),
  ]);

  const isAdmin = profile.role === "admin";
  // The prefecture leaderboard is admin-only while it's tried out: their
  // own prefecture first (Tokyo if they haven't said).
  const boardPrefecture = profile.prefecture ?? "tokyo";
  const [reviewQueueDebug, badges, roomItemCount, prefectureEntries] =
    await Promise.all([
      isAdmin ? getReviewQueueDebug(slug) : null,
      // This course's badges plus the every-course ones.
      badgeShelf(profile.id, course.id),
      // The world map is admin-only while it's being built (see lib/world.ts).
      isAdmin ? getRoomItemCount() : 0,
      isAdmin ? getPrefectureLeaderboard(boardPrefecture) : null,
    ]);
  const badgeWeekStart = startOfBadgeWeek();

  return {
    course,
    decks,
    activeDeckIds,
    currentStreak,
    longestStreak,
    activeToday,
    dailyActivity,
    leaderboards,
    reviewQueue,
    profile,
    weeklyStats,
    challengeStatus,
    enrolledCourseCount,
    allowance,
    wordCounts,
    starter,
    courseLessons,
    completedLessons,
    roomItemCount,
    isAdmin,
    reviewQueueDebug,
    prefectureBoard: prefectureEntries
      ? { prefecture: boardPrefecture, entries: prefectureEntries }
      : null,
    badges,
    weeklyBadges: badges.earned.filter(
      (badge) => badge.awardedAt >= badgeWeekStart,
    ),
  };
}

export default async function CourseHomePage({ params }: PageProps) {
  const { slug } = await params;
  const [
    {
      course,
      decks,
      activeDeckIds,
      currentStreak,
      longestStreak,
      activeToday,
      dailyActivity,
      leaderboards,
      reviewQueue,
      profile,
      weeklyStats,
      challengeStatus,
      enrolledCourseCount,
      allowance,
      wordCounts,
      starter,
      courseLessons,
      completedLessons,
      roomItemCount,
      isAdmin,
      reviewQueueDebug,
      prefectureBoard,
      badges,
      weeklyBadges,
    },
    { t, locale },
    courseGreeting,
  ] = await Promise.all([
    loadCourseHome(slug),
    getTranslator(),
    getCourseGreeting(slug),
  ]);

  // Mirrors the learn queue: an active deck with any word not yet started —
  // or, for a guest, the starter words. No active decks at all counts as
  // nothing to learn too.
  const activeDeckSet = new Set(activeDeckIds);
  const hasNewWords = profile.is_guest
    ? starter.learnt < starter.words
    : decks.some(
        (deck) =>
          activeDeckSet.has(deck.id) && deck.learntWords < deck.totalWords,
      );
  // How many new words the next lesson brings — a lesson is 3, fewer once
  // the active decks (or a guest's starter words) are nearly done. Shown
  // as a count badge on the Learn card, like the review card's.
  const newWordsLeft = profile.is_guest
    ? starter.words - starter.learnt
    : decks
        .filter((deck) => activeDeckSet.has(deck.id))
        .reduce(
          (total, deck) =>
            total + Math.max(deck.totalWords - deck.learntWords, 0),
          0,
        );
  const lessonCount = hasNewWords ? Math.min(3, newWordsLeft) : 0;
  const noActiveDecks =
    !profile.is_guest && !decks.some((deck) => activeDeckSet.has(deck.id));

  // Just signed up after the starter words: asked how they'd like to carry
  // on until they've picked a deck (see StartChoiceModal). The welcome
  // tour waits meanwhile — then, if they didn't take it from there, it
  // asks whether they'd like it once they've learnt another round of
  // words. Everyone else (bar guests) gets it by itself, as before.
  const showStartChoice =
    !profile.is_guest && starter.done && !starter.decksChosen;
  const tourAutoStart =
    !profile.tour_seen &&
    !profile.is_guest &&
    (!starter.done ||
      (starter.decksChosen && wordCounts.learnt > starter.learnt));
  const challengesLeft = Math.max(
    challengeStatus.maxAttemptsPerDay - challengeStatus.attemptsToday,
    0,
  );

  // Free words all used up (see lib/access.ts): the Learn card is locked,
  // like the review and daily challenge cards — guests to sign up, free
  // accounts to membership.
  const learnLocked =
    allowance.remaining.total === 0 ||
    (allowance.remaining.vocab === 0 && allowance.remaining.grammar === 0);

  // Beside the greeting: the learner's Donguri and profile stats.

  const [outfit, level] = await Promise.all([
    getOutfit(profile.id),
    getLevelForXp(profile.xp),
  ]);
  // The activity chart's last day is today; its pills only once there's
  // something to show, so the card keeps no room for them otherwise.
  const todayActivity = dailyActivity.at(-1);
  const doneToday =
    !!todayActivity &&
    todayActivity.vocab +
      todayActivity.grammar +
      todayActivity.review +
      todayActivity.challenge >
      0;

  // Under the greeting: how far their streak has come, with the milestones
  // (day one, a week, a month) called out — and, when today's lesson is
  // still to do, a nudge to keep it going.
  const streakMessage =
    currentStreak === 0
      ? t("course_home.streak_none", "Let's start a new streak today! 🌱")
      : !activeToday
        ? t(
            "course_home.streak_keep",
            "{{count}}-day streak, learn today to keep it going!",
            {
              count: currentStreak,
            },
          )
        : currentStreak === 1
          ? t(
              "course_home.streak_day_one",
              "Day 1! Thanks for coming today! 🌱",
            )
          : currentStreak < 7
            ? t(
                "course_home.streak_days",
                "You've been learning for {{count}} days!",
                { count: currentStreak },
              )
            : currentStreak === 7
              ? t(
                  "course_home.streak_week",
                  "You made it to one week! Let's keep growing together!",
                )
              : currentStreak < 30
                ? t(
                    "course_home.streak_weeks",
                    "{{count}} days in a row — you're on a roll!",
                    {
                      count: currentStreak,
                    },
                  )
                : currentStreak === 30
                  ? t(
                      "course_home.streak_month",
                      "A whole month of learning! Your garden is thriving! 🌳",
                    )
                  : t(
                      "course_home.streak_long",
                      "{{count}} days in a row — truly unstoppable!",
                      {
                        count: currentStreak,
                      },
                    );

  // The Today cards take the home page's daily-routine hues (see
  // components/landing/hero.tsx): Learn green, Review raspberry (in
  // ReviewCard), the daily chat lavender.
  const learnCardStyle = todayCardStyle(HUES.jadeGreen);
  const learnPicture = <ReadingRabbit className="h-full w-full" />;
  const learnCardContent = (
    <TodayCardBody
      glyph="学"
      badge={<CountBadge count={lessonCount} />}
      label={t("course_home.learn_label", "Learn")}
      title={
        hasNewWords
          ? t("course_home.learn_title", "Learn new words")
          : noActiveDecks
            ? t("course_home.learn_no_decks_title", "Pick a deck to start")
            : t("course_home.learn_empty_title", "Ready for more?")
      }
      subtitle={
        hasNewWords
          ? t(
              "course_home.learn_subtitle_three",
              "Learn 3 new words or grammar patterns from your active decks.",
            )
          : noActiveDecks
            ? t(
                "course_home.learn_no_decks_subtitle",
                "You don't have any active decks yet. Browse decks and activate one to start learning new words.",
              )
            : t(
                "course_home.learn_empty_subtitle",
                "You've learnt every word in your active decks. Browse decks to find something new.",
              )
      }
      cta={
        <FakeButton>
          {hasNewWords
            ? t("course_home.learn_cta", "Learn 3 new words")
            : t("course_home.learn_browse_cta", "Browse decks")}
        </FakeButton>
      }
      picture={learnPicture}
    />
  );

  // The daily challenge is for members only (see lib/access.ts) — everyone
  // else sees it locked, pointing at sign-up (guests) or membership.
  const challengeLocked = profile.tier !== "member";
  const challengeLockedHref =
    profile.tier === "guest" ? "/signup" : "/dashboard/billing";
  const challengesDone = !challengeLocked && challengesLeft === 0;

  // Today's to-do (see TodayTodo): three words (or a lesson) learnt, the
  // review queue cleared, and the daily challenge done.
  const learntToday =
    (todayActivity?.vocab ?? 0) + (todayActivity?.grammar ?? 0);
  // The course's lessons (see LessonsStrip), and the first not yet
  // finished — the Today grid's "Next lesson".
  const lessonsHref = `/dashboard/courses/${slug}/lessons`;
  const nextLesson = courseLessons.find((lesson) => !lesson.completed) ?? null;
  const lessonHref = nextLesson ? `${lessonsHref}/${nextLesson.id}` : null;
  const todoItems: TodayTodoItem[] = [
    {
      key: "learn",
      icon: TODAY_TODO_ICONS.learn,
      hue: HUES.jadeGreen,
      label: t("today_todo.learn", "Learn 3 words or a lesson"),
      done: learntToday >= 3 || (todayActivity?.lesson ?? 0) > 0,
      href:
        hasNewWords && !learnLocked
          ? `/dashboard/courses/${slug}/learn`
          : lessonHref,
    },
    {
      key: "review",
      icon: TODAY_TODO_ICONS.review,
      hue: HUES.raspberry,
      label: t("today_todo.review", "Clear your reviews"),
      done: !profile.is_guest && reviewQueue.dueCount === 0,
      href: `/dashboard/courses/${slug}/review`,
      locked: profile.is_guest,
    },
    {
      key: "challenge",
      icon: TODAY_TODO_ICONS.challenge,
      hue: HUES.lavender,
      label: t("today_todo.challenge", "Do the daily challenge"),
      done:
        !challengeLocked &&
        ((todayActivity?.challenge ?? 0) > 0 ||
          challengeStatus.attemptsToday > 0),
      href: challengeLocked
        ? challengeLockedHref
        : `/dashboard/courses/${slug}/daily-challenge`,
      locked: challengeLocked,
    },
  ];
  const challengeCardStyle = todayCardStyle(HUES.lavender);
  const challengeCardContent = (
    <TodayCardBody
      // Beside the Next lesson card, making the Today cards a 2×2 grid.
      layout="tall"
      glyph="挑"
      locked={challengeLocked}
      badge={<CountBadge count={challengesLeft} />}
      label={t("course_home.challenge_label", "Daily Challenge")}
      title={
        challengeLocked
          ? t("course_home.challenge_locked_title", "Chat with Charles Duck")
          : challengesDone
            ? t("course_home.challenge_done_title", "All done for today")
            : t("course_home.challenge_chat_title", "Today's chat with Charles")
      }
      subtitle={
        challengesDone
          ? t(
              "course_home.challenge_done_chat_subtitle",
              "Charles will be back with a new chat tomorrow.",
            )
          : challengeLocked
            ? t(
                "course_home.challenge_locked_subtitle",
                "For members — use what you've learnt in a real chat.",
              )
            : undefined
      }
      cta={
        !challengesDone && (
          <FakeButton>
            {challengeLocked
              ? t("course_home.challenge_locked_cta", "Unlock")
              : t("course_home.challenge_cta", "Start challenge")}
          </FakeButton>
        )
      }
      // Charles is asleep once today's chat is done.
      picture={
        challengesDone ? (
          <SleepingDuck className="h-full w-full" />
        ) : (
          <DuckOnThePhone aria-hidden width="100%" height="100%" />
        )
      }
    />
  );

  return (
    <div className="flex flex-col gap-5">
      <DeckCompleteCelebration slug={slug} decks={decks} />
      {/* A guest who's learnt the starter words has to sign up (or log in)
          to carry on. */}
      {profile.tier === "guest" && learnLocked && <GuestLimitModal />}
      {showStartChoice && (
        <StartChoiceModal
          courseSlug={slug}
          firstDeckTitle={starter.firstDeckTitle}
        />
      )}
      {/* After the deck card in the DOM, so a badge earned alongside a
          finished deck is celebrated first, on top. */}
      <BadgeCelebration />
      {/* After badges in the DOM, so a level-up shows on top, first. */}
      <LevelUpCelebration />
      {/* Today's streak going up, if it hasn't been shown yet — over the
          others, since it goes by itself after a few seconds. */}
      <StreakCelebration courseSlug={slug} />
      {/* The welcome tour: by itself until it's been seen once (see
          tourAutoStart), then from the "Take the tour" link under the
          greeting. */}
      <AppTour
        autoStart={tourAutoStart}
        askFirst={starter.done}
        name={profile.first_name ?? ""}
        outfit={outfit}
        stats={[
          {
            key: "words",
            label: t("user_profile.words_learnt", "Words learnt"),
            value: wordCounts.learnt,
          },
          {
            key: "xp",
            label: t("user_profile.total_xp", "Total XP"),
            value: profile.xp,
          },
          { key: "level", label: t("tour.stat_level", "Level"), value: level },
          {
            key: "streak",
            label: t("tour.stat_streak", "Day streak"),
            value: currentStreak,
          },
        ]}
      />

      {/* The greeting and profile card, across the whole width, so the
          two columns below start level: today's learning beside the decks
          it comes from. */}
      <div>
        {/* In more than one course: the way back to the dashboard's course
            cards — styled like the review page's back link. */}
        {enrolledCourseCount > 1 && (
          <Link
            href="/dashboard"
            prefetch
            className="group inline-flex items-center gap-1.5 text-sm font-medium text-sumi-soft transition hover:text-sumi"
          >
            <ArrowLeft
              aria-hidden
              className="h-4 w-4 transition-transform group-hover:-translate-x-0.5"
            />
            {t("course_home.back_to_my_courses", "Back to my courses")}
          </Link>
        )}
        {/* Guests (see lib/access.ts) get straight to the cards — no
            greeting by name, and no badges to collect yet. */}
        {!profile.is_guest && (
          <Greeting
            firstName={profile.first_name ?? profile.email}
            greetings={courseGreeting.greetings}
            motivations={courseGreeting.motivations}
            subtitle={streakMessage}
            aside={
              <ProfileSnapshot
                follows={
                  <FollowCounts
                    initialCounts={leaderboards.followCounts}
                    size="sm"
                    plain
                    className="gap-x-5 px-1"
                  />
                }
                outfit={outfit}
                level={level}
                levelLabel={t("xp_counter.level", "Lv {{level}}", { level })}
                stats={[
                  {
                    key: "words",
                    label: t("user_profile.words_learnt", "Words learnt"),
                    value: String(wordCounts.learnt),
                  },
                  {
                    key: "streak",
                    label: t("user_profile.longest_streak", "Longest streak"),
                    value: String(longestStreak),
                  },
                  {
                    key: "xp",
                    label: t("user_profile.total_xp", "Total XP"),
                    value: formatXp(profile.xp),
                  },
                  {
                    key: "weekly",
                    label: t("user_profile.weekly_xp", "XP this week"),
                    value: formatXp(weeklyStats.xpEarned),
                  },
                ]}
                profileHref={
                  profile.username
                    ? `/user/${profile.username}`
                    : "/dashboard/profile"
                }
                profileLabel={t("course_home.view_profile", "View profile")}
                badges={
                  <CourseBadges
                    earned={badges.earned}
                    locked={badges.locked}
                    maxInRow={4}
                    className="h-full flex-col items-start justify-center"
                  />
                }
                today={
                  doneToday ? (
                    <TodaySummary
                      today={todayActivity}
                      t={t}
                      className="@xl/hero:flex-nowrap"
                    />
                  ) : undefined
                }
              />
            }
          >
            <TourButton label={t("tour.take_tour", "Take the tour")} />
            <TodayTodo items={todoItems} t={t} className="mt-3 max-w-xl" />
          </Greeting>
        )}

        {/* Dev mode's automatic reset — draws nothing. The manual reset is
            in the header's Admin menu. */}
        {isAdmin && (
          <DailyChallengeDevReset
            courseSlug={slug}
            attemptsToday={challengeStatus.attemptsToday}
          />
        )}

        {isAdmin && (
          <div className="mt-4">
            <StreakDevTools courseSlug={slug} />
          </div>
        )}

        {isAdmin && (
          <div className="mt-4">
            <LessonDevTools
              courseSlug={slug}
              lessons={completedLessons.map(({ id, title }) => ({ id, title }))}
            />
          </div>
        )}

        {isAdmin && reviewQueueDebug && (
          <div className="mt-4">
            <ReviewQueueDevPanel entries={reviewQueueDebug} />
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <main className="flex min-w-0 flex-col gap-5">
          {/* Primary learning actions */}
          <section className={`${PANEL_CLASS} p-4 sm:p-6`}>
            <SectionHeading icon={Sun} hue={HUES.tangerine} className="mb-4">
              {t("course_home.section_today", "Today")}
            </SectionHeading>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-5">
              {/* LEARN — turns into a browse-decks prompt once the active
                  decks have nothing new left (or none are active), and is
                  locked once the free words are used up. */}
              {/* Each card in a plain grid wrapper the welcome tour can
                  spotlight (see AppTour), whichever version is showing. */}
              <div data-tour="learn" className="grid">
                {learnLocked && profile.tier !== "guest" ? (
                  // A free account that's used its allowance: the card
                  // turns gold, with a Donguri Pro pitch in place of the
                  // lesson.
                  <Link
                    href="/dashboard/billing"
                    className={todayCardClass("live")}
                    style={todayCardStyle(HUES.goldenOchre)}
                  >
                    <TodayCardBody
                      glyph={
                        <Sparkles
                          aria-hidden
                          className="h-5 w-5"
                          strokeWidth={2.5}
                        />
                      }
                      label={t("course_home.learn_label", "Learn")}
                      title={t("course_home.pro_title", "Get Donguri Pro")}
                      subtitle={t(
                        "course_home.pro_body",
                        "Unlock thousands of words and decks with a Donguri Pro membership.",
                      )}
                      cta={
                        <FakeButton>
                          {t("course_home.pro_cta", "See membership")}
                        </FakeButton>
                      }
                      picture={learnPicture}
                    />
                  </Link>
                ) : learnLocked ? (
                  <Link
                    href="/signup"
                    className={todayCardClass("locked")}
                    style={learnCardStyle}
                  >
                    <TodayCardBody
                      glyph="学"
                      locked
                      label={t("course_home.learn_label", "Learn")}
                      title={t(
                        "course_home.learn_locked_guest_title",
                        "Sign up to learn more",
                      )}
                      subtitle={t(
                        "course_home.learn_locked_guest_subtitle",
                        "You've used your free words. Create a free account to keep them and unlock 40 words and 20 grammar points.",
                      )}
                      picture={learnPicture}
                    />
                  </Link>
                ) : hasNewWords ? (
                  <Link
                    href={`/dashboard/courses/${slug}/learn`}
                    className={todayCardClass("live")}
                    style={learnCardStyle}
                  >
                    {learnCardContent}
                  </Link>
                ) : (
                  <BrowseDecksTrigger
                    className={todayCardClass("live")}
                    style={learnCardStyle}
                  >
                    {learnCardContent}
                  </BrowseDecksTrigger>
                )}
              </div>

              {/* REVIEW */}
              {/* Live: the count goes up the moment each word comes due
                  (see ReviewCard). Re-keyed so a fresh server count resets it. */}
              <div data-tour="review" className="grid">
                <ReviewCard
                  key={`${reviewQueue.dueCount}:${reviewQueue.upcomingDue[0]?.getTime() ?? 0}`}
                  courseSlug={slug}
                  dueCount={reviewQueue.dueCount}
                  upcomingDue={reviewQueue.upcomingDue}
                  nextDueAt={reviewQueue.nextDueAt}
                  locked={profile.is_guest}
                />
              </div>

              {/* DAILY CHALLENGE */}
              <div data-tour="challenge" className="grid">
                {challengesDone ? (
                  <div
                    aria-disabled="true"
                    className={todayCardClass("idle")}
                    style={challengeCardStyle}
                  >
                    {challengeCardContent}
                  </div>
                ) : (
                  <Link
                    href={
                      challengeLocked
                        ? challengeLockedHref
                        : `/dashboard/courses/${slug}/daily-challenge`
                    }
                    // Guests see it clearly greyed out, like the review card.
                    className={todayCardClass(
                      profile.is_guest ? "locked" : "live",
                    )}
                    style={challengeCardStyle}
                  >
                    {challengeCardContent}
                  </Link>
                )}
              </div>

              {/* NEXT LESSON: the first of the course's lessons not yet
                  finished — only when there is one. */}
              {nextLesson ? (
                <div className="grid">
                  <Link
                    href={lessonHref ?? lessonsHref}
                    className={todayCardClass("live")}
                    style={todayCardStyle(HUES.oceanBlue)}
                  >
                    <TodayCardBody
                      glyph="課"
                      label={t("course_home.lesson_label", "Next lesson")}
                      title={lessonTitleFor(
                        nextLesson,
                        locale,
                        course.sourceLanguage,
                      )}
                      tag={
                        <span className="sticker inline-flex shrink-0 -rotate-2 items-center gap-1 rounded-full px-2.5 py-0.5 font-nunito text-xs font-black">
                          <Layers
                            aria-hidden
                            className="h-3 w-3"
                            strokeWidth={2.5}
                          />
                          {t("course_home.lesson_deeper", "Deeper topic")}
                        </span>
                      }
                      subtitle={t(
                        "course_home.lesson_subtitle_count",
                        "Lesson {{n}} of {{total}} · {{xp}} XP",
                        {
                          n: courseLessons.indexOf(nextLesson) + 1,
                          total: courseLessons.length,
                          xp: nextLesson.xpReward,
                        },
                      )}
                      cta={
                        <FakeButton>
                          {t("course_home.lesson_cta", "Start lesson")}
                        </FakeButton>
                      }
                      picture={
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src="/images/lesson-reader.svg"
                          alt=""
                          className="h-full w-full object-contain"
                        />
                      }
                    />
                  </Link>
                </div>
              ) : (
                // Nothing to do: every lesson is finished, or there
                // aren't any yet.
                <div className="grid">
                  <div
                    aria-disabled="true"
                    className={todayCardClass("idle")}
                    style={todayCardStyle(HUES.oceanBlue)}
                  >
                    <TodayCardBody
                      glyph="課"
                      label={t("course_home.lesson_label_empty", "Lessons")}
                      title={
                        courseLessons.length > 0
                          ? t(
                              "course_home.lesson_done_title",
                              "All lessons done",
                            )
                          : t(
                              "course_home.lesson_none_title",
                              "Lessons coming soon",
                            )
                      }
                      subtitle={t(
                        "course_home.lesson_explain",
                        "Lessons take a closer look at trickier topics, with explanations, examples and quick tests.",
                      )}
                      picture={
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src="/images/lesson-reader.svg"
                          alt=""
                          className="h-full w-full object-contain"
                        />
                      }
                    />
                  </div>
                </div>
              )}
            </div>
          </section>

          <LessonsStrip
            lessons={courseLessons}
            href={lessonsHref}
            locale={locale}
            sourceLanguage={course.sourceLanguage}
            t={t}
          />

          {/* Back into what's been learnt: flagged lessons and every learnt
              word, always shown, each opening its full list. */}
          <section className={`${PANEL_CLASS} p-4 sm:p-6`}>
            <SectionHeading
              icon={BookMarked}
              hue={HUES.lavender}
              className="mb-4"
            >
              {t("course_home.section_words", "Your words")}
            </SectionHeading>
            <WordShortcuts
              courseSlug={slug}
              flaggedCount={wordCounts.flagged}
              learntCount={wordCounts.learnt}
              t={t}
            />
          </section>

          {/* The world map and the room its souvenirs go in — admins in
              dev mode only while it's being built (see lib/world.ts). */}
          {isAdmin && (
            <DevModeOnly>
              <section className={`${PANEL_CLASS} p-4 sm:p-6`}>
                <SectionHeading
                  icon={Globe}
                  hue={HUES.jadeGreen}
                  className="mb-4"
                >
                  {t("course_home.section_world", "Your world")}
                </SectionHeading>
                <WorldShortcuts
                  courseSlug={slug}
                  itemCount={roomItemCount}
                  t={t}
                />
              </section>
            </DevModeOnly>
          )}

          <ActivityOverviewCard
            dailyActivity={dailyActivity}
            currentStreak={currentStreak}
            longestStreak={longestStreak}
            activeToday={activeToday}
            weeklyStats={weeklyStats}
            weeklyBadges={weeklyBadges}
            hasBadges={badges.earned.length + badges.locked.length > 0}
          />
        </main>

        <aside className="flex min-w-0 flex-col gap-5">
          <FindDeckModal
            slug={slug}
            decks={decks}
            activeDeckIds={activeDeckIds}
            targetLanguage={course.targetLanguage}
          />

          <div data-tour="leaderboard">
            <LeaderboardTabs
              topEntries={leaderboards.top}
              initialFriends={leaderboards.friends}
              prefectureBoard={prefectureBoard}
            />
          </div>
        </aside>
      </div>

      {/* Out of the way at the very bottom, and quiet: it wipes progress. */}
      <div className="flex flex-col gap-4 rounded-4xl border-2 border-dashed border-card-border p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <Text variant="title" as="h2">
            {t("course_home.start_over", "Start over")}
          </Text>

          <Text variant="small" className="mt-1">
            {t(
              "course_home.start_over_subtitle",
              "Clears course progress and streaks, plus your account XP and your Donguri's clothes.",
            )}
          </Text>
        </div>

        <ResetProgressButton courseId={course.id} />
      </div>
    </div>
  );
}
