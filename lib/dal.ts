import { GUEST_ITEM_LIMIT, accessTier, allowanceFor, withinAllowance, type Allowance } from "@/lib/access";
import { assignLessonSlugs } from "@/lib/lesson-slug";
import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { cacheLife } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import type {
  LessonCardQuestion,
  FollowCounts,
  FollowLists,
  FollowUser,
  AdminCategoryDetail,
  AdminCategorySummary,
  AdminCourseOption,
  AdminQuizQuestionSummary,
  AdminWordSummary,
  AvailableCourse,
  CourseSummary,
  DailyActivityCount,
  DailyChallengeStatus,
  EnrolledCourseSummary,
  FlaggedWord,
  LearntWord,
  CourseStreakInfo,
  WeeklyStats,
  LeaderboardEntry,
  LanguageDeckSummary,
  Profile,
  PublicProfile,
  QuizDirection,
  QuizOption,
  QuizQuestion,
  RecordingItem,
  ReviewQueueDebugEntry,
  ReviewQueueSummary,
  LinkedWordStatus,
  RevealWord,
  WordAudio,
  UserRole,
  WordCategoryOption,
  WordType,
} from "@/lib/definitions";
import {
  LEARNING_REASONS,
  NATIVE_LANGUAGES,
  SPELLING_PREFERENCES,
  TOEIC_LEVELS,
  STUDY_TIMES,
  PREFECTURES,
  type Prefecture,
  TOEIC_LEVEL_DECK_LEVEL,
  WORD_TYPES,
  parseCourseLevel,
  type LearningReason,
  type NativeLanguage,
  type SpellingPreference,
  type ToeicLevel,
  type StudyTime,
} from "@/lib/definitions";
import {
  addDays,
  applyDailyActivity,
  computeStreakFromActiveDays,
  MAX_STAGE,
  nextReviewAtForStage,
  SET_SIZE,
  stageInfo,
  startOfUTCDay,
  toUTCDateString,
} from "@/lib/srs";
import { deckCoverImagePath, wordAudio, wordImagePath } from "@/lib/images";
import { withInlineSvgs } from "@/lib/inline-svg";
import { imageUrl } from "@/lib/bunny";
import {
  findClozeMatchesByForm,
  findTermClozeMatches,
  findTranslationSpan,
  pickRandomClozeMatch,
  romanizeFromExamples,
  type ClozeMatch,
} from "@/lib/cloze";
import { blankInputs, inputAnswers, plainTerm, stripGrammarMarks } from "@/lib/grammar-marks";
import { extractStarMark } from "@/lib/star-mark";
import { keepGrammarInOrder, orderLearnCandidates } from "@/lib/learn-order";
import { isLatinTypeable } from "@/lib/language";
import { ReviewCardSchema } from "@/lib/lesson-schema";
import { playableQuestion } from "@/lib/lesson-types";
import { RELEASED_DECK, testDeckFilter } from "@/lib/deck-visibility";
import { levelForXp, type Outfit } from "@/lib/levels";
import { getLevelThresholds, getOutfits } from "@/lib/avatar";
import { usesUsSpelling, withPreferredSpelling } from "@/lib/spelling";
import {
  choiceSpec,
  formClozeSpec,
  markedClozeSpec,
  termClozeSpec,
  typedAnswerSpec,
  type AnswerSpec,
  type SpecWord,
} from "@/lib/answer-check";

// The daily challenge is one conversation a day (see
// lib/actions/conversation.ts, which allows one conversation per course per
// day).
export const MAX_DAILY_CHALLENGE_ATTEMPTS = 1;

// Admins have no daily cap, so they can keep testing the challenge.
export function hasDailyChallengeCap(profile: { role: string }): boolean {
  return profile.role !== "admin";
}

// A plain cookie read (no network round-trip to Supabase's auth server) —
// safe here specifically because proxy.ts already verifies the JWT's
// signature with `getClaims()` for every request this route tree is reached
// through, before any Server Component runs, and propagates any refreshed
// cookies onto the same request. Re-validating again here would just add a
// second sequential auth round-trip to every single navigation (this was
// previously the #1 source of navigation latency) for no extra security,
// since the token was already confirmed valid moments earlier in the same
// request. Do not use this pattern anywhere the proxy might not have run.
export const getSession = cache(async () => {
  const supabase = await createClient();

  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();

  if (error) {
    // Next.js prerendering a page in the background stops any fetch still
    // running when it finishes — here, Supabase refreshing an expired
    // token. Supabase hands that back as its own fetch error, keeping only
    // the message, and the prerender's output is thrown away anyway, so
    // it's nothing to log.
    if (!error.message.startsWith("During prerendering")) {
      console.error("Failed to retrieve Supabase session:", error);
    }
    return null;
  }

  return session?.user ?? null;
});

export const requireUser = cache(async () => {
  const user = await getSession();

  if (!user) {
    redirect("/login");
  }

  return user;
});

// Prisma connects using its own PostgreSQL role and does not carry the
// authenticated user's JWT. Supabase RLS therefore does not apply to
// Prisma queries.
//
// Always derive the profile ID from the verified Supabase user. Never
// accept a caller-provided user ID here.
export const getProfile = cache(async (): Promise<Profile | null> => {
  const user = await getSession();

  if (!user) {
    return null;
  }

  const profile = await prisma.profile.findUnique({
    where: {
      id: user.id,
    },
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      xp: true,
      donguriConfig: true,
      firstName: true,
      lastName: true,
      username: true,
      profileHidden: true,
      nativeLanguage: true,
      spellingPreference: true,
      learningReason: true,
      learningReasons: true,
      toeicLevel: true,
      studyTimes: true,
      prefecture: true,
      tourSeenAt: true,
      emailOvertaken: true,
      emailFollowed: true,
      isGuest: true,
      subscription: {
        select: {
          status: true,
          trialEnd: true,
          currentPeriodEnd: true,
          cancelAtPeriodEnd: true,
          trialUsed: true,
        },
      },
    },
  });

  if (!profile) {
    return null;
  }

  const tier = accessTier(profile.role, profile.isGuest, profile.subscription);

  return {
    id: profile.id,
    email: profile.email,
    full_name: profile.fullName,
    role: profile.role as UserRole,
    xp: profile.xp,
    donguriConfig: profile.donguriConfig,
    first_name: profile.firstName,
    last_name: profile.lastName,
    username: profile.username,
    profile_hidden: profile.profileHidden,
    native_language: isNativeLanguage(profile.nativeLanguage) ? profile.nativeLanguage : null,
    spelling_preference: isSpellingPreference(profile.spellingPreference)
      ? profile.spellingPreference
      : null,
    // Accounts from before several could be picked have just the one.
    learning_reasons: (profile.learningReasons.length > 0
      ? profile.learningReasons
      : [profile.learningReason]
    ).filter(isLearningReason),
    toeic_level: isToeicLevel(profile.toeicLevel) ? profile.toeicLevel : null,
    study_times: profile.studyTimes.filter(isStudyTime),
    prefecture: isPrefecture(profile.prefecture) ? profile.prefecture : null,
    tour_seen: profile.tourSeenAt !== null,
    email_overtaken: profile.emailOvertaken,
    email_followed: profile.emailFollowed,
    subscription: profile.subscription,
    is_guest: profile.isGuest,
    tier,
    hasAccess: tier === "member",
  };
});

export const requireProfile = cache(async (): Promise<Profile> => {
  const user = await requireUser();
  const profile = await getProfile();

  if (!profile) {
    // A guest's session can outlive the guest (merged into a real account,
    // or cleaned up) — start them afresh rather than asking a user who no
    // longer exists to fill in their details.
    if (user.is_anonymous) redirect("/auth/signout");

    console.error(`No Prisma profile exists for authenticated user ${user.id}`);

    redirect("/onboarding");
  }

  // OAuth sign-ups, and accounts from before usernames existed, haven't
  // been asked for these yet — see app/onboarding. Guests are never asked:
  // they give their details when they sign up.
  if (!profile.is_guest && !isProfileComplete(profile)) {
    redirect("/onboarding");
  }

  return profile;
});

function isLearningReason(value: string | null): value is LearningReason {
  return value !== null && (LEARNING_REASONS as readonly string[]).includes(value);
}

function isToeicLevel(value: string | null): value is ToeicLevel {
  return value !== null && (TOEIC_LEVELS as readonly string[]).includes(value);
}

function isStudyTime(value: string): value is StudyTime {
  return (STUDY_TIMES as readonly string[]).includes(value);
}

function isPrefecture(value: string | null): value is Prefecture {
  return value !== null && (PREFECTURES as readonly string[]).includes(value);
}

function isNativeLanguage(value: string | null): value is NativeLanguage {
  return (NATIVE_LANGUAGES as readonly (string | null)[]).includes(value);
}

function isSpellingPreference(value: string | null): value is SpellingPreference {
  return value !== null && (SPELLING_PREFERENCES as readonly string[]).includes(value);
}

export function isProfileComplete(
  profile: Pick<Profile, "username" | "first_name" | "last_name">,
): boolean {
  return Boolean(profile.username && profile.first_name && profile.last_name);
}

// For course content: any signed-in learner — guest, free or member (see
// lib/access.ts). What each tier may *learn* is capped separately, where
// new items are introduced (see getLearningAllowance); reviews and
// quizzes of what they've already learnt are open to everyone. Called from
// the data functions and server actions that serve course content (not
// just the pages), since those are reachable directly.
export const requireLearner = cache(async (): Promise<Profile> => {
  return requireProfile();
});

// Members-only features (the daily challenge): a member's profile, or a
// redirect — guests to sign up, free accounts to the membership page.
export const requireMember = cache(async (): Promise<Profile> => {
  const profile = await requireProfile();

  if (profile.tier === "guest") redirect("/signup");
  if (profile.tier !== "member") redirect("/dashboard/billing");

  return profile;
});

// Pages that only make sense with a real account (profile, settings,
// membership) — guests are sent to sign up instead.
export const requireRegisteredProfile = cache(async (): Promise<Profile> => {
  const profile = await requireProfile();

  if (profile.is_guest) redirect("/signup");

  return profile;
});

// How many more new words and grammar points the current user may learn
// (see lib/access.ts). Counts every item they've been taught, across all
// courses; skipped ("I know this") items aren't taught, so don't count.
export const getLearningAllowance = cache(async (): Promise<Allowance> => {
  const profile = await requireLearner();

  if (profile.tier === "member") {
    return allowanceFor("member", { vocab: 0, grammar: 0 });
  }

  const [vocab, grammar] = await Promise.all(
    (["vocab", "grammar"] as const).map((path) =>
      prisma.userWordProgress.count({
        where: { userId: profile.id, skipped: false, word: { path } },
      }),
    ),
  );

  return allowanceFor(profile.tier, { vocab, grammar });
});

export const requireAdminProfile = cache(async (): Promise<Profile> => {
  const profile = await requireProfile();

  if (profile.role !== "admin") {
    redirect("/dashboard");
  }

  return profile;
});

// How many active courses the user is enrolled in — just the count, for
// deciding whether to show a way back to the course list (see the course
// home's "My courses" breadcrumb) without loading every course's progress.
export const getEnrolledCourseCount = cache(async (): Promise<number> => {
  const user = await requireLearner();
  return prisma.courseEnrollment.count({
    where: { userId: user.id, unenrolledAt: null, course: { active: true } },
  });
});

export const getEnrolledCourses = cache(
  async (): Promise<EnrolledCourseSummary[]> => {
    const user = await requireLearner();

    const enrollments = await prisma.courseEnrollment.findMany({
      where: { userId: user.id, unenrolledAt: null, course: { active: true } },
      orderBy: { course: { position: "asc" } },
      include: {
        course: {
          include: {
            languageDecks: {
              where: { isStarter: false, isLessonItems: false, ...testDeckFilter(user) },
              select: {
                words: {
                  select: {
                    progress: {
                      where: { userId: user.id },
                      select: { status: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    // Shown streaks are recalculated from activity (see getCourseStreak),
    // not the enrollment's stored counter, which never lapses on its own.
    const streaks = await getCourseStreaks();

    return enrollments.map((enrollment) => {
      const { course } = enrollment;
      const totalWords = course.languageDecks.reduce(
        (sum, languageDeck) => sum + languageDeck.words.length,
        0,
      );
      const knownWords = course.languageDecks.reduce(
        (sum, languageDeck) =>
          sum +
          languageDeck.words.filter((word) =>
            word.progress.some((p) => p.status === "known"),
          ).length,
        0,
      );
      const languageDecksDone = course.languageDecks.filter(
        (languageDeck) =>
          languageDeck.words.length > 0 &&
          languageDeck.words.every((word) => word.progress.length > 0),
      ).length;

      return {
        id: course.id,
        slug: course.slug,
        title: course.title,
        description: course.description,
        targetLanguage: course.targetLanguage,
        sourceLanguage: course.sourceLanguage,
        currentStreak: streaks[course.slug] ?? 0,
        longestStreak: enrollment.longestStreak,
        totalWords,
        knownWords,
        totalLanguageDecks: course.languageDecks.length,
        languageDecksDone,
      };
    });
  },
);

export const getAdminCourses = cache(async (): Promise<AdminCourseOption[]> => {
  return prisma.course.findMany({
    orderBy: { position: "asc" },
    select: { id: true, slug: true, title: true, active: true },
  });
});

// Category (LanguageDeck) list for the admin content-management pages —
// includes every languageDeck regardless of active state, unlike
// `getCourseDecks`'s learner-facing active-only filter.
export const getAdminCategoryOverview = cache(
  async (
    courseSlug: string,
  ): Promise<{ course: CourseSummary; categories: AdminCategorySummary[] }> => {
    const course = await prisma.course.findUnique({
      where: { slug: courseSlug },
    });

    if (!course) {
      redirect("/dashboard/admin/courses");
    }

    const languageDecks = await prisma.languageDeck.findMany({
      where: { courseId: course.id, isLessonItems: false },
      orderBy: { position: "asc" },
      include: {
        words: {
          select: {
            path: true,
            imageKey: true,
            audioFemaleKey: true,
            audioMaleKey: true,
            examples: { select: { audioFemaleKey: true, audioMaleKey: true } },
          },
        },
      },
    });

    return {
      course: toCourseSummary(course),
      categories: languageDecks.map((languageDeck) => {
        const { words } = languageDeck;
        const vocabCount = words.filter((word) => word.path === "vocab").length;
        const grammarCount = words.length - vocabCount;

        return {
          id: languageDeck.id,
          title: languageDeck.title,
          vocabCount,
          grammarCount,
          position: languageDeck.position,
          active: languageDeck.active,
          tags: languageDeck.tags,
          isTest: languageDeck.isTest,
          isUpcoming: languageDeck.isUpcoming,
          isStarter: languageDeck.isStarter,
          subheading: languageDeck.subheading,
          coverImage: deckCoverImagePath(languageDeck),
          media: {
            total: words.length,
            svgImages: words.filter((word) => word.imageKey?.toLowerCase().endsWith(".svg")).length,
            femaleVoice: words.filter((word) => word.audioFemaleKey).length,
            maleVoice: words.filter((word) => word.audioMaleKey).length,
            sentences: words.reduce((count, word) => count + word.examples.length, 0),
            sentenceFemaleVoice: words.reduce(
              (count, word) => count + word.examples.filter((example) => example.audioFemaleKey).length,
              0,
            ),
            sentenceMaleVoice: words.reduce(
              (count, word) => count + word.examples.filter((example) => example.audioMaleKey).length,
              0,
            ),
          },
        };
      }),
    };
  },
);

// How the course page's duplicate check compares words: case, spacing,
// a leading "to " / "a " / "an " / "the " and end punctuation don't count,
// so "To run", "run" and "run!" are the same word.
function duplicateKey(term: string) {
  return term
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(to|a|an|the) (?=\S)/, "")
    .replace(/[.!?。！？、,]+$/, "")
    .trim();
}

export type DuplicateWordGroup = {
  term: string;
  sameDeck: boolean;
  words: {
    id: string;
    term: string;
    translation: string;
    active: boolean;
    deck: { id: string; title: string; active: boolean };
  }[];
};

// The course's vocab words that appear more than once in its live decks —
// in one deck or across decks — for the admin course page (see DuplicateWords).
// Groups come in the course's deck order; `sameDeck` when two
// copies share a deck.
export async function getCourseDuplicateWords(courseSlug: string): Promise<DuplicateWordGroup[]> {
  const words = await prisma.word.findMany({
    // Only the live decks — not test or upcoming decks (copies for trying things
    // out) or the starter deck (guests' first words, taken from the others).
    where: { path: "vocab", languageDeck: { course: { slug: courseSlug }, ...RELEASED_DECK, isStarter: false, isLessonItems: false } },
    orderBy: [{ languageDeck: { position: "asc" } }, { position: "asc" }],
    select: {
      id: true,
      term: true,
      translation: true,
      active: true,
      languageDeck: { select: { id: true, title: true, active: true } },
    },
  });

  // Words with the same term, compared loosely (see duplicateKey), are one
  // group. Only the term counts — not a word's US spelling, which can be a
  // different word altogether ("tin", US "can", isn't the verb "can").
  const groups = new Map<string, typeof words>();
  for (const word of words) {
    const key = duplicateKey(word.term);
    if (!key) continue;
    groups.set(key, [...(groups.get(key) ?? []), word]);
  }

  return [...groups.values()]
    .filter((group) => group.length > 1)
    .map((group) => ({
      term: group[0].term,
      sameDeck: new Set(group.map((word) => word.languageDeck.id)).size < group.length,
      words: group.map((word) => ({
        id: word.id,
        term: word.term,
        translation: word.translation,
        active: word.active,
        deck: word.languageDeck,
      })),
    }));
}

// What a recording window (see RecordDeckAudio) takes the recorder
// through: each vocab word, then its example sentences — always in the
// language being learnt (`term` is; an example's `en` side is when that's
// English, its `ja` side otherwise) — with the recordings each already has.
// Grammar points' own patterns aren't said aloud, but their example
// sentences are.
const RECORDING_WORD_SELECT = {
  id: true,
  path: true,
  term: true,
  translation: true,
  audioFemaleKey: true,
  audioMaleKey: true,
  recordingFlaggedAt: true,
  // Flagged as odd while recording (see setRecordingFlag) — left out until
  // they're sorted out.
  examples: {
    where: { recordingFlaggedAt: null },
    orderBy: { position: "asc" },
    select: { id: true, en: true, ja: true, audioFemaleKey: true, audioMaleKey: true },
  },
} as const;

type RecordingWordRow = {
  id: string;
  path: string;
  term: string;
  translation: string;
  audioFemaleKey: string | null;
  audioMaleKey: string | null;
  recordingFlaggedAt: Date | null;
  examples: { id: string; en: string; ja: string; audioFemaleKey: string | null; audioMaleKey: string | null }[];
};

async function toRecordingItems(words: RecordingWordRow[], targetLanguage: string): Promise<RecordingItem[]> {
  const englishIsTarget = targetLanguage === "en";
  const url = (key: string | null) => (key ? imageUrl(key) : null);

  // Who recorded what, by the recording's key.
  const keys = words.flatMap((word) => [
    word.audioFemaleKey,
    word.audioMaleKey,
    ...word.examples.flatMap((example) => [example.audioFemaleKey, example.audioMaleKey]),
  ]).filter((key): key is string => Boolean(key));
  const recorded = keys.length
    ? await prisma.recording.findMany({
        where: { audioKey: { in: keys }, recorderId: { not: null } },
        select: { audioKey: true, recorder: { select: { name: true } } },
      })
    : [];
  const recorderOf = new Map(recorded.map((row) => [row.audioKey, row.recorder?.name ?? null]));
  const by = (female: string | null, male: string | null) => ({
    female: (female && recorderOf.get(female)) ?? null,
    male: (male && recorderOf.get(male)) ?? null,
  });

  // As it's read out: the grammar marks ("&&&", "$$") and "**" highlight
  // taken off, so the reader sees just the sentence.
  const readable = (text: string) => extractStarMark(plainTerm(text)).text;

  return words.flatMap((word): RecordingItem[] => [
    ...(word.path === "vocab" && !word.recordingFlaggedAt
      ? [
          {
            target: "word" as const,
            id: word.id,
            text: readable(word.term),
            context: word.translation,
            exampleIndex: null,
            audio: { female: url(word.audioFemaleKey), male: url(word.audioMaleKey) },
            recordedBy: by(word.audioFemaleKey, word.audioMaleKey),
          },
        ]
      : []),
    ...word.examples.map((example, exampleIndex) => ({
      target: "example" as const,
      id: example.id,
      exampleIndex,
      text: readable(englishIsTarget ? example.en : example.ja),
      context: `${plainTerm(word.term)} — ${readable(englishIsTarget ? example.ja : example.en)}`,
      audio: { female: url(example.audioFemaleKey), male: url(example.audioMaleKey) },
      recordedBy: by(example.audioFemaleKey, example.audioMaleKey),
    })),
  ]).filter((item) => item.text.trim());
}

// One deck's, in deck order — for the admin deck page.
export const getDeckRecordingItems = cache(async (languageDeckId: string): Promise<RecordingItem[]> => {
  await requireAdminProfile();
  const deck = await prisma.languageDeck.findUnique({
    where: { id: languageDeckId },
    select: {
      course: { select: { targetLanguage: true } },
      words: { orderBy: { position: "asc" }, select: RECORDING_WORD_SELECT },
    },
  });
  if (!deck) return [];
  return toRecordingItems(deck.words, deck.course.targetLanguage);
});

// Every live and upcoming deck's in a course (not test decks) — for
// recording across the whole course at once from its admin page. The
// recording window shuffles them anyway.
export async function getCourseRecordingItems(courseSlug: string): Promise<RecordingItem[]> {
  await requireAdminProfile();
  const course = await prisma.course.findUnique({
    where: { slug: courseSlug },
    select: {
      targetLanguage: true,
      languageDecks: {
        where: { isTest: false },
        orderBy: { position: "asc" },
        select: { words: { orderBy: { position: "asc" }, select: RECORDING_WORD_SELECT } },
      },
    },
  });
  if (!course) return [];
  return toRecordingItems(
    course.languageDecks.flatMap((deck) => deck.words),
    course.targetLanguage,
  );
}

// Full word list for one category (LanguageDeck), unfiltered by `active` — used by
// the admin category-detail page and by the import flow's word-selection
// step (called with the *source* languageDeck's id there), both of which need to
// see and toggle inactive rows rather than have them silently excluded.
// Every word and example sentence flagged while recording (see
// setRecordingFlag), newest first, with where to find it — for the admin
// "Flagged for recording" page, or just one deck's for its admin page.
export type RecordingFlag = {
  target: "word" | "example";
  id: string;
  text: string;
  // The other language: the word's translation, or the sentence's.
  context: string;
  word: { id: string; term: string };
  deck: { id: string; title: string };
  course: { slug: string; title: string };
  flaggedAt: Date;
};

export async function getRecordingFlags(languageDeckId?: string): Promise<RecordingFlag[]> {
  await requireAdminProfile();
  const wordSelect = {
    id: true,
    term: true,
    translation: true,
    languageDeck: {
      select: { id: true, title: true, course: { select: { slug: true, title: true, targetLanguage: true } } },
    },
  } as const;
  const [words, examples] = await Promise.all([
    prisma.word.findMany({
      where: { recordingFlaggedAt: { not: null }, languageDeckId },
      select: { ...wordSelect, recordingFlaggedAt: true },
    }),
    prisma.wordExample.findMany({
      where: { recordingFlaggedAt: { not: null }, word: { languageDeckId } },
      select: { id: true, en: true, ja: true, recordingFlaggedAt: true, word: { select: wordSelect } },
    }),
  ]);
  const where = (word: (typeof words)[number] | (typeof examples)[number]["word"]) => ({
    word: { id: word.id, term: word.term },
    deck: { id: word.languageDeck.id, title: word.languageDeck.title },
    course: { slug: word.languageDeck.course.slug, title: word.languageDeck.course.title },
  });

  return [
    ...words.map((word) => ({
      target: "word" as const,
      id: word.id,
      text: word.term,
      context: word.translation,
      flaggedAt: word.recordingFlaggedAt!,
      ...where(word),
    })),
    ...examples.map((example) => {
      const englishIsTarget = example.word.languageDeck.course.targetLanguage === "en";
      return {
        target: "example" as const,
        id: example.id,
        text: englishIsTarget ? example.en : example.ja,
        context: englishIsTarget ? example.ja : example.en,
        flaggedAt: example.recordingFlaggedAt!,
        ...where(example.word),
      };
    }),
  ].sort((a, b) => b.flaggedAt.getTime() - a.flaggedAt.getTime());
}

export const getAdminCategoryWords = cache(async (languageDeckId: string) => {
  const languageDeck = await prisma.languageDeck.findUnique({
    where: { id: languageDeckId },
    include: {
      course: { select: { slug: true, title: true } },
      words: {
        orderBy: { position: "asc" },
        include: {
          forms: { orderBy: { position: "asc" } },
          examples: { orderBy: { position: "asc" } },
          alternateAnswers: { orderBy: { position: "asc" } },
          category: { select: { id: true, name: true, color: true } },
        },
      },
    },
  });

  if (!languageDeck) {
    redirect("/dashboard/admin/courses");
  }

  return {
    languageDeck: {
      id: languageDeck.id,
      title: languageDeck.title,
      subheading: languageDeck.subheading,
      description: languageDeck.description,
      coverImage: deckCoverImagePath(languageDeck),
      bgColor: languageDeck.bgColor,
      primaryColor: languageDeck.primaryColor,
      // Whether its words have public lesson pages (see getPublicLesson).
      active: languageDeck.active,
      isTest: languageDeck.isTest,
    },
    course: languageDeck.course,
    words: languageDeck.words.map(
      (word): AdminWordSummary => toAdminWordSummary(word),
    ),
  };
});

// The decks an admin can move a deck's words to (see moveWords): every
// other deck in a course teaching the same language to speakers of the
// same language — the words' translations and recordings still fit there.
// The course's own decks first, then any others, each in order.
export const getMoveTargetDecks = cache(async (languageDeckId: string) => {
  const deck = await prisma.languageDeck.findUnique({
    where: { id: languageDeckId },
    select: { courseId: true, course: { select: { targetLanguage: true, sourceLanguage: true } } },
  });
  if (!deck) return [];
  const decks = await prisma.languageDeck.findMany({
    where: {
      id: { not: languageDeckId },
      isLessonItems: false,
      course: { targetLanguage: deck.course.targetLanguage, sourceLanguage: deck.course.sourceLanguage },
    },
    orderBy: [{ course: { position: "asc" } }, { position: "asc" }],
    select: {
      id: true,
      title: true,
      isTest: true,
      isStarter: true,
      courseId: true,
      course: { select: { title: true } },
    },
  });
  return decks
    .map((target) => ({
      id: target.id,
      title: target.title,
      courseTitle: target.course.title,
      sameCourse: target.courseId === deck.courseId,
      isTest: target.isTest,
      isStarter: target.isStarter,
    }))
    .sort((a, b) => Number(b.sameCourse) - Number(a.sameCourse));
});

// Single deck (LanguageDeck) for the admin edit-deck page, with just enough
// course context to build the "back to deck" link — mirrors `getAdminWord`.
export const getAdminCategory = cache(async (languageDeckId: string) => {
  const languageDeck = await prisma.languageDeck.findUnique({
    where: { id: languageDeckId },
    include: { course: { select: { slug: true, title: true, targetLanguage: true } } },
  });

  if (!languageDeck) {
    redirect("/dashboard/admin/courses");
  }

  const category: AdminCategoryDetail = {
    id: languageDeck.id,
    title: languageDeck.title,
    subheading: languageDeck.subheading,
    description: languageDeck.description,
    coverImageKey: languageDeck.coverImageKey,
    bgColor: languageDeck.bgColor,
    primaryColor: languageDeck.primaryColor,
    tags: languageDeck.tags,
    tier: languageDeck.tier === "extra" ? "extra" : "core",
    levels: languageDeck.levels,
  };

  return { category, course: languageDeck.course };
});

// Single word for the admin edit-word page, with enough languageDeck/course
// context to verify the route params and build the "back to category" link.
export const getAdminWord = cache(async (wordId: string) => {
  const word = await prisma.word.findUnique({
    where: { id: wordId },
    include: {
      languageDeck: {
        select: {
          id: true,
          title: true,
          course: { select: { slug: true, title: true } },
        },
      },
      forms: { orderBy: { position: "asc" } },
      examples: { orderBy: { position: "asc" } },
      alternateAnswers: { orderBy: { position: "asc" } },
      category: { select: { id: true, name: true, color: true } },
      links: { select: { linkedWord: { select: { id: true, term: true } } } },
      linkedFrom: { select: { word: { select: { term: true } } } },
    },
  });

  if (!word) {
    redirect("/dashboard/admin/courses");
  }

  return {
    word: toAdminWordSummary(word),
    // Its linked words (see WordLink): the ones it lists, and the ones that
    // list it (linked both ways, but only editable from their own word).
    links: {
      linkedIds: word.links.map((link) => link.linkedWord.id),
      linkedFromTerms: [...new Set(word.linkedFrom.map((link) => link.word.term))],
    },
    languageDeck: { id: word.languageDeck.id, title: word.languageDeck.title },
    course: word.languageDeck.course,
  };
});

// Every word in a deck, for picking a word's linked words on the admin
// word form (see LinkedWordsPicker) — links stay within one deck.
export type LinkableWord = { id: string; term: string; translation: string };

export const getLinkableWords = cache(async (languageDeckId: string): Promise<LinkableWord[]> =>
  prisma.word.findMany({
    where: { languageDeckId },
    orderBy: { position: "asc" },
    select: { id: true, term: true, translation: true },
  }),
);

// Every word category, for the admin word-category management page and the
// dropdown on the word create/edit forms. Small, unfiltered, ordered for
// display — not scoped to a course, since a category is meant to be reused
// across decks/courses (unlike a `LanguageDeck`).
export const getWordCategories = cache(
  async (): Promise<WordCategoryOption[]> => {
    return prisma.wordCategory.findMany({
      orderBy: [{ position: "asc" }, { name: "asc" }],
      select: { id: true, name: true, color: true },
    });
  },
);

function toAdminWordSummary(word: {
  id: string;
  term: string;
  usSpelling: string | null;
  translation: string;
  romanization: string | null;
  exampleSentence: string | null;
  explanation: string | null;
  explanationJa: string | null;
  position: number;
  imageKey: string | null;
  audioFemaleKey: string | null;
  audioMaleKey: string | null;
  listensFemale?: number;
  listensMale?: number;
  listensSpeech?: number;
  active: boolean;
  wordType: string | null;
  secondaryWordType: string | null;
  path: string;
  category: { id: string; name: string; color: string } | null;
  forms: { id: string; labelEn: string; labelJa: string; value: string }[];
  examples: {
    id: string;
    formId: string | null;
    en: string;
    ja: string;
    romanization: string | null;
    enHighlight: string | null;
    jaHighlight: string | null;
    audioFemaleKey?: string | null;
    audioMaleKey?: string | null;
  }[];
  alternateAnswers: { id: string; value: string }[];
}): AdminWordSummary {
  return {
    listens: {
      female: word.listensFemale ?? 0,
      male: word.listensMale ?? 0,
      speech: word.listensSpeech ?? 0,
    },
    id: word.id,
    term: word.term,
    usSpelling: word.usSpelling,
    translation: word.translation,
    romanization: word.romanization,
    exampleSentence: word.exampleSentence,
    explanation: word.explanation,
    explanationJa: word.explanationJa,
    position: word.position,
    imageKey: word.imageKey,
    audio: wordAudio(word),
    audioKeys: { female: word.audioFemaleKey, male: word.audioMaleKey },
    exampleAudioKeys: word.examples
      .filter((example) => example.audioFemaleKey || example.audioMaleKey)
      .map((example) => ({
        id: example.id,
        en: example.en,
        female: example.audioFemaleKey ?? null,
        male: example.audioMaleKey ?? null,
      })),
    active: word.active,
    wordType: word.wordType as WordType | null,
    secondaryWordType: word.secondaryWordType as WordType | null,
    path: word.path as "vocab" | "grammar",
    category: word.category,
    forms: word.forms.map((form) => ({
      id: form.id,
      labelEn: form.labelEn,
      labelJa: form.labelJa,
      value: form.value,
    })),
    examples: word.examples.map((example) => ({
      id: example.id,
      formId: example.formId,
      en: example.en,
      ja: example.ja,
      romanization: example.romanization,
      enHighlight: example.enHighlight,
      jaHighlight: example.jaHighlight,
    })),
    alternateAnswers: word.alternateAnswers.map((alt) => ({ id: alt.id, value: alt.value })),
  };
}

// Powers the admin "Quiz questions" page for one word: a summary of what
// the auto-generated question kinds currently produce (so the admin can see
// what's already covered before adding more) plus the full list of
// hand-authored questions to edit.
export const getAdminWordQuizQuestions = cache(async (wordId: string) => {
  const word = await prisma.word.findUnique({
    where: { id: wordId },
    include: {
      languageDeck: {
        select: {
          id: true,
          title: true,
          course: { select: { slug: true, title: true, targetLanguage: true } },
        },
      },
      forms: { orderBy: { position: "asc" } },
      examples: { orderBy: { position: "asc" } },
      quizQuestions: { orderBy: { position: "asc" } },
    },
  });

  if (!word) {
    redirect("/dashboard/admin/courses");
  }

  // The actual sentences the real quiz would draw from for each form — not
  // just a count — so an admin can see (and fix, via the forms/examples
  // editor) a form that's under-represented, like "hottest" only ever
  // having one demonstrating example against "hot"'s six.
  const clozeByForm = findClozeMatchesByForm(
    word.forms,
    word.examples,
    word.languageDeck.course.targetLanguage,
  );

  return {
    word: { id: word.id, term: word.term, translation: word.translation },
    languageDeck: { id: word.languageDeck.id, title: word.languageDeck.title },
    course: word.languageDeck.course,
    autoForms: word.forms.map((form) => ({
      id: form.id,
      labelEn: form.labelEn,
      labelJa: form.labelJa,
      value: form.value,
      examples: (clozeByForm.get(form.id) ?? []).map((match) => ({
        en: match.sentence,
        ja: match.translation,
      })),
    })),
    questions: word.quizQuestions.map(
      (question): AdminQuizQuestionSummary => ({
        id: question.id,
        prompt: question.prompt,
        promptJa: question.promptJa,
        options: question.options,
        correctIndex: question.correctIndex,
      }),
    ),
  };
});

export const getAvailableCourses = cache(async (): Promise<AvailableCourse[]> => {
  const user = await requireLearner();

  const courses = await prisma.course.findMany({
    // Courses they're not currently in — including ones they've left, which
    // they can rejoin with their progress intact.
    where: { active: true, enrollments: { none: { userId: user.id, unenrolledAt: null } } },
    orderBy: { position: "asc" },
    // Any row left here is a course they've left before.
    include: { enrollments: { where: { userId: user.id }, select: { id: true, level: true } } },
  });

  return courses.map((course) => ({
    previouslyEnrolled: course.enrollments.length > 0,
    previousLevel: course.enrollments[0] ? parseCourseLevel(course.enrollments[0].level) : null,
    id: course.id,
    slug: course.slug,
    title: course.title,
    description: course.description,
    targetLanguage: course.targetLanguage,
    sourceLanguage: course.sourceLanguage,
  }));
});

// Loads a course by slug and confirms the current user is enrolled in it,
// redirecting otherwise — so a direct URL hit can't reach a course's
// languageDecks/practice pages without having signed up for it first. Wrapped in
// `cache()` because nearly every course-scoped page calls several `dal.ts`
// functions in parallel (e.g. the course home page's getCourseDecks,
// getDailyWordCounts and getReviewQueueSummary), each of which calls this —
// without memoizing, that's 3+ redundant course+enrollment round trips to
// Postgres for one page view. One combined query instead of two separate
// ones for the same reason.
export const requireEnrolledCourse = cache(async (courseSlug: string) => {
  const user = await requireLearner();

  const enrollment = await prisma.courseEnrollment.findFirst({
    where: { userId: user.id, unenrolledAt: null, course: { slug: courseSlug, active: true } },
    include: { course: true },
  });

  if (!enrollment) {
    redirect("/dashboard/courses");
  }

  // Whether this learner sees words in their US spelling here — see
  // withPreferredSpelling in lib/spelling.ts.
  const useUs = usesUsSpelling(user.spelling_preference, enrollment.course.targetLanguage);

  return { user, course: enrollment.course, enrollment, useUs };
});

function toCourseSummary(course: {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  targetLanguage: string;
  sourceLanguage: string;
}): CourseSummary {
  return {
    id: course.id,
    slug: course.slug,
    title: course.title,
    description: course.description,
    targetLanguage: course.targetLanguage,
    sourceLanguage: course.sourceLanguage,
  };
}

// A course's title for `generateMetadata` on the course pages. Public, not
// per-user (no enrollment check — the page itself does that), so it's a
// plain server-side `use cache` shared by every learner: page titles cost
// no DB round trip and don't hold up navigation.
export async function getCourseTitle(courseSlug: string): Promise<string> {
  "use cache";
  cacheLife("hours");

  const course = await prisma.course.findUnique({
    where: { slug: courseSlug },
    select: { title: true },
  });

  return course?.title ?? "Donguri";
}

// Course landing page: meta + streak only — no languageDeck join, since languageDecks
// render on the Vocabulary sub-page instead.
export const getCourseHome = cache(async (courseSlug: string) => {
  const { course, enrollment } = await requireEnrolledCourse(courseSlug);

  return {
    course: toCourseSummary(course),
    currentStreak: enrollment.currentStreak,
    longestStreak: enrollment.longestStreak,
    level: parseCourseLevel(enrollment.level),
  };
});

// The learner's flagged words in this course, newest flag first (see
// section 53 of supabase/schema.sql). Inactive words and decks are left
// out, like everywhere else they'd be learnt or reviewed.
export const getFlaggedWords = cache(async (courseSlug: string): Promise<FlaggedWord[]> => {
  const { user, course, useUs } = await requireEnrolledCourse(courseSlug);

  const rows = await prisma.userWordProgress.findMany({
    where: {
      userId: user.id,
      flaggedAt: { not: null },
      word: { active: true, languageDeck: { courseId: course.id, active: true, ...testDeckFilter(user) } },
    },
    orderBy: { flaggedAt: "desc" },
    select: {
      stage: true,
      word: {
        select: { id: true, term: true, usSpelling: true, translation: true, romanization: true, path: true },
      },
    },
  });

  return rows.map((row) => ({ ...withPreferredSpelling(row.word, useUs), stage: row.stage }));
});

// Every word and grammar point the learner has learnt in this course,
// newest first — learnt meaning answered at least once (its post-learn
// test, or a review), not just seen in learn. Skipped words ("I already
// know this") left out, like inactive words and decks.
export const getLearntWords = cache(async (courseSlug: string): Promise<LearntWord[]> => {
  const { user, course, useUs } = await requireEnrolledCourse(courseSlug);

  const rows = await prisma.userWordProgress.findMany({
    where: {
      userId: user.id,
      skipped: false,
      lastSeenAt: { not: null },
      // Lessons' review cards aren't words (see FinishedLessons instead).
      word: {
        active: true,
        languageDeck: { courseId: course.id, active: true, isLessonItems: false, ...testDeckFilter(user) },
      },
    },
    orderBy: { introducedAt: "desc" },
    select: {
      stage: true,
      flaggedAt: true,
      word: {
        select: { id: true, term: true, usSpelling: true, translation: true, romanization: true, path: true },
      },
    },
  });

  return rows.map((row) => ({
    ...withPreferredSpelling(row.word, useUs),
    stage: row.stage,
    flagged: row.flaggedAt !== null,
  }));
});

// How many words are flagged and learnt in this course — the counts on the
// course page's shortcuts to those two lists. One query for both: the
// course page already runs many in parallel against a remote database, and
// each extra one queues for a pooled connection.
export const getWordListCounts = cache(async (courseSlug: string) => {
  const { user, course } = await requireEnrolledCourse(courseSlug);

  const [row] = await prisma.$queryRaw<{ flagged: bigint; learnt: bigint }[]>`
    select
      count(*) filter (where p.flagged_at is not null) as flagged,
      count(*) filter (where not p.skipped and p.last_seen_at is not null) as learnt
    from public.user_word_progress p
    join public.words w on w.id = p.word_id
    join public.language_decks d on d.id = w.language_deck_id
    where p.user_id = ${user.id}::uuid
      and w.active
      and d.active
      and not d.is_lesson_items
      and d.course_id = ${course.id}::uuid
  `;
  return { flagged: Number(row?.flagged ?? 0), learnt: Number(row?.learnt ?? 0) };
});

type LanguageDeckWordRow = {
  id: string;
  term: string;
  translation: string;
  romanization: string | null;
  path: string;
  // `introducedAt`/`lastSeenAt` only where this user's progress is selected
  // (see LANGUAGE_DECK_PROGRESS_SELECT) — they say whether it's learnt yet
  // and date the deck's completion.
  progress: { status: string; introducedAt?: Date; lastSeenAt?: Date | null }[];
};

// A word counts as learnt once it's been answered (its post-learn test, or
// a review if the test was skipped) — `lastSeenAt` is set by every answer —
// or marked known ("I already know this", or mastered).
function isLearnt(progress: { status: string; lastSeenAt?: Date | null }): boolean {
  return progress.status === "known" || Boolean(progress.lastSeenAt);
}

function toLanguageDeckSummary(languageDeck: {
  id: string;
  title: string;
  subheading: string | null;
  description: string | null;
  coverImageKey: string | null;
  bgColor: string | null;
  primaryColor: string | null;
  tags: string[];
  tier: string;
  levels: number[];
  position: number;
  words: LanguageDeckWordRow[];
}): LanguageDeckSummary {
  const words = languageDeck.words.map((word) => ({
    id: word.id,
    term: word.term,
    translation: word.translation,
    romanization: word.romanization,
    known: word.progress.some((p) => p.status === "known"),
    path: word.path,
  }));
  const vocabCount = words.filter((word) => word.path === "vocab").length;
  // Learnt once it's been answered — in its post-learn test, or a review
  // if the test was skipped — not just seen in learn (see isLearnt).
  const learntWords = languageDeck.words.filter((word) => word.progress.some(isLearnt)).length;
  // When the last word was learnt, if every word has been — drives the
  // just-finished celebration (see DeckCompleteCelebration), which shows
  // once per deck.
  const learntTimes = languageDeck.words.flatMap((word) =>
    word.progress.flatMap((p) => {
      const at = p.lastSeenAt ?? p.introducedAt;
      return at ? [at.getTime()] : [];
    }),
  );
  const completedAt =
    words.length > 0 && learntWords === words.length && learntTimes.length > 0
      ? new Date(Math.max(...learntTimes)).toISOString()
      : null;

  return {
    id: languageDeck.id,
    title: languageDeck.title,
    subheading: languageDeck.subheading,
    description: languageDeck.description,
    coverImage: deckCoverImagePath(languageDeck),
    bgColor: languageDeck.bgColor,
    primaryColor: languageDeck.primaryColor,
    tags: languageDeck.tags,
    tier: languageDeck.tier === "extra" ? "extra" : "core",
    levels: languageDeck.levels,
    vocabCount,
    grammarCount: words.length - vocabCount,
    position: languageDeck.position,
    totalWords: words.length,
    learntWords,
    completedAt,
    knownWords: words.filter((word) => word.known).length,
    words,
  };
}

const LANGUAGE_DECK_WORDS_SELECT = {
  id: true,
  term: true,
  usSpelling: true,
  translation: true,
  romanization: true,
  path: true,
  progress: { select: { status: true } },
} as const;

// This user's own progress on each word, for the per-user deck queries.
const LANGUAGE_DECK_PROGRESS_SELECT = { status: true, introducedAt: true, lastSeenAt: true } as const;

// A "deck" is a LanguageDeck, which can hold a mixture of vocab words and
// grammar points (see the note on `Word.path` in prisma/schema.prisma).
// `activeDeckIds` is this user's personal "active decks" selection (see
// `getActiveDeckIds`) — which decks currently feed their Learn/Test pool,
// not an admin visibility toggle.
export const getCourseDecks = cache(async (courseSlug: string) => {
  const { user, course } = await requireEnrolledCourse(courseSlug);

  const [languageDecks, activeDeckIds] = await Promise.all([
    prisma.languageDeck.findMany({
      where: { courseId: course.id, active: true, isStarter: false, isLessonItems: false, ...testDeckFilter(user) },
      orderBy: { position: "asc" },
      include: {
        words: {
          where: { active: true },
          orderBy: { position: "asc" },
          select: {
            ...LANGUAGE_DECK_WORDS_SELECT,
            progress: { where: { userId: user.id }, select: LANGUAGE_DECK_PROGRESS_SELECT },
          },
        },
      },
    }),
    getActiveDeckIds(course.id, user.id),
  ]);

  return {
    course: toCourseSummary(course),
    decks: languageDecks.map((languageDeck) =>
      toLanguageDeckSummary(languageDeck),
    ),
    activeDeckIds,
  };
});

// This user's personal "active decks" selection within a course — which
// decks currently feed the Learn/Test pool (see `getLearnQueueForCourse`).
// A brand-new enrollment has no activation rows yet, so the first deck
// (lowest position) counts as active by default, so Learn isn't dead on
// arrival. From then on it's purely the user's own selection — deactivating
// a deck later is respected, not re-activated ("any row at all, active or
// not, means the user has touched this before"). Read-only, so it's safe to
// run while prefetching or rendering: that default is only written down
// (see `ensureDeckActivations`) once the user changes their selection.
export const getActiveDeckIds = cache(
  async (courseId: string, userId: string): Promise<string[]> => {
    const user = await requireLearner();
    const activations = await prisma.userDeckActivation.findMany({
      // Not the starter deck, even if it was chosen before it became one —
      // it's only for guests' first words (see getStarterWordIds).
      where: { userId, languageDeck: { courseId, isStarter: false, isLessonItems: false, ...testDeckFilter(user) } },
      select: { languageDeckId: true, active: true },
    });

    if (activations.length > 0) {
      return activations
        .filter((activation) => activation.active)
        .map((activation) => activation.languageDeckId);
    }

    // Guests (see lib/access.ts) start with nothing selected — choosing
    // their decks is part of trying Donguri out.
    if (user.is_guest) return [];

    const firstDeck = await getDefaultDeck(courseId, user.toeic_level);

    return firstDeck ? [firstDeck.id] : [];
  },
);

// The deck a brand-new enrollment starts on. On an English course, for a
// learner who told us their level on sign-up, that's the deck whose span
// of levels is centred nearest the one their band maps to
// (TOEIC_LEVEL_DECK_LEVEL). A deck can span several levels (a grammar deck
// at TOEIC 400–600), so the middle says best where each one sits. A B1 learner starts around
// TOEIC 600 rather than on the basics. Otherwise, and when no deck has
// been sorted into a level yet, the course's first deck.
async function getDefaultDeck(courseId: string, toeicLevel: ToeicLevel | null = null) {
  const where = { courseId, active: true, ...RELEASED_DECK, isStarter: false, isLessonItems: false };
  const select = { id: true, title: true };

  if (toeicLevel && toeicLevel !== "not_sure") {
    const target = TOEIC_LEVEL_DECK_LEVEL[toeicLevel];
    const levelled = await prisma.languageDeck.findMany({
      // TOEIC only measures English, so other courses keep their order.
      where: { ...where, course: { targetLanguage: "en" }, NOT: { levels: { isEmpty: true } } },
      orderBy: { position: "asc" },
      select: { ...select, levels: true },
    });
    // Nearest middle wins; between equally near ones, the easier deck,
    // then the earlier one.
    const distance = (levels: number[]) => {
      const middle = (Math.min(...levels) + Math.max(...levels)) / 2;
      return Math.abs(middle - target) * 2 + (middle > target ? 1 : 0);
    };
    const best = levelled.reduce<(typeof levelled)[number] | null>(
      (current, deck) =>
        !current || distance(deck.levels) < distance(current.levels) ? deck : current,
      null,
    );
    if (best) return { id: best.id, title: best.title };
  }

  return prisma.languageDeck.findFirst({ where, orderBy: { position: "asc" }, select });
}

// The words "Get started" teaches a guest (see lib/access.ts): the first
// GUEST_ITEM_LIMIT active words of the course's starter deck, in order —
// none if the course doesn't have one.
const getStarterWordIds = cache(async (courseId: string): Promise<string[]> => {
  const words = await prisma.word.findMany({
    where: { active: true, languageDeck: { courseId, active: true, isStarter: true } },
    orderBy: { position: "asc" },
    take: GUEST_ITEM_LIMIT,
    select: { id: true },
  });
  return words.map((word) => word.id);
});

// Where this learner is with the course's starter words, for the course
// page: a guest still to learn them goes straight to Learn, and someone
// who learnt them as a guest and has since signed up is asked how to carry
// on (see StartChoiceModal) until they've picked any decks of their own.
export const getStarterStatus = cache(async (courseSlug: string) => {
  const { user, course } = await requireEnrolledCourse(courseSlug);
  const starterWordIds = await getStarterWordIds(course.id);

  const [learnt, deckChoices, firstDeck] = await Promise.all([
    prisma.userWordProgress.count({ where: { userId: user.id, wordId: { in: starterWordIds } } }),
    prisma.userDeckActivation.count({ where: { userId: user.id, languageDeck: { courseId: course.id } } }),
    getDefaultDeck(course.id, user.toeic_level),
  ]);

  return {
    words: starterWordIds.length,
    learnt,
    done: starterWordIds.length > 0 && learnt >= starterWordIds.length,
    decksChosen: deckChoices > 0,
    // What "Quick start" starts on (see quickStart).
    firstDeckTitle: firstDeck?.title ?? null,
  };
});

// Writes down `getActiveDeckIds`'s implicit first-deck default before an
// action changes the selection — otherwise activating a second deck would
// create the user's first activation row, and the default deck (which never
// had one) would silently drop out of their active set.
export async function ensureDeckActivations(courseSlug: string) {
  const { user, course } = await requireEnrolledCourse(courseSlug);

  const existing = await prisma.userDeckActivation.count({
    where: { userId: user.id, languageDeck: { courseId: course.id } },
  });

  // Guests have no implicit default deck (see getActiveDeckIds), so
  // there's nothing to write down.
  if (existing > 0 || user.is_guest) {
    return;
  }

  const firstDeck = await getDefaultDeck(course.id, user.toeic_level);

  if (firstDeck) {
    await prisma.userDeckActivation.createMany({
      data: [{ userId: user.id, languageDeckId: firstDeck.id }],
      skipDuplicates: true,
    });
  }
}

// Single languageDeck's stats/words for the deck detail and learn/test/review
// pages — a deck can hold vocab words, grammar points, or a mix (see the
// note on `Word.path` in prisma/schema.prisma); the learn/quiz/review-queue
// mechanics never cared about a deck's own identity, only each word's.
// Redirects to the deck list if the id doesn't resolve to an active
// languageDeck in this course.
export const getDeckDetail = cache(
  async (courseSlug: string, deckId: string) => {
    const { user, course, useUs } = await requireEnrolledCourse(courseSlug);

    const languageDeck = await prisma.languageDeck.findFirst({
      where: { id: deckId, courseId: course.id, active: true, isStarter: false, isLessonItems: false, ...testDeckFilter(user) },
      include: {
        words: {
          where: { active: true },
          orderBy: { position: "asc" },
          select: {
            ...LANGUAGE_DECK_WORDS_SELECT,
            progress: { where: { userId: user.id }, select: LANGUAGE_DECK_PROGRESS_SELECT },
          },
        },
      },
    });

    if (!languageDeck) {
      redirect(`/dashboard/courses/${courseSlug}`);
    }

    return {
      course: toCourseSummary(course),
      deck: toLanguageDeckSummary({
        ...languageDeck,
        words: languageDeck.words.map((word) => withPreferredSpelling(word, useUs)),
      }),
    };
  },
);

// Public, logged-out view of a deck (app/courses/[slug]/decks/[deckId]) —
// no session required and no per-user progress, so every word reads as
// unlearnt. Returns null (→ notFound) rather than redirecting, since there's
// no dashboard to bounce a visitor back to.
export const getPublicDeckDetail = cache(
  async (courseSlug: string, deckId: string) => {
    const languageDeck = await prisma.languageDeck.findFirst({
      where: { id: deckId, active: true, ...RELEASED_DECK, isStarter: false, isLessonItems: false, course: { slug: courseSlug, active: true } },
      include: {
        course: true,
        words: {
          where: { active: true },
          orderBy: { position: "asc" },
          select: {
            id: true,
            term: true,
            translation: true,
            romanization: true,
            path: true,
          },
        },
      },
    });

    if (!languageDeck) {
      return null;
    }

    return {
      course: toCourseSummary(languageDeck.course),
      deck: toLanguageDeckSummary({
        ...languageDeck,
        words: languageDeck.words.map((word) => ({ ...word, progress: [] })),
      }),
    };
  },
);

// One entry per day in the current streak's date range (zero-filled for a
// day with no activity — a review-only day is still a valid streak day),
// always at least the trailing 7 days so a short or empty streak still
// renders as a proper week-wide chart instead of one or two bars. Splits
// each day's total across vocab words learned, grammar points learned
// (both from `UserWordProgress.introducedAt`, keyed by the word's own
// `path`), and daily challenge attempts completed.
export const getDailyActivityCounts = cache(
  async (courseSlug: string): Promise<DailyActivityCount[]> => {
    const { user, course } = await requireEnrolledCourse(courseSlug);

    // Always the last 7 days, through today — however long the streak (the
    // chart shows the streak count itself separately). Today is included
    // even before it has any activity, so a day with nothing logged yet
    // shows up as an empty bar to fill in, rather than disappearing from
    // the chart until something is learned.
    const today = startOfUTCDay(new Date());
    const rangeStart = addDays(today, -6);
    const rangeEnd = today;
    const rangeEndExclusive = addDays(rangeEnd, 1);

    const [progress, reviews, challengeAttempts, lessonCompletions] = await Promise.all([
      prisma.userWordProgress.findMany({
        where: {
          userId: user.id,
          // A lesson's own cards count as the lesson, not words learnt.
          word: { languageDeck: { courseId: course.id, isLessonItems: false } },
          introducedAt: { gte: rangeStart, lt: rangeEndExclusive },
        },
        select: { introducedAt: true, word: { select: { path: true } } },
      }),
      prisma.reviewEvent.findMany({
        where: {
          userId: user.id,
          word: { languageDeck: { courseId: course.id } },
          createdAt: { gte: rangeStart, lt: rangeEndExclusive },
        },
        select: { createdAt: true, wordId: true },
      }),
      // Skipped attempts aren't a challenge done.
      prisma.dailyChallengeAttempt.findMany({
        where: {
          userId: user.id,
          courseId: course.id,
          challengeDate: { gte: rangeStart, lt: rangeEndExclusive },
          skipped: false,
        },
        select: { challengeDate: true },
      }),
      prisma.lessonCompletion.findMany({
        where: {
          userId: user.id,
          lesson: { courseId: course.id },
          completedAt: { gte: rangeStart, lt: rangeEndExclusive },
        },
        select: { completedAt: true },
      }),
    ]);

    const lessonCounts = new Map<string, number>();
    for (const { completedAt } of lessonCompletions) {
      const day = toUTCDateString(completedAt);
      lessonCounts.set(day, (lessonCounts.get(day) ?? 0) + 1);
    }

    const vocabCounts = new Map<string, number>();
    const grammarCounts = new Map<string, number>();
    for (const { introducedAt, word } of progress) {
      const day = startOfUTCDay(introducedAt).toISOString().slice(0, 10);
      const counts = word.path === "grammar" ? grammarCounts : vocabCounts;
      counts.set(day, (counts.get(day) ?? 0) + 1);
    }

    // Distinct words per day — answering the same word twice in one day's
    // reviews still counts it once.
    const reviewedWords = new Map<string, Set<string>>();
    for (const { createdAt, wordId } of reviews) {
      const day = toUTCDateString(createdAt);
      const words = reviewedWords.get(day) ?? new Set<string>();
      words.add(wordId);
      reviewedWords.set(day, words);
    }

    const challengeCounts = new Map<string, number>();
    for (const { challengeDate } of challengeAttempts) {
      const day = challengeDate.toISOString().slice(0, 10);
      challengeCounts.set(day, (challengeCounts.get(day) ?? 0) + 1);
    }

    const days: DailyActivityCount[] = [];
    for (let day = rangeStart; day <= rangeEnd; day = addDays(day, 1)) {
      const date = day.toISOString().slice(0, 10);
      days.push({
        date,
        vocab: vocabCounts.get(date) ?? 0,
        grammar: grammarCounts.get(date) ?? 0,
        review: reviewedWords.get(date)?.size ?? 0,
        challenge: challengeCounts.get(date) ?? 0,
        lesson: lessonCounts.get(date) ?? 0,
      });
    }

    return days;
  },
);

// Words learnt (introduced and not skipped — vocab and grammar together) and
// answer accuracy over the trailing 7 days, for this course. There's no
// per-answer log, only running `correctCount`/`incorrectCount` per word, so
// accuracy is taken over every word answered this week (`lastSeenAt` in
// range) using those words' running totals.
// The trailing 7 UTC days, today included — the same window the course
// activity chart shows, shared by the weekly stats and weekly leaderboard.
function startOfTrailingWeek(): Date {
  return addDays(startOfUTCDay(new Date()), -6);
}

export const getWeeklyStats = cache(
  async (courseSlug: string): Promise<WeeklyStats> => {
    const { user, course } = await requireEnrolledCourse(courseSlug);
    const weekStart = startOfTrailingWeek();
    const inCourse = { languageDeck: { courseId: course.id } };

    const [wordsLearnt, answered, xpEarned] = await Promise.all([
      // Learnt this week, and answered since (see isLearnt).
      prisma.userWordProgress.count({
        where: {
          userId: user.id,
          skipped: false,
          lastSeenAt: { not: null },
          introducedAt: { gte: weekStart },
          word: inCourse,
        },
      }),
      prisma.reviewEvent.groupBy({
        by: ["correct"],
        where: { userId: user.id, createdAt: { gte: weekStart }, word: inCourse },
        _count: true,
      }),
      // Account-wide, like XP everywhere else — not scoped to this course.
      prisma.xpEvent.aggregate({
        where: { userId: user.id, createdAt: { gte: weekStart } },
        _sum: { amount: true },
      }),
    ]);

    const correct = answered.find((row) => row.correct)?._count ?? 0;
    const total = answered.reduce((sum, row) => sum + row._count, 0);

    return {
      wordsLearnt,
      accuracy: total > 0 ? Math.round((correct / total) * 100) : null,
      xpEarned: xpEarned._sum.amount ?? 0,
    };
  },
);

// The UTC days a user did anything in one course — learnt or answered a
// word, reviewed, or finished a daily challenge. What a course's streak is
// counted from (see `computeStreakFromActiveDays` in lib/srs.ts).
async function courseActiveDays(userId: string, courseId: string): Promise<Set<string>> {
  const inCourse = { languageDeck: { courseId } };
  const [progress, reviews, attempts] = await Promise.all([
    prisma.userWordProgress.findMany({
      where: { userId, word: inCourse },
      select: { introducedAt: true, lastSeenAt: true },
    }),
    // `lastSeenAt` only keeps each word's latest review, so earlier review
    // days come from the review log instead.
    prisma.reviewEvent.findMany({
      where: { userId, word: inCourse },
      select: { createdAt: true },
    }),
    // A skipped challenge doesn't keep a streak alive.
    prisma.dailyChallengeAttempt.findMany({
      where: { userId, courseId, skipped: false },
      select: { challengeDate: true },
    }),
  ]);

  const activeDays = new Set<string>();
  for (const { introducedAt, lastSeenAt } of progress) {
    activeDays.add(toUTCDateString(introducedAt));
    if (lastSeenAt) activeDays.add(toUTCDateString(lastSeenAt));
  }
  for (const { createdAt } of reviews) {
    activeDays.add(toUTCDateString(createdAt));
  }
  for (const { challengeDate } of attempts) {
    activeDays.add(toUTCDateString(challengeDate));
  }
  return activeDays;
}

// Streaks are per course: each course's own run of active days, so
// resetting one course's progress resets its streak without touching
// another's, and practising one course doesn't keep another's alive.
export const getCourseStreak = cache(async (courseSlug: string): Promise<CourseStreakInfo> => {
  const { user, course } = await requireEnrolledCourse(courseSlug);
  return computeStreakFromActiveDays(await courseActiveDays(user.id, course.id));
});

// The same, with whose and which course it is — for the streak
// celebration (see claimStreakCelebration), which notes per course the
// day it was last shown.
export async function getCourseStreakState(courseSlug: string) {
  const { user, course } = await requireEnrolledCourse(courseSlug);
  return { userId: user.id, courseId: course.id, ...(await getCourseStreak(courseSlug)) };
}

// Every enrolled course's current streak, by slug — for places that aren't
// inside one course: the header (which picks the course in the URL, or the
// best one elsewhere) and the dashboard's course list.
// Every second this learner has spent in learn, test and review sessions
// and chatting with Charles Duck, across all decks and courses (see
// deck_study_time, challenge_study_time and useStudyTime).
export async function getTotalStudySeconds(userId: string): Promise<number> {
  const [row] = await prisma.$queryRaw<{ seconds: bigint | null }[]>`
    select
      (select coalesce(sum(seconds), 0) from public.deck_study_time where user_id = ${userId}::uuid)
      + (select coalesce(sum(seconds), 0) from public.challenge_study_time where user_id = ${userId}::uuid)
      as seconds
  `;
  return Number(row?.seconds ?? 0);
}

export const getCourseStreaks = cache(async (): Promise<Record<string, number>> => {
  const user = await requireUser();
  const enrollments = await prisma.courseEnrollment.findMany({
    where: { userId: user.id, unenrolledAt: null, course: { active: true } },
    select: { course: { select: { id: true, slug: true } } },
  });

  const entries = await Promise.all(
    enrollments.map(async ({ course }) => {
      const { currentStreak } = computeStreakFromActiveDays(
        await courseActiveDays(user.id, course.id),
      );
      return [course.slug, currentStreak] as const;
    }),
  );
  return Object.fromEntries(entries);
});

// A user's longest-ever run of active days — in one course when `courseId`
// is given, else the best of any course. What a streak badge measures (see
// lib/badges.ts). The longest rather than the current run, so a 14-day
// streak that's since lapsed still counts. Takes a user id, since badges
// given to existing users are worked out for everyone at once.
export async function longestStreakForUser(
  userId: string,
  courseId: string | null = null,
): Promise<number> {
  const enrollments = await prisma.courseEnrollment.findMany({
    where: { userId, ...(courseId ? { courseId } : {}) },
    select: { courseId: true },
  });
  const streaks = await Promise.all(
    enrollments.map(
      async ({ courseId }) =>
        computeStreakFromActiveDays(await courseActiveDays(userId, courseId)).longestStreak,
    ),
  );
  return Math.max(0, ...streaks);
}

// How many of today's (UTC) 3 daily-challenge attempts this user has used up
// for this course — see sendDailyChallengeMessage in
// lib/actions/daily-challenge.ts, which enforces the same cap on write.
export const getDailyChallengeStatus = cache(
  async (courseSlug: string): Promise<DailyChallengeStatus> => {
    const { user, course } = await requireEnrolledCourse(courseSlug);

    const attemptsToday = await prisma.dailyChallengeAttempt.count({
      where: {
        userId: user.id,
        courseId: course.id,
        challengeDate: startOfUTCDay(new Date()),
        // Finished conversations only — not attempts at the original
        // three-a-day challenge it replaced.
        version: 2,
      },
    });

    // No cap (admins): always one more to go, so the day never ends.
    return hasDailyChallengeCap(user)
      ? { attemptsToday, maxAttemptsPerDay: MAX_DAILY_CHALLENGE_ATTEMPTS, unlimited: false }
      : { attemptsToday, maxAttemptsPerDay: attemptsToday + 1, unlimited: true };
  },
);

type LeaderboardProfile = {
  id: string;
  username: string | null;
  fullName: string | null;
  email: string;
  xp: number;
  donguriConfig: unknown;
  profileHidden: boolean;
};

const LEADERBOARD_PROFILE_SELECT = {
  id: true,
  username: true,
  fullName: true,
  email: true,
  xp: true,
  donguriConfig: true,
  profileHidden: true,
} as const;

function toLeaderboardEntry(
  profile: LeaderboardProfile,
  weeklyXp: number,
  selfId: string,
  outfit: Outfit = [],
): LeaderboardEntry {
  return {
    id: profile.id,
    // Only users who never finished onboarding lack a username.
    name: profile.username ?? profile.fullName ?? profile.email.split("@")[0],
    xp: profile.xp,
    weeklyXp,
    outfit,
    isSelf: profile.id === selfId,
    profileHref: profileHref(profile, selfId),
  };
}

// A profile page's path, or null when the viewer (`selfId`) isn't allowed to
// see it — hidden profiles are only reachable by their owner.
export function profileHref(
  profile: { id: string; username: string | null; profileHidden: boolean },
  selfId: string,
): string | null {
  if (!profile.username) return null;
  if (profile.profileHidden && profile.id !== selfId) return null;
  return `/user/${profile.username}`;
}

// Ranked by XP earned this week, total XP breaking ties.
function byWeeklyXp(a: LeaderboardEntry, b: LeaderboardEntry): number {
  return b.weeklyXp - a.weeklyXp || b.xp - a.xp;
}

// Each given user's XP earned in the trailing week (see XpEvent), keyed by
// user id — users with none this week are simply absent.
async function getWeeklyXpByUser(
  userIds?: string[],
): Promise<Map<string, number>> {
  const rows = await prisma.xpEvent.groupBy({
    by: ["userId"],
    where: {
      createdAt: { gte: startOfTrailingWeek() },
      // Guests (see lib/access.ts) have no name to show and aren't ranked.
      profile: { isGuest: false },
      ...(userIds && { userId: { in: userIds } }),
    },
    _sum: { amount: true },
  });

  return new Map(rows.map((row) => [row.userId, row._sum.amount ?? 0]));
}

// Every friend the user has added, plus themselves (so you can see your own
// rank among friends) — sorted by XP earned this week, highest first.
// Deliberately not wrapped in `cache()`: this is also called fresh from the
// add/remove-friend actions right after a mutation, where a memoized read
// would be stale.
export async function getFriendsLeaderboard(
  userId: string,
): Promise<LeaderboardEntry[]> {
  const [friendships, self] = await Promise.all([
    prisma.friendship.findMany({
      where: { userId },
      include: { friend: { select: LEADERBOARD_PROFILE_SELECT } },
    }),
    prisma.profile.findUniqueOrThrow({
      where: { id: userId },
      select: LEADERBOARD_PROFILE_SELECT,
    }),
  ]);

  const profiles = [self, ...friendships.map((friendship) => friendship.friend)];
  const ids = profiles.map((profile) => profile.id);
  const [weeklyXp, outfits] = await Promise.all([getWeeklyXpByUser(ids), getOutfits(ids)]);

  return profiles
    .map((profile) =>
      toLeaderboardEntry(profile, weeklyXp.get(profile.id) ?? 0, userId, outfits.get(profile.id)),
    )
    .sort(byWeeklyXp);
}

// How many people follow `userId`, and how many they follow (see
// FollowCounts — a Friendship row is `userId` following `friendId`).
export async function getFollowCounts(userId: string): Promise<FollowCounts> {
  const [followers, following, recentFollowers, recentFollowing] = await Promise.all([
    prisma.friendship.count({ where: { friendId: userId } }),
    prisma.friendship.count({ where: { userId } }),
    prisma.friendship.findMany({
      where: { friendId: userId },
      orderBy: { createdAt: "desc" },
      take: 3,
      select: { userId: true },
    }),
    prisma.friendship.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 3,
      select: { friendId: true },
    }),
  ]);
  const outfits = await getOutfits([
    ...recentFollowers.map((row) => row.userId),
    ...recentFollowing.map((row) => row.friendId),
  ]);
  return {
    followers,
    following,
    recentFollowers: recentFollowers.map((row) => outfits.get(row.userId) ?? []),
    recentFollowing: recentFollowing.map((row) => outfits.get(row.friendId) ?? []),
  };
}

const FOLLOW_USER_SELECT = {
  id: true,
  username: true,
  xp: true,
  donguriConfig: true,
  profileHidden: true,
} as const;

// The viewer's followers and the people they follow, newest first, each
// marked with who follows whom so the list can offer Follow back. Names are
// usernames only — never the real name or email the leaderboard falls
// back to, since a follower may be a stranger.
export async function getFollowLists(viewerId: string): Promise<FollowLists> {
  const [followerRows, followingRows] = await Promise.all([
    prisma.friendship.findMany({
      where: { friendId: viewerId },
      orderBy: { createdAt: "desc" },
      select: { user: { select: FOLLOW_USER_SELECT } },
    }),
    prisma.friendship.findMany({
      where: { userId: viewerId },
      orderBy: { createdAt: "desc" },
      select: { friend: { select: FOLLOW_USER_SELECT } },
    }),
  ]);

  const followerIds = new Set(followerRows.map((row) => row.user.id));
  const followingIds = new Set(followingRows.map((row) => row.friend.id));
  const [outfits, thresholds] = await Promise.all([
    getOutfits([...followerIds, ...followingIds]),
    getLevelThresholds(),
  ]);

  const toFollowUser = (profile: Prisma.ProfileGetPayload<{ select: typeof FOLLOW_USER_SELECT }>): FollowUser => ({
    id: profile.id,
    username: profile.username,
    outfit: outfits.get(profile.id) ?? [],
    level: levelForXp(profile.xp, thresholds),
    profileHref: profileHref(profile, viewerId),
    viewerFollows: followingIds.has(profile.id),
    followsViewer: followerIds.has(profile.id),
  });

  return {
    followers: followerRows.map((row) => toFollowUser(row.user)),
    following: followingRows.map((row) => toFollowUser(row.friend)),
  };
}

// People to follow, for the leaderboard's search: usernames containing the
// query (those starting with it first, then by XP), or the one account
// with that exact email address. Never the viewer, guests, or anyone who's
// hidden their profile — hiding keeps you out of search too. Up to 8.
export async function searchUsersToFollow(viewerId: string, query: string): Promise<FollowUser[]> {
  const trimmed = query.trim().replace(/^@/, "");
  const isEmail = trimmed.indexOf("@") > 0;
  if (trimmed.length < (isEmail ? 3 : 2)) return [];

  const matches = await prisma.profile.findMany({
    where: {
      id: { not: viewerId },
      isGuest: false,
      profileHidden: false,
      username: { not: null },
      ...(isEmail
        ? { email: { equals: trimmed, mode: "insensitive" } }
        : { username: { contains: trimmed.toLowerCase() } }),
    },
    orderBy: { xp: "desc" },
    take: 20,
    select: FOLLOW_USER_SELECT,
  });

  const lower = trimmed.toLowerCase();
  const ranked = matches
    .sort((a, b) => Number(b.username!.startsWith(lower)) - Number(a.username!.startsWith(lower)))
    .slice(0, 8);
  const ids = ranked.map((profile) => profile.id);
  const [following, followers, outfits, thresholds] = await Promise.all([
    prisma.friendship.findMany({ where: { userId: viewerId, friendId: { in: ids } }, select: { friendId: true } }),
    prisma.friendship.findMany({ where: { userId: { in: ids }, friendId: viewerId }, select: { userId: true } }),
    getOutfits(ids),
    getLevelThresholds(),
  ]);
  const followingIds = new Set(following.map((row) => row.friendId));
  const followerIds = new Set(followers.map((row) => row.userId));

  return ranked.map((profile) => ({
    id: profile.id,
    username: profile.username,
    outfit: outfits.get(profile.id) ?? [],
    level: levelForXp(profile.xp, thresholds),
    profileHref: profileHref(profile, viewerId),
    viewerFollows: followingIds.has(profile.id),
    followsViewer: followerIds.has(profile.id),
  }));
}

// Global top 10 by XP earned this week, plus the viewer's own friends
// leaderboard (which always includes themselves) — XP is an app-wide stat,
// not per-course, so this isn't scoped to whichever course displays it.
// When fewer than 10 earned XP this week, the rest are filled by total XP
// (with 0 this week) so the board is never empty.
export const getLeaderboards = cache(
  async (): Promise<{
    top: LeaderboardEntry[];
    friends: LeaderboardEntry[];
    followCounts: FollowCounts;
  }> => {
    const user = await requireUser();

    const [weeklyXp, friends, followCounts] = await Promise.all([
      getWeeklyXpByUser(),
      getFriendsLeaderboard(user.id),
      getFollowCounts(user.id),
    ]);

    // Weekly totals are summed per user in the DB, but a user's rank can't
    // be taken from there directly since ties fall back to total XP — so
    // fetch every weekly-active profile, plus the top 10 by total XP as
    // filler for anyone at 0 this week, and rank here.
    const [activeProfiles, fillerProfiles] = await Promise.all([
      prisma.profile.findMany({
        where: { id: { in: [...weeklyXp.keys()] } },
        select: LEADERBOARD_PROFILE_SELECT,
      }),
      prisma.profile.findMany({
        where: { isGuest: false },
        orderBy: { xp: "desc" },
        take: 10,
        select: LEADERBOARD_PROFILE_SELECT,
      }),
    ]);

    const topProfiles = new Map(
      [...activeProfiles, ...fillerProfiles].map((profile) => [
        profile.id,
        profile,
      ]),
    );

    // Ranked first, so only the top 10's outfits are looked up.
    const top = [...topProfiles.values()]
      .map((profile) => toLeaderboardEntry(profile, weeklyXp.get(profile.id) ?? 0, user.id))
      .sort(byWeeklyXp)
      .slice(0, 10);
    const outfits = await getOutfits(top.map((entry) => entry.id));

    return {
      top: top.map((entry) => ({ ...entry, outfit: outfits.get(entry.id) ?? [] })),
      friends,
      followCounts,
    };
  },
);

// One prefecture's top 10 by XP earned this week (see PREFECTURES), ranked
// like the global board — admins only while it's being tried out. Filled
// by total XP when fewer than 10 earned any this week, so it's never empty
// while the prefecture has learners.
export async function getPrefectureLeaderboard(prefecture: Prefecture): Promise<LeaderboardEntry[]> {
  const admin = await requireAdminProfile();

  const profiles = await prisma.profile.findMany({
    where: { prefecture, isGuest: false },
    select: LEADERBOARD_PROFILE_SELECT,
  });
  const weeklyXp = await getWeeklyXpByUser(profiles.map((profile) => profile.id));
  const top = profiles
    .map((profile) => toLeaderboardEntry(profile, weeklyXp.get(profile.id) ?? 0, admin.id))
    .sort(byWeeklyXp)
    .slice(0, 10);
  const outfits = await getOutfits(top.map((entry) => entry.id));
  return top.map((entry) => ({ ...entry, outfit: outfits.get(entry.id) ?? [] }));
}

// A learner's profile page (app/user/[username]): only public
// stats — username, never their real name. Null when there's no such user,
// or they've hidden their profile from everyone but themselves.
export const getPublicProfile = cache(
  async (username: string): Promise<PublicProfile | null> => {
    const user = await requireUser();

    const profile = await prisma.profile.findUnique({
      where: { username: username.toLowerCase() },
      select: {
        id: true,
        username: true,
        xp: true,
        donguriConfig: true,
        profileHidden: true,
        createdAt: true,
      },
    });
    if (!profile?.username) return null;

    const isSelf = profile.id === user.id;
    if (profile.profileHidden && !isSelf) return null;

    const [weeklyXp, lastActiveAt, wordsLearnt, dailyActivity, streak, counts, viewerFollows, followsViewer, outfits] = await Promise.all([
      getWeeklyXpByUser([profile.id]),
      getLastActiveAt(profile.id),
      // Across every course; "I already know this" skips don't count, nor
      // words not yet answered — as with the words-learnt badges.
      prisma.userWordProgress.count({
        where: { userId: profile.id, skipped: false, lastSeenAt: { not: null } },
      }),
      getWeeklyActivity(profile.id),
      getBestStreak(profile.id),
      getFollowCounts(profile.id),
      isSelf
        ? false
        : prisma.friendship.count({ where: { userId: user.id, friendId: profile.id } }).then(Boolean),
      isSelf
        ? false
        : prisma.friendship.count({ where: { userId: profile.id, friendId: user.id } }).then(Boolean),
      getOutfits([profile.id]),
    ]);

    return {
      id: profile.id,
      username: profile.username,
      xp: profile.xp,
      weeklyXp: weeklyXp.get(profile.id) ?? 0,
      lastActiveAt,
      memberSince: profile.createdAt,
      wordsLearnt,
      dailyActivity,
      ...streak,
      outfit: outfits.get(profile.id) ?? [],
      hidden: profile.profileHidden,
      isSelf,
      ...counts,
      viewerFollows,
      followsViewer,
    };
  },
);

// The trailing 7 UTC days of a user's activity, today included, across all
// their courses — the same counts as a course page's chart
// (getDailyActivityCounts), for their profile page.
async function getWeeklyActivity(userId: string): Promise<DailyActivityCount[]> {
  const today = startOfUTCDay(new Date());
  const rangeStart = addDays(today, -6);
  const rangeEnd = addDays(today, 1);

  const [progress, reviews, attempts, lessonCompletions] = await Promise.all([
    prisma.userWordProgress.findMany({
      where: {
        userId,
        skipped: false,
        introducedAt: { gte: rangeStart, lt: rangeEnd },
        word: { languageDeck: { isLessonItems: false } },
      },
      select: { introducedAt: true, word: { select: { path: true } } },
    }),
    prisma.reviewEvent.findMany({
      where: { userId, createdAt: { gte: rangeStart, lt: rangeEnd } },
      select: { createdAt: true, wordId: true },
    }),
    prisma.dailyChallengeAttempt.findMany({
      where: { userId, skipped: false, challengeDate: { gte: rangeStart, lt: rangeEnd } },
      select: { challengeDate: true },
    }),
    prisma.lessonCompletion.findMany({
      where: { userId, completedAt: { gte: rangeStart, lt: rangeEnd } },
      select: { completedAt: true },
    }),
  ]);

  const days = new Map<string, DailyActivityCount>();
  for (let day = rangeStart; day < rangeEnd; day = addDays(day, 1)) {
    const date = toUTCDateString(day);
    days.set(date, { date, vocab: 0, grammar: 0, review: 0, challenge: 0, lesson: 0 });
  }
  for (const { introducedAt, word } of progress) {
    const day = days.get(toUTCDateString(introducedAt));
    if (day) day[word.path === "grammar" ? "grammar" : "vocab"]++;
  }
  // Distinct words reviewed per day, as on the course chart.
  const reviewed = new Map<string, Set<string>>();
  for (const { createdAt, wordId } of reviews) {
    const date = toUTCDateString(createdAt);
    reviewed.set(date, (reviewed.get(date) ?? new Set()).add(wordId));
  }
  for (const [date, words] of reviewed) {
    const day = days.get(date);
    if (day) day.review = words.size;
  }
  for (const { challengeDate } of attempts) {
    const day = days.get(toUTCDateString(challengeDate));
    if (day) day.challenge++;
  }
  for (const { completedAt } of lessonCompletions) {
    const day = days.get(toUTCDateString(completedAt));
    if (day) day.lesson++;
  }
  return [...days.values()];
}

// A user's streak for their profile: the best current streak among the
// courses they're in (streaks are kept per course — see courseActiveDays).
async function getBestStreak(
  userId: string,
): Promise<{ currentStreak: number; longestStreak: number; activeToday: boolean }> {
  const enrollments = await prisma.courseEnrollment.findMany({
    where: { userId, unenrolledAt: null, course: { active: true } },
    select: { courseId: true },
  });
  const streaks = await Promise.all(
    enrollments.map(async ({ courseId }) =>
      computeStreakFromActiveDays(await courseActiveDays(userId, courseId)),
    ),
  );
  return {
    currentStreak: Math.max(0, ...streaks.map((streak) => streak.currentStreak)),
    longestStreak: Math.max(0, ...streaks.map((streak) => streak.longestStreak)),
    activeToday: streaks.some((streak) => streak.activeToday),
  };
}

// The last time the user did anything that counts as studying — earned XP,
// answered a review, or learnt or answered a word. Null if they never have.
async function getLastActiveAt(userId: string): Promise<Date | null> {
  const [xp, review, progress] = await Promise.all([
    prisma.xpEvent.aggregate({ where: { userId }, _max: { createdAt: true } }),
    prisma.reviewEvent.aggregate({ where: { userId }, _max: { createdAt: true } }),
    prisma.userWordProgress.aggregate({
      where: { userId },
      _max: { introducedAt: true, lastSeenAt: true },
    }),
  ]);

  const times = [
    xp._max.createdAt,
    review._max.createdAt,
    progress._max.introducedAt,
    progress._max.lastSeenAt,
  ].filter((time): time is Date => time !== null);

  return times.length > 0
    ? new Date(Math.max(...times.map((time) => time.getTime())))
    : null;
}

// Picks up to SET_SIZE new words pooled from *every currently active deck*,
// vocab and grammar together (see `getActiveDeckIds`) — "you can have more
// than one activated deck," and vocab words are drawn at random from across
// all of them, grammar points in course order (see keepGrammarInOrder), so a batch can mix
// vocab words and grammar points (each `RevealWord` carries its own `path`
// so the UI can label which is which). Read-only, so the page can be
// prefetched without introducing words the user never opens: LearnSession
// marks each word learnt only as the learner clicks "Got it" on it, via the
// `learnWord` action (see `introduceLearnWords` below). Capped by the
// learner's free allowance (see lib/access.ts) — `limitReached` says when
// there was more to learn but the allowance ran out, so the page can ask
// them to sign up or become a member instead of saying they're done.
export const getLearnQueueForCourse = cache(
  async (courseSlug: string): Promise<{ words: RevealWord[]; limitReached: boolean }> => {
    const { user, course, useUs } = await requireEnrolledCourse(courseSlug);
    // Guests learn the starter words and nothing else (see lib/access.ts).
    const [languageDeckIds, allowance, starterWordIds] = await Promise.all([
      getActiveDeckIds(course.id, user.id),
      getLearningAllowance(),
      user.is_guest ? getStarterWordIds(course.id) : null,
    ]);

    if ((starterWordIds ?? languageDeckIds).length === 0) {
      return { words: [], limitReached: false };
    }

    const candidates = await prisma.word.findMany({
      where: {
        ...(starterWordIds ? { id: { in: starterWordIds } } : { languageDeckId: { in: languageDeckIds } }),
        active: true,
        progress: { none: { userId: user.id } },
      },
      include: {
        forms: { orderBy: { position: "asc" } },
        examples: { orderBy: { position: "asc" } },
        languageDeck: { select: { title: true, position: true } },
        links: { select: { linkedWordId: true, linkedWord: { select: { term: true } } } },
        linkedFrom: { select: { wordId: true, word: { select: { term: true } } } },
      },
    });

    // Linked words ("a" and "an") come up close together — see
    // orderLearnCandidates. A link counts both ways, whichever word set it.
    const withLinks = candidates.map((word) => ({
      ...word,
      deckPosition: word.languageDeck.position,
      linkedIds: [
        ...word.links.map((link) => link.linkedWordId),
        ...word.linkedFrom.map((link) => link.wordId),
      ],
    }));
    const partnerIds = [...new Set(withLinks.flatMap((word) => word.linkedIds))];
    const learnt =
      partnerIds.length > 0
        ? await prisma.userWordProgress.findMany({
            where: { userId: user.id, wordId: { in: partnerIds } },
            select: { wordId: true },
          })
        : [];
    // The starter words always in the order they were written.
    const ordered = starterWordIds
      ? withLinks.toSorted((a, b) => starterWordIds.indexOf(a.id) - starterWordIds.indexOf(b.id))
      : // Vocab at random, grammar points in course order wherever they
        // fall among it (see keepGrammarInOrder).
        keepGrammarInOrder(
          orderLearnCandidates(withLinks, new Set(learnt.map((row) => row.wordId)), SET_SIZE, shuffle),
        );

    const newWords = withinAllowance(ordered, allowance).slice(0, SET_SIZE);

    // Each word's linked words and where the learner is with them, for
    // debug mode's panel on the learn card (see LinkedWordsDebug).
    const learntIds = new Set(learnt.map((row) => row.wordId));
    const batchIds = new Set(newWords.map((word) => word.id));
    const linkedWordsOf = (word: (typeof newWords)[number]): LinkedWordStatus[] => {
      const partners = new Map([
        ...word.links.map((link) => [link.linkedWordId, link.linkedWord.term] as const),
        ...word.linkedFrom.map((link) => [link.wordId, link.word.term] as const),
      ]);
      return [...partners].map(([id, term]) => ({
        term,
        status: learntIds.has(id) ? "learnt" : batchIds.has(id) ? "this-batch" : "later",
      }));
    };

    return withInlineSvgs({
      words: newWords.map((word) => ({
        ...toRevealWord(withPreferredSpelling(word, useUs), course),
        linkedWords: linkedWordsOf(word),
      })),
      // A guest who's learnt the starter words has to sign up for more.
      limitReached: newWords.length === 0 && (candidates.length > 0 || starterWordIds !== null),
    });
  },
);

const revealWordInclude = {
  forms: { orderBy: { position: "asc" } },
  examples: { orderBy: { position: "asc" } },
  languageDeck: { select: { title: true } },
} as const;

// What the learn card shows for one word — shared by the learn queue and
// the quiz's "See the lesson" modal (see getLessonWord).
function asWordType(value: string | null): WordType | null {
  return (WORD_TYPES as readonly string[]).includes(value ?? "") ? (value as WordType) : null;
}

function toRevealWord(
  word: Prisma.WordGetPayload<{ include: typeof revealWordInclude }>,
  course: { targetLanguage: string },
): RevealWord {
  return {
    id: word.id,
    term: word.term,
    translation: word.translation,
    romanization: word.romanization,
    wordType: asWordType(word.wordType),
    secondaryWordType: asWordType(word.secondaryWordType),
    exampleSentence: word.exampleSentence,
    explanation: word.explanation,
    explanationJa: word.explanationJa,
    forms: word.forms.map((form) => ({
      id: form.id,
      labelEn: form.labelEn,
      labelJa: form.labelJa,
      value: form.value,
    })),
    examples: word.examples.map((example) => ({
      id: example.id,
      formId: example.formId,
      en: example.en,
      ja: example.ja,
      romanization: example.romanization,
      enHighlight: example.enHighlight,
      jaHighlight: example.jaHighlight,
      audio: wordAudio(example),
    })),
    image: wordImagePath(word),
    targetLanguage: course.targetLanguage,
    path: word.path as "vocab" | "grammar",
    audio: wordAudio(word),
    deckTitle: word.languageDeck.title,
  };
}

// One word's learn card, for re-reading it mid-quiz. Scoped to a course the
// user is enrolled in, since the id comes from the client.
export async function getLessonWord(
  courseSlug: string,
  wordId: string,
): Promise<RevealWord | null> {
  const { course, useUs } = await requireEnrolledCourse(courseSlug);

  const word = await prisma.word.findFirst({
    where: { id: wordId, languageDeck: { courseId: course.id } },
    include: revealWordInclude,
  });

  return word ? withInlineSvgs(toRevealWord(withPreferredSpelling(word, useUs), course)) : null;
}

// One word's learn card for an admin previewing it from the deck page —
// any word, active or not, without needing to be enrolled in its course.
// Shows the word's base (UK) spelling.
export async function getAdminLessonPreview(wordId: string): Promise<RevealWord | null> {
  await requireAdminProfile();

  const word = await prisma.word.findFirst({
    where: { id: wordId },
    include: {
      ...revealWordInclude,
      languageDeck: { select: { title: true, course: { select: { targetLanguage: true } } } },
    },
  });

  return word ? withInlineSvgs(toRevealWord(word, word.languageDeck.course)) : null;
}

// The public lesson page (/courses/[slug]/lessons/[wordId]): any active
// word in a live (active, non-test) deck of an active course, for anyone,
// signed in or not. Shown in its base (UK) spelling, like the public deck
// page.
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Where public lessons live: active words in live (active, non-test) decks
// of an active course.
function publicLessonWhere(courseSlug: string) {
  return {
    active: true,
    languageDeck: { active: true, ...RELEASED_DECK, isLessonItems: false, course: { slug: courseSlug, active: true } },
  } as const;
}

// Every public lesson's URL slug in a course, by word id (see
// assignLessonSlugs) — words in course order (deck, then word position),
// so where a term is taught twice the first gets the plain slug. Only ids
// and terms, so it's a light query even for a big course. Cached for a few
// minutes across visitors (it's the same for everyone), as it's every word
// in the course — so a new or renamed word's link can take a minute or two
// to appear.
export const getCourseLessonSlugs = cache(
  async (courseSlug: string): Promise<Map<string, string>> => new Map(await courseLessonSlugEntries(courseSlug)),
);

async function courseLessonSlugEntries(courseSlug: string): Promise<[string, string][]> {
  "use cache";
  cacheLife("minutes");

  const words = await prisma.word.findMany({
    where: publicLessonWhere(courseSlug),
    select: { id: true, term: true },
    orderBy: [{ languageDeck: { position: "asc" } }, { position: "asc" }],
  });
  return [...assignLessonSlugs(words)];
}

// The public lesson page (/courses/[slug]/lessons/[lesson]): `lesson` is
// the word's slug (see getCourseLessonSlugs), or its id — older links, and
// words with no usable slug. `slug` in the result is the canonical one, for
// redirecting id links to it. Shown in its base (UK) spelling, like the
// public deck page. Public, so cached for a few minutes across visitors
// (an edit shows within a minute or two) rather than read on every visit.
export const getPublicLesson = cache((courseSlug: string, lesson: string) => loadPublicLesson(courseSlug, lesson));

async function loadPublicLesson(courseSlug: string, lesson: string) {
  "use cache";
  cacheLife("minutes");

  const slugs = await getCourseLessonSlugs(courseSlug);
  let wordId: string | null = null;
  const decoded = safeDecode(lesson).normalize("NFKC").toLowerCase();
  for (const [id, slug] of slugs) {
    if (slug === decoded || id === lesson) {
      wordId = id;
      break;
    }
  }
  if (!wordId) return null;

  const word = await prisma.word.findFirst({
    where: { id: wordId, ...publicLessonWhere(courseSlug) },
    include: {
      ...revealWordInclude,
      languageDeck: {
        select: {
          title: true,
          course: { select: { id: true, title: true, targetLanguage: true } },
        },
      },
    },
  });

  if (!word) return null;

  return {
    slug: slugs.get(word.id) ?? word.id,
    course: word.languageDeck.course,
    word: await withInlineSvgs(toRevealWord(word, word.languageDeck.course)),
  };
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

// Where a word stands in the visitor's review queue, for the public lesson
// page's button: "signed_out" for visitors and guests (who are sent to log
// in), "in_queue" once it has progress still being reviewed, "mastered"
// when it's finished with reviews (mastered or skipped as known), and
// "can_add" otherwise.
export type LessonQueueStatus = "signed_out" | "can_add" | "in_queue" | "mastered";

export async function getLessonQueueStatus(wordId: string): Promise<LessonQueueStatus> {
  const profile = await getProfile();
  if (!profile || profile.is_guest) return "signed_out";
  if (!UUID_PATTERN.test(wordId)) return "can_add";

  const progress = await prisma.userWordProgress.findUnique({
    where: { userId_wordId: { userId: profile.id, wordId } },
    select: { stage: true, skipped: true },
  });

  if (!progress) return "can_add";
  return progress.skipped || progress.stage >= MAX_STAGE ? "mastered" : "in_queue";
}

// Adds a word from its public lesson page to the learner's review queue,
// due straight away. Enrolls them in the word's course first if they
// aren't (or rejoins one they left), and counts against a free account's
// allowance like learning it would. `lastSeenAt` is set so it goes straight
// to reviews rather than waiting in the post-learn quiz (see
// getTestQueueForCourse). Doing nothing for a word already on their queue.
export type AddToReviewResult =
  | { ok: true }
  | { ok: false; reason: "signed_out" | "not_found" | "limit_reached" };

export async function addWordToReviewQueue(courseSlug: string, wordId: string): Promise<AddToReviewResult> {
  const profile = await getProfile();
  if (!profile || profile.is_guest) return { ok: false, reason: "signed_out" };

  const lesson = await getPublicLesson(courseSlug, wordId);
  if (!lesson) return { ok: false, reason: "not_found" };

  const existing = await prisma.userWordProgress.findUnique({
    where: { userId_wordId: { userId: profile.id, wordId } },
    select: { id: true },
  });
  if (existing) return { ok: true };

  const allowance = await getLearningAllowance();
  if (withinAllowance([{ path: lesson.word.path }], allowance).length === 0) {
    return { ok: false, reason: "limit_reached" };
  }

  const now = new Date();
  await prisma.$transaction([
    prisma.courseEnrollment.upsert({
      where: { userId_courseId: { userId: profile.id, courseId: lesson.course.id } },
      create: { userId: profile.id, courseId: lesson.course.id },
      update: { unenrolledAt: null },
    }),
    prisma.userWordProgress.createMany({
      data: [{ userId: profile.id, wordId, stage: 1, lastSeenAt: now, nextReviewAt: now }],
      skipDuplicates: true,
    }),
  ]);

  return { ok: true };
}

// Marks words from a batch handed out by `getLearnQueueForCourse` as
// learnt: creates their `UserWordProgress` rows (stage 1, first review due
// 15 minutes out) and bumps the streak. Called one word at a time, as the
// learner clicks "Got it" on each (see `learnWord` in lib/actions/vocab.ts)
// — never for the whole batch up front, so a word only counts once it's
// actually been read. The ids come from the client, so they're re-checked
// against the same pool the queue draws from — active words in this user's
// active decks that they haven't met yet — and anything else is ignored.
export async function introduceLearnWords(courseSlug: string, wordIds: string[]) {
  const { user, course } = await requireEnrolledCourse(courseSlug);
  const [languageDeckIds, allowance, starterWordIds] = await Promise.all([
    getActiveDeckIds(course.id, user.id),
    getLearningAllowance(),
    user.is_guest ? getStarterWordIds(course.id) : null,
  ]);

  if (wordIds.length === 0 || (starterWordIds ?? languageDeckIds).length === 0) {
    return;
  }

  // Re-checked here, not just when the queue was built — server actions
  // are callable directly, so this is what actually enforces the limit.
  const words = withinAllowance(
    await prisma.word.findMany({
      where: {
        id: { in: wordIds.slice(0, SET_SIZE).filter((id) => !starterWordIds || starterWordIds.includes(id)) },
        ...(starterWordIds ? {} : { languageDeckId: { in: languageDeckIds } }),
        active: true,
        progress: { none: { userId: user.id } },
      },
      select: { id: true, path: true },
    }),
    allowance,
  );

  if (words.length === 0) {
    return;
  }

  const now = new Date();

  await prisma.$transaction([
    // Words from an earlier batch whose test was never taken: the test
    // page's own batch (see getTestQueueForCourse) has moved on, so they
    // join the review schedule now rather than dropping out of it for good.
    prisma.userWordProgress.updateMany({
      where: {
        userId: user.id,
        lastSeenAt: null,
        nextReviewAt: null,
        skipped: false,
        stage: { lt: MAX_STAGE },
        introducedAt: { lt: new Date(now.getTime() - LEARN_BATCH_WINDOW_MS) },
      },
      data: { nextReviewAt: nextReviewAtForStage(1, now) },
    }),
    prisma.userWordProgress.createMany({
      data: words.map((word) => ({
        userId: user.id,
        wordId: word.id,
        stage: 1,
        // Not on the review schedule until it's been answered in its
        // post-learn test, which sets its first review 15 minutes out (see
        // `recordAnswer` in lib/actions/vocab.ts) — or until the next batch
        // is learnt without its test being taken (above).
        nextReviewAt: null,
      })),
      skipDuplicates: true,
    }),
  ]);

  await bumpStreak(user.id, course.id, new Date());
}

// Quiz-only, never introduces new words — the "Test yourself" half of the
// learn/quiz pair. Pool is every word *anywhere in the course*, vocab and
// grammar together, that's been learned but never yet answered
// (`lastSeenAt: null`) — not filtered to currently-active decks, since
// deactivating a deck after learning some of its words shouldn't hide their
// pending quiz. For vocab, each word gets exactly two questions (one
// multiple-choice, one typed — see `buildTypedQuestion`), so a fresh
// 3-word learn batch always produces 6 questions. Grammar matches that: two
// questions per point (see `buildGrammarQuizQuestions`) — fill-in-the-blanks
// from its examples where it has them — so a 3-point batch is 6 too,
// however many example sentences each point has. Both kinds are shuffled
// together into one
// quiz; each question carries its own `path` (see the QuizQuestion variants
// in lib/definitions.ts) so the UI can label which is which. Either way,
// answering these never advances the word's stage (see `recordAnswer`'s
// `advancesStage` in lib/actions/vocab.ts) — the first answer only puts the
// word on the review schedule, its first review 15 minutes later (see
// `introduceLearnWords`). A word drops out of this pool the
// moment its first question is answered and from then on is governed
// entirely by its stage/`nextReviewAt` — i.e. by `getReviewQueue` below.
// The quiz only ever covers *one* learn batch — otherwise any earlier batch
// that was learnt but never quizzed would pile into this one. `wordIds`
// (passed from the Learn session's "Start quiz" button) names the batch
// explicitly; without it, it falls back to the most recently learnt batch
// (a batch's rows share one `introducedAt`, since `getLearnQueueForCourse`
// creates them in a single `createMany`). Skipped words are always
// excluded: they go straight to Mastered and are never quizzed.
// How far back from the most recently learnt word the quiz looks for the
// rest of its batch, when it isn't told which words to cover.
const LEARN_BATCH_WINDOW_MS = 30 * 60 * 1000;

export const getTestQueueForCourse = cache(
  async (courseSlug: string, wordIds?: string[]): Promise<QuizQuestion[]> => {
    const { user, course, useUs } = await requireEnrolledCourse(courseSlug);

    const freshWhere = {
      userId: user.id,
      lastSeenAt: null,
      skipped: false,
      word: {
        languageDeck: { courseId: course.id, active: true, ...testDeckFilter(user) },
        active: true,
      },
    } as const;

    let batchFilter: { wordId: { in: string[] } } | { introducedAt: { gte: Date } };
    if (wordIds && wordIds.length > 0) {
      batchFilter = { wordId: { in: wordIds } };
    } else {
      // Words are committed one "Got it" at a time (see
      // `introduceLearnWords`), so a batch shares no single timestamp —
      // it's the fresh words learnt shortly before the latest one.
      const latest = await prisma.userWordProgress.findFirst({
        where: freshWhere,
        orderBy: { introducedAt: "desc" },
        select: { introducedAt: true },
      });
      if (!latest) {
        return [];
      }
      batchFilter = {
        introducedAt: { gte: new Date(latest.introducedAt.getTime() - LEARN_BATCH_WINDOW_MS) },
      };
    }

    const freshProgress = await prisma.userWordProgress.findMany({
      where: { ...freshWhere, ...batchFilter },
      include: {
        word: {
          include: {
            forms: { orderBy: { position: "asc" } },
            examples: { orderBy: { position: "asc" } },
            alternateAnswers: { select: { value: true } },
          },
        },
      },
    });

    if (freshProgress.length === 0) {
      return [];
    }

    const grammarWords = freshProgress
      .filter((progress) => progress.word.path === "grammar")
      .map((progress) => ({ ...withPreferredSpelling(progress.word, useUs), path: "grammar" as const }));
    const vocabWords = freshProgress
      .filter((progress) => progress.word.path === "vocab")
      .map((progress) => ({ ...withPreferredSpelling(progress.word, useUs), path: "vocab" as const }));

    const grammarPool =
      grammarWords.length > 0 ? await loadGrammarPool(course, user) : null;
    const grammarQuestions = grammarWords.flatMap((word) =>
      buildGrammarQuizQuestions(word, course, grammarPool),
    );

    let vocabQuestions: QuizQuestion[] = [];
    if (vocabWords.length > 0) {
      const distractorPool = await prisma.word.findMany({
        where: {
          languageDeck: { courseId: course.id, active: true, isLessonItems: false, ...testDeckFilter(user) },
          path: "vocab",
          active: true,
        },
        select: {
          id: true,
          term: true,
          usSpelling: true,
          translation: true,
          romanization: true,
          languageDeckId: true,
          imageKey: true,
          audioFemaleKey: true,
          audioMaleKey: true,
        },
      });
      const distractorWords = distractorPool.map((word) => ({
        ...withPreferredSpelling(word, useUs),
        path: "vocab" as const,
      }));

      vocabQuestions = vocabWords.flatMap((word) => [
        buildMultipleChoiceQuestion(word, distractorWords, course),
        buildTypedQuestion(word, course),
      ]);
    }

    // Each with what it's checked against, so the test grades it in the
    // browser the moment Check is pressed (see AnswerSpec) — from the word
    // as stored, as the action recording the answer reads it. Custom
    // questions have none, and are checked by the server.
    const wordsById = new Map(freshProgress.map((progress) => [progress.wordId, progress.word]));
    const withSpecs = [...grammarQuestions, ...vocabQuestions].map((question) => {
      const word = wordsById.get(question.wordId);
      const answerSpec = word
        ? reviewAnswerSpec(question, { ...word, targetLanguage: course.targetLanguage }, useUs)
        : null;
      return answerSpec ? { ...question, answerSpec } : question;
    });

    return withInlineSvgs(shuffle(withSpecs));
  },
);

// A user's words that are in a course's review queue at all — shared by
// the review session, the course-home summary and the "words ready to
// review" notifier, so they always agree. Every learnt, not-yet-mastered
// word that's on the schedule: a word joins it once it's been answered in
// its post-learn test — its first review 15 minutes after that — or, if
// the test was never taken, when the next batch is learnt (see
// `introduceLearnWords`), so it can't drop out of the schedule for good.
// Answering it in review marks it seen, which also takes it out of the
// pending quiz (see `getTestQueueForCourse`).
function reviewableWhere(profile: { id: string; role: string }, courseId: string) {
  return {
    userId: profile.id,
    stage: { lt: MAX_STAGE },
    word: {
      languageDeck: { courseId, active: true, ...testDeckFilter(profile) },
      active: true,
    },
  } as const;
}

// Once a word is due, words coming due within this long after it are
// reviewed with it — so a run of words learnt a minute apart arrives as one
// review, not one word now and another a minute later. Kept in step with
// DUE_GRACE_MS in components/vocab/review-card.tsx.
const DUE_GRACE_MS = 5 * 60 * 1000;

// The latest `nextReviewAt` that counts as due right now: `now`, or — when
// at least one word is already due — `now` plus DUE_GRACE_MS (see above).
async function dueCutoff(reviewable: ReturnType<typeof reviewableWhere>, now: Date): Promise<Date> {
  const anyDue = await prisma.userWordProgress.findFirst({
    where: { ...reviewable, nextReviewAt: { lte: now } },
    select: { id: true },
  });
  return anyDue ? new Date(now.getTime() + DUE_GRACE_MS) : now;
}

// One review queue per *course* — combining every deck's vocab and grammar
// together, not scoped to currently-active decks (an already-learned word
// stays reviewable even if its deck is later deactivated). Course-home-page
// summary card: just a count of words due right now plus the earliest
// upcoming due time (for a "next review in ..." hint when nothing's due),
// not the full question set — building that is deferred to
// `getReviewQueue`, only once the learner actually starts a session.
export const getReviewQueueSummary = cache(
  async (courseSlug: string): Promise<ReviewQueueSummary> => {
    const { user, course } = await requireEnrolledCourse(courseSlug);
    const now = new Date();
    const reviewable = reviewableWhere(user, course.id);

    const cutoff = await dueCutoff(reviewable, now);
    const [dueCount, next, upcomingDue] = await Promise.all([
      prisma.userWordProgress.count({
        where: { ...reviewable, nextReviewAt: { lte: cutoff } },
      }),
      prisma.userWordProgress.findFirst({
        where: { ...reviewable, nextReviewAt: { not: null } },
        orderBy: { nextReviewAt: "asc" },
        select: { nextReviewAt: true },
      }),
      upcomingDueTimes(reviewable, cutoff),
    ]);

    return { dueCount, nextDueAt: next?.nextReviewAt ?? null, upcomingDue };
  },
);

// When words in the review queue come due over the next day, soonest first
// — so the page can bump its "words due" count at exactly those moments
// rather than polling (see useLiveDueCount). Capped: past a day, or a few
// hundred words, a fresh page load is soon enough.
const UPCOMING_WINDOW_MS = 24 * 60 * 60 * 1000;
const MAX_UPCOMING = 300;

async function upcomingDueTimes(
  reviewable: ReturnType<typeof reviewableWhere>,
  now: Date,
): Promise<Date[]> {
  const rows = await prisma.userWordProgress.findMany({
    where: {
      ...reviewable,
      nextReviewAt: { gt: now, lte: new Date(now.getTime() + UPCOMING_WINDOW_MS) },
    },
    orderBy: { nextReviewAt: "asc" },
    select: { nextReviewAt: true },
    take: MAX_UPCOMING,
  });
  return rows.flatMap((row) => (row.nextReviewAt ? [row.nextReviewAt] : []));
}

export type ReviewDueStatus = {
  slug: string;
  title: string;
  dueCount: number;
  // Due times over the next day (see upcomingDueTimes).
  upcomingDue: Date[];
  // The next time a word *becomes* due (strictly in the future), so the
  // notifier knows when to check again; null when nothing's scheduled.
  nextUpcomingAt: Date | null;
};

// Every enrolled course's review count, for the "words ready to review"
// toast (see ReviewDueNotifier). Polled from the client in the background,
// so it quietly returns nothing — never redirects — for a signed-out user
// or one without access.
export async function getReviewDueStatus(): Promise<ReviewDueStatus[]> {
  const profile = await getProfile();
  if (!profile?.hasAccess) return [];

  const now = new Date();
  const enrollments = await prisma.courseEnrollment.findMany({
    where: { userId: profile.id, unenrolledAt: null, course: { active: true } },
    orderBy: { course: { position: "asc" } },
    select: { course: { select: { id: true, slug: true, title: true } } },
  });

  return Promise.all(
    enrollments.map(async ({ course }) => {
      const reviewable = reviewableWhere(profile, course.id);
      const cutoff = await dueCutoff(reviewable, now);
      const [dueCount, upcoming, upcomingDue] = await Promise.all([
        prisma.userWordProgress.count({ where: { ...reviewable, nextReviewAt: { lte: cutoff } } }),
        prisma.userWordProgress.findFirst({
          where: { ...reviewable, nextReviewAt: { gt: cutoff } },
          orderBy: { nextReviewAt: "asc" },
          select: { nextReviewAt: true },
        }),
        upcomingDueTimes(reviewable, cutoff),
      ]);
      return {
        slug: course.slug,
        title: course.title,
        dueCount,
        upcomingDue,
        nextUpcomingAt: upcoming?.nextReviewAt ?? null,
      };
    }),
  );
}

// Admin-only "dev mode" debug view for the course home page — every word
// tracked anywhere in this course's review queue (learning or mastered,
// quizzed or not), not just the due count `getReviewQueueSummary` shows, so
// an admin can see exactly what's queued and when each word becomes due.
// Scoped to the viewing admin's own progress, same as everything else on
// the page — this is "what's in my queue," not a cross-user report.
// Silently returns an empty list for a non-admin caller rather than
// redirecting, since this is a data helper for an optional page section,
// not a page of its own.
export const getReviewQueueDebug = cache(
  async (courseSlug: string): Promise<ReviewQueueDebugEntry[]> => {
    const profile = await requireProfile();

    if (profile.role !== "admin") {
      return [];
    }

    const { user, course } = await requireEnrolledCourse(courseSlug);

    const progress = await prisma.userWordProgress.findMany({
      where: {
        userId: user.id,
        word: {
          languageDeck: { courseId: course.id, active: true },
          active: true,
        },
      },
      include: { word: { select: { term: true, translation: true } } },
      orderBy: [{ nextReviewAt: "asc" }],
    });

    return progress.map((entry) => ({
      wordId: entry.wordId,
      term: entry.word.term,
      translation: entry.word.translation,
      stage: entry.stage,
      stageName: stageInfo(entry.stage).nameEn,
      lastSeenAt: entry.lastSeenAt,
      nextReviewAt: entry.nextReviewAt,
    }));
  },
);

// The scheduled review session itself — every word due right now
// (`nextReviewAt <= now`, stage below Mastered) anywhere in the course,
// vocab or grammar, one typed question each (see `buildTypedQuestion`; the
// review queue never asks multiple choice, unlike the post-learn quiz
// above).
export const getReviewQueue = cache(
  async (courseSlug: string): Promise<QuizQuestion[]> => {
    const { user, course, useUs } = await requireEnrolledCourse(courseSlug);

    const reviewable = reviewableWhere(user, course.id);
    const dueProgress = await prisma.userWordProgress.findMany({
      where: {
        ...reviewable,
        nextReviewAt: { lte: await dueCutoff(reviewable, new Date()) },
      },
      include: {
        word: {
          include: {
            forms: { orderBy: { position: "asc" } },
            examples: { orderBy: { position: "asc" } },
            alternateAnswers: { select: { value: true } },
            lesson: { select: { id: true, title: true, titleSource: true } },
          },
        },
      },
    });

    if (dueProgress.length === 0) {
      return [];
    }

    // A lesson's review card is asked as written (see lessonCardQuestion).
    const cardQuestions = new Map<string, QuizQuestion>();
    for (const progress of dueProgress) {
      const question = lessonCardQuestion(progress.word);
      if (question) cardQuestions.set(progress.wordId, question);
    }

    const grammarPool = dueProgress.some((progress) => progress.word.path === "grammar")
      ? await loadGrammarPool(course, user)
      : null;

    return withInlineSvgs(
      shuffle(
        dueProgress.map((progress) => {
          const card = cardQuestions.get(progress.wordId);
          if (card) return card;
          const question = buildTypedQuestion(
            {
              ...withPreferredSpelling(progress.word, useUs),
              path: progress.word.path as "vocab" | "grammar",
            },
            course,
            grammarPool,
          );
          // What it's checked against, so the review can grade it in the
          // browser straight away (see AnswerSpec) — from the word as
          // stored, as the action recording the answer reads it.
          const answerSpec = reviewAnswerSpec(
            question,
            { ...progress.word, targetLanguage: course.targetLanguage },
            useUs,
          );
          return answerSpec ? { ...question, answerSpec } : question;
        }),
      ),
    );
  },
);

// Admins' "Preview review" on the deck page: the ways this word can come
// up in the review queue — buildTypedQuestion picks one at random each
// time, so it's asked a handful of times and the different ones kept (a
// lesson's review card is only ever asked as written). Each carries its
// answerSpec, so the preview grades in the browser without recording
// anything. Shown in the course's default (UK) spelling.
const REVIEW_PREVIEW_TRIES = 24;
const REVIEW_PREVIEW_MAX = 6;

export async function getAdminReviewPreview(wordId: string): Promise<QuizQuestion[]> {
  const profile = await requireAdminProfile();

  const word = await prisma.word.findUnique({
    where: { id: wordId },
    include: {
      forms: { orderBy: { position: "asc" } },
      examples: { orderBy: { position: "asc" } },
      alternateAnswers: { select: { value: true } },
      lesson: { select: { id: true, title: true, titleSource: true } },
      languageDeck: {
        select: { course: { select: { id: true, targetLanguage: true, sourceLanguage: true } } },
      },
    },
  });
  if (!word) return [];

  const card = lessonCardQuestion(word);
  if (card) return [card];

  const course = word.languageDeck.course;
  const grammarPool = word.path === "grammar" ? await loadGrammarPool(course, profile) : null;
  const questionWord = { ...word, path: word.path as "vocab" | "grammar" };

  const seen = new Set<string>();
  const questions: QuizQuestion[] = [];
  for (let i = 0; i < REVIEW_PREVIEW_TRIES && questions.length < REVIEW_PREVIEW_MAX; i += 1) {
    const question = buildTypedQuestion(questionWord, course, grammarPool);
    // The same way of asking, whatever order its options came in.
    const key = JSON.stringify({
      kind: question.kind,
      direction: "direction" in question ? question.direction : null,
      formId: "formId" in question ? question.formId : null,
      cloze: "clozeExampleId" in question ? question.clozeExampleId : null,
      prompt: "prompt" in question ? question.prompt : null,
    });
    if (seen.has(key)) continue;
    seen.add(key);
    const answerSpec = reviewAnswerSpec(
      question,
      { ...word, targetLanguage: course.targetLanguage },
      false,
    );
    questions.push(answerSpec ? { ...question, answerSpec } : question);
  }
  return withInlineSvgs(questions);
}

// A lesson review card's word (see syncReviewCards in lib/lessons.ts) as
// its question: the card as the lesson builder wrote it, its options
// shuffled. Null for any other word, or a card that can't be asked.
function lessonCardQuestion(word: {
  id: string;
  lessonCard: Prisma.JsonValue | null;
  lesson: { id: string; title: string; titleSource: string } | null;
}): LessonCardQuestion | null {
  if (!word.lessonCard || !word.lesson) return null;
  const parsed = ReviewCardSchema.safeParse(word.lessonCard);
  if (!parsed.success || !playableQuestion(parsed.data)) return null;
  const card = parsed.data;
  return {
    kind: "lesson-card",
    wordId: word.id,
    path: "vocab",
    card,
    options: card.kind === "choice" ? shuffle(card.options.filter(Boolean)) : [],
    lesson: word.lesson,
  };
}

// The spec a review or test question is graded against (see AnswerSpec), matching
// the action that records it: submitMarkedClozeAnswer, submitFormAnswer,
// submitTypedAnswer or submitAnswer. Null for anything else.
function reviewAnswerSpec(
  question: QuizQuestion,
  word: SpecWord & { examples: { id: string; en: string; ja: string }[] },
  useUs: boolean,
): AnswerSpec | null {
  switch (question.kind) {
    case "type-form":
    case "form-choice": {
      if (question.kind === "type-form" && question.clozeExampleId) {
        const example = word.examples.find((entry) => entry.id === question.clozeExampleId);
        if (!example) return null;
        return markedClozeSpec(
          word.targetLanguage === "en" ? example.en : example.ja,
          word.alternateAnswers.map((alt) => alt.value),
        );
      }
      return question.formId === null ? termClozeSpec(word, useUs) : formClozeSpec(word, question.formId, useUs);
    }
    case "type-answer":
      return typedAnswerSpec(word, question.direction, useUs);
    case "multiple-choice":
      return choiceSpec(word, question.direction, useUs);
    default:
      return null;
  }
}

export async function bumpStreak(userId: string, courseId: string, now: Date) {
  const enrollment = await prisma.courseEnrollment.findUniqueOrThrow({
    where: { userId_courseId: { userId, courseId } },
    select: {
      currentStreak: true,
      longestStreak: true,
      lastActivityDate: true,
    },
  });

  const updated = applyDailyActivity(enrollment, now);

  if (updated === enrollment) {
    return;
  }

  await prisma.courseEnrollment.update({
    where: { userId_courseId: { userId, courseId } },
    data: {
      currentStreak: updated.currentStreak,
      longestStreak: updated.longestStreak,
      lastActivityDate: updated.lastActivityDate,
    },
  });
}

type QuestionWord = {
  id: string;
  term: string;
  translation: string;
  romanization: string | null;
  languageDeckId: string;
  imageKey?: string | null;
  audioFemaleKey?: string | null;
  audioMaleKey?: string | null;
  // The originating languageDeck's path, carried onto every question this word
  // produces (see the QuizQuestion variants in lib/definitions.ts) so Test
  // and Review — which now pool vocab and grammar together — can label
  // each question. Distractor-pool candidates carry it too (unused there,
  // just structurally required) since they share this type.
  path: "vocab" | "grammar";
  // Only populated for the reviewed word itself (never for distractor-pool
  // candidates) — cross-referenced against `examples` to build fill-in-the-
  // blank "cloze" questions.
  forms?: { id: string; value: string }[];
  examples?: {
    id?: string;
    en: string;
    ja: string;
    romanization: string | null;
    enHighlight?: string | null;
    jaHighlight?: string | null;
  }[];
};

// The word's examples with any grammar marks (see lib/grammar-marks.ts)
// taken out, for the form and term clozes, which find their own blank.
function unmarkedExamples(word: QuestionWord) {
  return (word.examples ?? []).map((example) => ({
    ...example,
    en: stripGrammarMarks(example.en),
    ja: stripGrammarMarks(example.ja),
  }));
}

// A grammar point's examples written with "&&&" blanks (see
// lib/grammar-marks.ts), as cloze questions — every blank typed in its own
// box. Only where the blanks can be typed (an English sentence, not a
// Cantonese one); the rest of the word's examples are left to the
// form-based clozes.
function buildMarkedClozeQuestions(
  word: QuestionWord,
  course: { targetLanguage: string; sourceLanguage: string },
): QuizQuestion[] {
  if (word.path !== "grammar") return [];
  const englishIsTarget = course.targetLanguage === "en";
  return (word.examples ?? []).flatMap((example) => {
    const target = englishIsTarget ? example.en : example.ja;
    const translation = englishIsTarget ? example.ja : example.en;
    const answers = inputAnswers(target);
    if (!example.id || answers.length === 0 || !answers.every(isLatinTypeable)) return [];
    const translationHighlight = englishIsTarget ? example.jaHighlight : example.enHighlight;
    const plainTranslation = stripGrammarMarks(translation);
    return [
      {
        kind: "type-form" as const,
        wordId: word.id,
        path: word.path,
        formId: null,
        clozeExampleId: example.id,
        clozeInputs: answers.length,
        clozeBlankWords: 1,
        clozeSentence: blankInputs(target),
        // With its "&&&"/"$$" marks, for the card to draw as the learn
        // card does (green and dashed boxes).
        clozeSentenceJa: translation,
        clozeHighlightJa:
          translationHighlight && plainTranslation.includes(translationHighlight)
            ? translationHighlight
            : null,
        clozeRomanization: null,
        targetLanguage: course.targetLanguage,
        image: wordImagePath(word),
      },
    ];
  });
}

// Distractors lean heavily toward the word's own category: 2 of the 3 come
// from the same languageDeck and 1 from elsewhere in the course, so together with
// the correct answer (always same-category) 3 of the 4 options share a
// category — close to the requested 4-out-of-5 split, given there are only
// 4 options on screen. Falls back to whatever's left in the course when a
// category is too small to fill on its own.
const SAME_CATEGORY_DISTRACTORS = 2;
const OTHER_CATEGORY_DISTRACTORS = 1;

function buildMultipleChoiceQuestion(
  word: QuestionWord,
  pool: QuestionWord[],
  course: { targetLanguage: string; sourceLanguage: string },
): QuizQuestion {
  const direction: QuizDirection =
    Math.random() < 0.5 ? "term-to-translation" : "translation-to-term";
  const showingTerm = direction === "translation-to-term";

  // No pictures on the options: the prompt shows the word's picture, so
  // matching it to an option's picture would give the answer away.
  const toOption = (candidate: QuestionWord): QuizOption =>
    showingTerm
      ? { text: plainTerm(candidate.term), romanization: candidate.romanization, audio: wordAudio(candidate) }
      : { text: candidate.translation, romanization: null, audio: null };

  // The same word can sit in more than one deck (食 "eat" in Actions and
  // 食 "to eat" in Stage 1), and different words can share a meaning — so
  // no option may repeat the right answer's term or any of its meanings,
  // or another option's. Meanings compare without case, bracketed notes or
  // a leading "to" ("to eat" is "eat").
  const meaningsOf = (candidate: QuestionWord) =>
    candidate.translation
      .split(/[,/、，]/)
      .map((reading) =>
        reading
          .replace(/[(（][^)）]*[)）]/g, "")
          .trim()
          .toLowerCase()
          .replace(/^to\s+/, ""),
      )
      .filter(Boolean);
  const taken = new Set([word.term.trim(), ...meaningsOf(word)]);
  const clashes = (candidate: QuestionWord) =>
    taken.has(candidate.term.trim()) || meaningsOf(candidate).some((meaning) => taken.has(meaning));
  const take = (candidate: QuestionWord) => {
    taken.add(candidate.term.trim());
    for (const meaning of meaningsOf(candidate)) taken.add(meaning);
  };

  const rest = pool.filter((candidate) => candidate.id !== word.id);
  const sameCategory = shuffle(
    rest.filter(
      (candidate) => candidate.languageDeckId === word.languageDeckId,
    ),
  );
  const otherCategory = shuffle(
    rest.filter(
      (candidate) => candidate.languageDeckId !== word.languageDeckId,
    ),
  );

  // Up to `count` from `candidates` that clash with nothing taken so far.
  const picked: QuestionWord[] = [];
  const pickFrom = (candidates: QuestionWord[], count: number) => {
    for (const candidate of candidates) {
      if (count === 0) return;
      if (picked.includes(candidate) || clashes(candidate)) continue;
      picked.push(candidate);
      take(candidate);
      count -= 1;
    }
  };

  pickFrom(sameCategory, SAME_CATEGORY_DISTRACTORS);
  pickFrom(otherCategory, OTHER_CATEGORY_DISTRACTORS);
  if (picked.length < 3) pickFrom(shuffle(rest), 3 - picked.length);

  const distractors = picked.map(toOption);

  return {
    kind: "multiple-choice",
    wordId: word.id,
    path: word.path,
    direction,
    prompt: direction === "term-to-translation" ? plainTerm(word.term) : word.translation,
    promptRomanization:
      direction === "term-to-translation" ? word.romanization : null,
    targetLanguage: course.targetLanguage,
    options: shuffle([toOption(word), ...distractors]),
    image: wordImagePath(word),
    promptAudio: direction === "term-to-translation" ? wordAudio(word) : null,
  };
}

// Grammar from the rest of the course, for a non-Latin-script grammar
// point's questions: the forms to offer as wrong answers in a form-choice
// cloze (see buildClozeQuestion), and whole grammar points as distractors
// for the multiple-choice fallback when it has no cloze content at all.
// Loaded once per quiz by the queue builders, only when they have grammar
// to ask about.
type GrammarPool = {
  // Every grammar form's value, with its romanization where the examples
  // can supply one (see romanizeFromExamples).
  forms: Map<string, string | null>;
  words: QuestionWord[];
};

async function loadGrammarPool(
  course: { id: string; targetLanguage: string },
  profile: { role: string },
): Promise<GrammarPool> {
  const courseId = course.id;
  const words = await prisma.word.findMany({
    where: {
      languageDeck: { courseId, active: true, ...testDeckFilter(profile) },
      path: "grammar",
      active: true,
    },
    select: {
      id: true,
      term: true,
      translation: true,
      romanization: true,
      languageDeckId: true,
      imageKey: true,
      audioFemaleKey: true,
      audioMaleKey: true,
      forms: { select: { value: true } },
      examples: { select: { en: true, ja: true, romanization: true } },
    },
  });

  const forms = new Map<string, string | null>();
  for (const word of words) {
    for (const form of word.forms) {
      if (forms.get(form.value)) continue;
      forms.set(
        form.value,
        romanizeFromExamples(form.value, word.examples, course.targetLanguage),
      );
    }
  }

  return {
    forms,
    words: words.map((word) => ({
      id: word.id,
      term: word.term,
      translation: word.translation,
      romanization: word.romanization,
      languageDeckId: word.languageDeckId,
      imageKey: word.imageKey,
      path: "grammar" as const,
    })),
  };
}

const FORM_CHOICE_OPTION_COUNT = 4;

// The right answer plus up to three wrong ones — the word's own other forms
// first (個 against 隻), since those are the ones worth telling apart, then
// other grammar points' forms from the course (係 against 喺).
function buildFormChoiceOptions(
  answer: string,
  ownForms: string[],
  pool: string[],
): string[] {
  const others = [
    ...shuffle(ownForms.filter((value) => value !== answer)),
    ...shuffle(pool.filter((value) => value !== answer && !ownForms.includes(value))),
  ];
  return shuffle([answer, ...new Set(others)].slice(0, FORM_CHOICE_OPTION_COUNT));
}

// One cloze match as a question. A Latin-script answer is typed; anything
// else (a Cantonese 係) can't be typed on an ordinary keyboard, so it's
// picked from options instead — as long as there's something to pick
// between.
function buildClozeQuestion(
  word: QuestionWord,
  match: ClozeMatch,
  course: { targetLanguage: string; sourceLanguage: string },
  grammarPool: GrammarPool | null,
): QuizQuestion {
  const ownForms = (word.forms ?? []).map((form) => form.value);
  const answer =
    match.formId === null
      ? word.term
      : (word.forms?.find((form) => form.id === match.formId)?.value ?? word.term);

  const base = {
    wordId: word.id,
    path: word.path,
    formId: match.formId,
    clozeBlankWords: isLatinTypeable(answer) ? answer.trim().split(/\s+/).length : 1,
    clozeSentence: match.sentence,
    clozeSentenceJa: match.translation,
    clozeHighlightJa:
      match.translationHighlight ?? findTranslationSpan(word.translation, match.translation),
    clozeRomanization: match.romanization,
    targetLanguage: course.targetLanguage,
    image: wordImagePath(word),
  };

  if (!isLatinTypeable(answer)) {
    const options = buildFormChoiceOptions(answer, ownForms, [
      ...(grammarPool?.forms.keys() ?? []),
    ]);
    if (options.length > 1) {
      return {
        kind: "form-choice",
        ...base,
        options: options.map((text) => ({
          text,
          romanization:
            romanizeFromExamples(text, word.examples ?? [], course.targetLanguage) ??
            grammarPool?.forms.get(text) ??
            null,
        })),
      };
    }
  }

  return { kind: "type-form", ...base };
}

// A non-Latin-script grammar point with no cloze content can't fall back
// to a typed question the way everything else does: the term can't be
// typed, and its translation is a whole explanation ("Say that someone
// is…"), not something to type from memory. It's asked as multiple choice
// against the course's other grammar points instead.
function grammarChoiceFallback(
  word: QuestionWord,
  course: { targetLanguage: string; sourceLanguage: string },
  grammarPool: GrammarPool | null,
): QuizQuestion | null {
  if (word.path !== "grammar" || isLatinTypeable(word.term) || !grammarPool) return null;
  if (!grammarPool.words.some((candidate) => candidate.id !== word.id)) return null;
  return buildMultipleChoiceQuestion(word, grammarPool.words, course);
}

// The typed counterpart to `buildMultipleChoiceQuestion` — prefers a
// fill-in-the-blank cloze question built from the word's own forms/examples
// when one exists (reusing the admin-authored example-sentence content),
// then one blanking the term itself out of an example, falling back to a
// generic "type the term/translation" question for words with no form
// data. Used both for the typed half of the post-learn quiz and,
// exclusively, for every review-queue question. "Typed" loosely: a cloze
// with a non-Latin answer, and a non-Latin grammar point with no cloze at
// all, are asked with options instead (see buildClozeQuestion and
// grammarChoiceFallback).
function buildTypedQuestion(
  word: QuestionWord,
  course: { targetLanguage: string; sourceLanguage: string },
  grammarPool: GrammarPool | null = null,
): QuizQuestion {
  // A grammar example written with "&&&" blanks is asked as it's written.
  const marked = shuffle(buildMarkedClozeQuestions(word, course))[0];
  if (marked) return marked;

  const clozeByForm = findClozeMatchesByForm(
    word.forms ?? [],
    unmarkedExamples(word),
    course.targetLanguage,
  );

  // No form appears in any example — try blanking the term itself instead
  // (e.g. "I have ___ pencils" for "four"). Only for a Latin-script term:
  // a Cantonese vocab word already has its romanized typed question below,
  // and form-choice options are drawn from grammar, not vocab.
  const match =
    pickRandomClozeMatch(clozeByForm) ??
    (isLatinTypeable(word.term)
      ? shuffle(findTermClozeMatches(word.term, unmarkedExamples(word), course.targetLanguage))[0]
      : undefined);

  if (match) {
    return buildClozeQuestion(word, match, course, grammarPool);
  }

  const choiceFallback = grammarChoiceFallback(word, course, grammarPool);
  if (choiceFallback) return choiceFallback;

  // A word whose term isn't Latin-typeable can only be typed *back* (the
  // translation-to-term direction) when its romanization is a full
  // transliteration of the term — true for vocab, not for grammar (see
  // isLatinTypeable in lib/language.ts). Otherwise translation-to-term is
  // skipped entirely rather than asking for an untypeable answer.
  const termIsTypeable = isLatinTypeable(word.term);
  const canTypeTermBack =
    termIsTypeable || (word.path === "vocab" && Boolean(word.romanization));

  const direction: QuizDirection = !canTypeTermBack
    ? "term-to-translation"
    : Math.random() < 0.5
      ? "term-to-translation"
      : "translation-to-term";

  const answerRomanized = direction === "translation-to-term" && !termIsTypeable;

  return {
    kind: "type-answer",
    wordId: word.id,
    path: word.path,
    direction,
    prompt: direction === "term-to-translation" ? plainTerm(word.term) : word.translation,
    promptRomanization:
      direction === "term-to-translation" ? word.romanization : null,
    answerRomanized,
    targetLanguage: course.targetLanguage,
    image: wordImagePath(word),
    promptAudio: direction === "term-to-translation" ? wordAudio(word) : null,
  };
}

const GRAMMAR_QUIZ_QUESTIONS = 2;

// A freshly-learned grammar point's post-learn quiz questions — two, like
// a vocab word's, however many examples it has (see `getTestQueue`).
// Fill-in-the-blanks first, spread across its forms before repeating one
// ("There is", then "There are") and never reusing a sentence. With only
// one to make, the second is multiple choice on what the pattern means,
// against the course's other grammar points; with none, it's whatever
// `buildTypedQuestion` falls back to.
function buildGrammarQuizQuestions(
  word: QuestionWord,
  course: { targetLanguage: string; sourceLanguage: string },
  grammarPool: GrammarPool | null,
): QuizQuestion[] {
  // Examples written with "&&&" blanks come first, as written.
  const marked = shuffle(buildMarkedClozeQuestions(word, course)).slice(0, GRAMMAR_QUIZ_QUESTIONS);
  if (marked.length === GRAMMAR_QUIZ_QUESTIONS) return marked;

  const clozeByForm = findClozeMatchesByForm(
    word.forms ?? [],
    unmarkedExamples(word),
    course.targetLanguage,
  );

  // Round-robin across forms: one match from each, then a second from
  // each, and so on — skipping any sentence already used.
  const perForm = [...clozeByForm.values()].map((matches) => shuffle(matches));
  const picked: ClozeMatch[] = [];
  const usedSentences = new Set<string>();
  for (let round = 0; picked.length < GRAMMAR_QUIZ_QUESTIONS; round++) {
    const candidates = shuffle(perForm).flatMap((matches) => matches[round] ?? []);
    if (candidates.length === 0) break;
    for (const match of candidates) {
      if (picked.length === GRAMMAR_QUIZ_QUESTIONS) break;
      if (usedSentences.has(match.translation)) continue;
      usedSentences.add(match.translation);
      picked.push(match);
    }
  }

  if (picked.length === 0 && marked.length === 0) {
    return [buildTypedQuestion(word, course, grammarPool)];
  }

  const questions = [
    ...marked,
    ...picked.map((match) => buildClozeQuestion(word, match, course, grammarPool)),
  ].slice(0, GRAMMAR_QUIZ_QUESTIONS);
  const hasOtherGrammar = grammarPool?.words.some((candidate) => candidate.id !== word.id);
  if (questions.length < GRAMMAR_QUIZ_QUESTIONS && grammarPool && hasOtherGrammar) {
    questions.push(buildMultipleChoiceQuestion(word, grammarPool.words, course));
  }

  return questions;
}

function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

// The word on the home page hero's lesson signboard (see HeroScene): one
// with both voices recorded, word and example, so "Listen" plays a real
// person. Picked by id; null if it's gone or loses its recordings, and the
// board falls back to a word without them.
const HERO_LESSON_WORD_ID = "23c43fa3-1cb5-4fca-a3df-bea40806c06c"; // "person", Stage 1

export type HeroLessonWord = {
  term: string;
  translation: string;
  wordType: WordType | null;
  deckTitle: string;
  image: string;
  audio: WordAudio;
  example: { en: string; ja: string; enHighlight: string | null; jaHighlight: string | null; audio: WordAudio | null } | null;
};

export async function getHeroLessonWord(): Promise<HeroLessonWord | null> {
  "use cache";
  cacheLife("hours");

  const word = await prisma.word.findUnique({
    where: { id: HERO_LESSON_WORD_ID },
    select: {
      term: true,
      translation: true,
      wordType: true,
      imageKey: true,
      audioFemaleKey: true,
      audioMaleKey: true,
      active: true,
      languageDeck: { select: { title: true } },
      examples: {
        orderBy: { position: "asc" },
        take: 1,
        select: { en: true, ja: true, enHighlight: true, jaHighlight: true, audioFemaleKey: true, audioMaleKey: true },
      },
    },
  });
  const audio = word && wordAudio(word);
  if (!word || !word.active || !audio) return null;

  const [example] = word.examples;
  return {
    term: word.term,
    translation: word.translation,
    wordType: word.wordType as WordType | null,
    deckTitle: word.languageDeck.title,
    image: wordImagePath(word),
    audio,
    example: example
      ? {
          en: example.en,
          ja: example.ja,
          enHighlight: example.enHighlight,
          jaHighlight: example.jaHighlight,
          audio: wordAudio(example),
        }
      : null,
  };
}

// The course's vocabulary decks for the home page's decks section (see
// Decks): the core, released ones the deck library lists by level, with
// their tags, cover and word count. Cached, so a visit costs no query.
export type ShowcaseDeckRow = {
  id: string;
  title: string;
  tags: string[];
  levels: number[];
  words: number;
  cover: string | null;
};

export async function getShowcaseDecks(courseSlug: string): Promise<ShowcaseDeckRow[]> {
  "use cache";
  cacheLife("hours");

  const decks = await prisma.languageDeck.findMany({
    where: {
      course: { slug: courseSlug },
      active: true,
      isStarter: false,
      isLessonItems: false,
      tier: "core",
      ...RELEASED_DECK,
      words: { some: { active: true, path: "vocab" } },
    },
    orderBy: { position: "asc" },
    select: {
      id: true,
      title: true,
      tags: true,
      levels: true,
      coverImageKey: true,
      _count: { select: { words: { where: { active: true } } } },
    },
  });
  return decks
    .filter((deck) => deck.levels.length > 0)
    .map((deck) => ({
      id: deck.id,
      title: deck.title,
      tags: deck.tags,
      levels: [...deck.levels].sort((a, b) => a - b),
      words: deck._count.words,
      cover: deckCoverImagePath(deck),
    }));
}
