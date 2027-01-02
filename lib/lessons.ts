import "server-only";

import { redirect } from "next/navigation";
import { withinAllowance } from "@/lib/access";
import { imageUrl } from "@/lib/bunny";
import {
  bumpStreak,
  getActiveDeckIds,
  getLearningAllowance,
  requireAdminProfile,
  requireEnrolledCourse,
} from "@/lib/dal";
import { testDeckFilter } from "@/lib/deck-visibility";
import { LessonDraftSchema } from "@/lib/lesson-schema";
import {
  isRightAnswer,
  playableQuestion,
  questionCount,
  type LessonBlock,
  type LessonDraft,
  type LessonReviewWord,
} from "@/lib/lesson-types";
import { prisma } from "@/lib/prisma";
import { nextReviewAtForStage } from "@/lib/srs";
import { scheduleWeeklyCrownCheck } from "@/lib/weekly-crown";

// Hand-built lessons on a deck (see Lesson in prisma/schema.prisma and
// section 90 of supabase/schema.sql): the admin builder's reads, the
// learner's reads, and what finishing one does.

// A lesson's blocks as saved. Checked again on the way out, so a row
// edited by hand can't break the pages — anything unreadable is dropped.
function readBlocks(json: unknown): LessonBlock[] {
  const parsed = LessonDraftSchema.shape.blocks.safeParse(json);
  return parsed.success ? (parsed.data as LessonBlock[]) : [];
}

// Each recording's URL, by key — imageUrl needs the server's settings, so
// they're worked out here and handed to the page.
function audioUrls(blocks: LessonBlock[]): Record<string, string> {
  const urls: Record<string, string> = {};
  for (const block of blocks) {
    if (block.type === "audio" && block.audioKey) urls[block.audioKey] = imageUrl(block.audioKey);
  }
  return urls;
}

export type LessonSummary = {
  id: string;
  title: string;
  titleSource: string;
  published: boolean;
  xpReward: number;
  blocks: number;
  questions: number;
  // Learner lists only: whether they've finished it.
  completed?: boolean;
};

const SUMMARY_SELECT = {
  id: true,
  title: true,
  titleSource: true,
  published: true,
  xpReward: true,
  blocks: true,
} as const;

function toSummary(lesson: {
  id: string;
  title: string;
  titleSource: string;
  published: boolean;
  xpReward: number;
  blocks: unknown;
}) {
  const blocks = readBlocks(lesson.blocks);
  return {
    id: lesson.id,
    title: lesson.title,
    titleSource: lesson.titleSource,
    published: lesson.published,
    xpReward: lesson.xpReward,
    blocks: blocks.length,
    questions: questionCount(blocks),
  };
}

// --- Admin ------------------------------------------------------------------

// A deck's lessons for its admin page, drafts included, in order.
export async function getAdminDeckLessons(languageDeckId: string): Promise<LessonSummary[]> {
  await requireAdminProfile();
  const lessons = await prisma.lesson.findMany({
    where: { languageDeckId },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: SUMMARY_SELECT,
  });
  return lessons.map(toSummary);
}

export type AdminLesson = {
  id: string;
  draft: LessonDraft;
  audioUrls: Record<string, string>;
  reviewWords: LessonReviewWord[];
  deck: { id: string; title: string };
  course: { slug: string; title: string; targetLanguage: string; sourceLanguage: string };
};

// One lesson for the builder.
export async function getAdminLesson(lessonId: string): Promise<AdminLesson | null> {
  await requireAdminProfile();
  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    include: {
      languageDeck: {
        select: {
          id: true,
          title: true,
          course: { select: { slug: true, title: true, targetLanguage: true, sourceLanguage: true } },
        },
      },
    },
  });
  if (!lesson) return null;

  const blocks = readBlocks(lesson.blocks);
  const words = await prisma.word.findMany({
    where: { id: { in: lesson.reviewWordIds } },
    select: { id: true, term: true, translation: true, languageDeck: { select: { title: true } } },
  });
  const byId = new Map(words.map((word) => [word.id, word]));

  return {
    id: lesson.id,
    draft: {
      title: lesson.title,
      titleSource: lesson.titleSource ?? "",
      xpReward: lesson.xpReward,
      requireAllCorrect: lesson.requireAllCorrect ?? false,
      published: lesson.published,
      reviewWordIds: lesson.reviewWordIds.filter((id) => byId.has(id)),
      blocks,
    },
    audioUrls: audioUrls(blocks),
    // In the order they were picked.
    reviewWords: lesson.reviewWordIds.flatMap((id) => {
      const word = byId.get(id);
      return word ? [{ id, term: word.term, translation: word.translation, deck: word.languageDeck.title }] : [];
    }),
    deck: { id: lesson.languageDeck.id, title: lesson.languageDeck.title },
    course: lesson.languageDeck.course,
  };
}

// The course's hidden deck of lesson review cards, made the first time
// it's needed. Active and released (the review queue only takes words
// from those — see reviewableWhere in lib/dal.ts), but never listed: every
// learner-facing deck list leaves `isLessonItems` decks out.
export async function ensureLessonItemsDeck(courseId: string): Promise<string> {
  const existing = await prisma.languageDeck.findFirst({
    where: { courseId, isLessonItems: true },
    select: { id: true },
  });
  if (existing) return existing.id;

  const last = await prisma.languageDeck.aggregate({ where: { courseId }, _max: { position: true } });
  const deck = await prisma.languageDeck.create({
    data: {
      courseId,
      title: "Lesson cards",
      position: (last._max.position ?? 0) + 1,
      isLessonItems: true,
      tier: "extra",
    },
    select: { id: true },
  });
  return deck.id;
}

// Keeps a lesson's own review cards in step with its translation rows: a
// word in the hidden deck for each row marked for review (made, or
// updated in place so learners keep their progress on it), and any it
// made before for rows since removed or unmarked switched off — out of
// the review queue, history kept. Returns the blocks with each row's
// `wordId` filled in.
export async function syncLessonCards(lessonId: string, courseId: string, blocks: LessonBlock[]): Promise<LessonBlock[]> {
  const wanted = blocks.flatMap((block) =>
    block.type === "translations" ? block.items.filter((item) => item.review && item.target && item.source) : [],
  );
  const existing = await prisma.word.findMany({ where: { lessonId }, select: { id: true } });
  const existingIds = new Set(existing.map((word) => word.id));
  if (wanted.length === 0 && existing.length === 0) return blocks;

  const deckId = await ensureLessonItemsDeck(courseId);
  const last = await prisma.word.aggregate({ where: { languageDeckId: deckId }, _max: { position: true } });
  let position = last._max.position ?? 0;

  const wordIdFor = new Map<string, string>();
  for (const item of wanted) {
    if (item.wordId && existingIds.has(item.wordId)) {
      await prisma.word.update({
        where: { id: item.wordId },
        data: { term: item.target, translation: item.source, active: true },
      });
      wordIdFor.set(item.id, item.wordId);
    } else {
      position += 1;
      const word = await prisma.word.create({
        data: {
          languageDeckId: deckId,
          lessonId,
          term: item.target,
          translation: item.source,
          path: "vocab",
          position,
        },
        select: { id: true },
      });
      wordIdFor.set(item.id, word.id);
    }
  }

  const kept = new Set(wordIdFor.values());
  const dropped = [...existingIds].filter((id) => !kept.has(id));
  if (dropped.length > 0) {
    await prisma.word.updateMany({ where: { id: { in: dropped } }, data: { active: false } });
  }

  return blocks.map((block) =>
    block.type === "translations"
      ? {
          ...block,
          items: block.items.map((item) => ({ ...item, wordId: wordIdFor.get(item.id) ?? null })),
        }
      : block,
  );
}

// --- Learners ---------------------------------------------------------------

// Where a learner may open a lesson: published, on a deck they can see.
async function learnerLessonWhere(courseSlug: string) {
  const { user, course } = await requireEnrolledCourse(courseSlug);
  return {
    user,
    course,
    where: {
      published: true,
      languageDeck: {
        courseId: course.id,
        active: true,
        isStarter: false,
        isLessonItems: false,
        ...testDeckFilter(user),
      },
    },
  };
}

// A deck's published lessons, each marked done or not.
export async function getDeckLessons(courseSlug: string, deckId: string): Promise<LessonSummary[]> {
  const { user, where } = await learnerLessonWhere(courseSlug);
  const lessons = await prisma.lesson.findMany({
    where: { ...where, languageDeckId: deckId },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { ...SUMMARY_SELECT, completions: { where: { userId: user.id }, select: { completedAt: true } } },
  });
  return lessons.map((lesson) => ({ ...toSummary(lesson), completed: lesson.completions.length > 0 }));
}

export type LearnerLesson = {
  id: string;
  title: string;
  titleSource: string;
  xpReward: number;
  requireAllCorrect: boolean;
  blocks: LessonBlock[];
  audioUrls: Record<string, string>;
  completed: boolean;
  // How many items finishing it would put into the review queue.
  reviewItems: number;
  deck: { id: string; title: string };
  course: { slug: string; title: string };
  // The deck's next lesson, for "Next lesson" at the end.
  nextLessonId: string | null;
};

export async function getLearnerLesson(courseSlug: string, deckId: string, lessonId: string): Promise<LearnerLesson> {
  const { user, course, where } = await learnerLessonWhere(courseSlug);
  const lesson = await prisma.lesson.findFirst({
    where: { ...where, id: lessonId, languageDeckId: deckId },
    include: {
      languageDeck: { select: { id: true, title: true } },
      completions: { where: { userId: user.id }, select: { completedAt: true } },
    },
  });
  if (!lesson) redirect(`/dashboard/courses/${courseSlug}/decks/${deckId}`);

  const blocks = readBlocks(lesson.blocks);
  const siblings = await prisma.lesson.findMany({
    where: { ...where, languageDeckId: deckId },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { id: true },
  });
  const index = siblings.findIndex((sibling) => sibling.id === lesson.id);
  const cards = blocks.reduce(
    (sum, block) => sum + (block.type === "translations" ? block.items.filter((item) => item.review && item.wordId).length : 0),
    0,
  );

  return {
    id: lesson.id,
    title: lesson.title,
    titleSource: lesson.titleSource,
    xpReward: lesson.xpReward,
    requireAllCorrect: lesson.requireAllCorrect,
    blocks,
    audioUrls: audioUrls(blocks),
    completed: lesson.completions.length > 0,
    reviewItems: lesson.reviewWordIds.length + cards,
    deck: lesson.languageDeck,
    course: { slug: course.slug, title: course.title },
    nextLessonId: siblings[index + 1]?.id ?? null,
  };
}

export type NextLesson = {
  id: string;
  title: string;
  titleSource: string;
  deckId: string;
  deckTitle: string;
  xpReward: number;
  questions: number;
  // How many lessons are left in their active decks, this one included.
  remaining: number;
};

// The course page's "Next lesson" card: the first lesson they haven't
// finished in their active decks, in deck order, then lesson order. Null
// when there are none left (or none at all).
export async function getNextLesson(courseSlug: string): Promise<NextLesson | null> {
  const { user, course, where } = await learnerLessonWhere(courseSlug);
  const deckIds = await getActiveDeckIds(course.id, user.id);
  if (deckIds.length === 0) return null;

  const lessons = await prisma.lesson.findMany({
    where: { ...where, languageDeckId: { in: deckIds }, completions: { none: { userId: user.id } } },
    orderBy: [{ languageDeck: { position: "asc" } }, { position: "asc" }, { createdAt: "asc" }],
    select: { ...SUMMARY_SELECT, languageDeck: { select: { id: true, title: true } } },
  });
  const [first] = lessons;
  if (!first) return null;

  const summary = toSummary(first);
  return {
    id: first.id,
    title: first.title,
    titleSource: first.titleSource,
    deckId: first.languageDeck.id,
    deckTitle: first.languageDeck.title,
    xpReward: first.xpReward,
    questions: summary.questions,
    remaining: lessons.length,
  };
}

export type LessonCompleteResult = {
  // False when they'd already finished it: no XP or review items again.
  firstTime: boolean;
  xpAwarded: number;
  totalXp: number | null;
  reviewItemsAdded: number;
};

// Finishing a lesson. The first time only: their score is kept, the
// lesson's XP awarded, its review items — the picked course words and its
// own cards — put into their review queue (first review 15 minutes on,
// like a word just learnt; ones they already have are left alone, and a
// free learner's allowance still applies), and it counts as a day's
// activity for the streak.
export async function completeLessonFor(
  courseSlug: string,
  lessonId: string,
  score: { correct: number; total: number },
  answers: Record<string, string> = {},
): Promise<LessonCompleteResult> {
  const { user, course, where } = await learnerLessonWhere(courseSlug);
  const lesson = await prisma.lesson.findFirst({
    where: { ...where, id: lessonId },
    select: { id: true, xpReward: true, reviewWordIds: true, requireAllCorrect: true, blocks: true },
  });
  if (!lesson) throw new Error("No such lesson.");

  // Every answer right first, when the lesson asks for it — checked here
  // too, so it can't be skipped from the page.
  if (lesson.requireAllCorrect) {
    const questions = readBlocks(lesson.blocks).flatMap((block) =>
      block.type === "test" ? block.questions.filter(playableQuestion) : [],
    );
    const allRight = questions.every((question) => {
      const given = answers[question.id];
      return typeof given === "string" && isRightAnswer(question, given);
    });
    if (!allRight) throw new Error("Not every answer is right yet.");
  }

  const total = Math.max(0, Math.min(Math.floor(score.total), 500));
  const correct = Math.max(0, Math.min(Math.floor(score.correct), total));
  const created = await prisma.lessonCompletion.createMany({
    data: [{ userId: user.id, lessonId: lesson.id, correct, total }],
    skipDuplicates: true,
  });
  if (created.count === 0) {
    return { firstTime: false, xpAwarded: 0, totalXp: null, reviewItemsAdded: 0 };
  }

  const now = new Date();
  const candidates = await prisma.word.findMany({
    where: {
      active: true,
      OR: [{ id: { in: lesson.reviewWordIds } }, { lessonId: lesson.id }],
      languageDeck: { courseId: course.id, active: true, ...testDeckFilter(user) },
      progress: { none: { userId: user.id } },
    },
    select: { id: true, path: true },
  });
  const words = withinAllowance(candidates, await getLearningAllowance());

  const [, profile] = await prisma.$transaction([
    prisma.userWordProgress.createMany({
      data: words.map((word) => ({
        userId: user.id,
        wordId: word.id,
        stage: 1,
        lastSeenAt: now,
        nextReviewAt: nextReviewAtForStage(1, now),
      })),
      skipDuplicates: true,
    }),
    prisma.profile.update({
      where: { id: user.id },
      data: { xp: { increment: lesson.xpReward } },
      select: { xp: true },
    }),
    ...(lesson.xpReward > 0 ? [prisma.xpEvent.create({ data: { userId: user.id, amount: lesson.xpReward } })] : []),
  ]);
  if (lesson.xpReward > 0) scheduleWeeklyCrownCheck();
  await bumpStreak(user.id, course.id, now);

  return { firstTime: true, xpAwarded: lesson.xpReward, totalXp: profile.xp, reviewItemsAdded: words.length };
}

export type CompletedLesson = {
  id: string;
  title: string;
  titleSource: string;
  deckId: string;
  deckTitle: string;
  xpReward: number;
  completedAt: Date;
  correct: number;
  total: number;
};

// The lessons they've finished in this course, newest first — for the
// learnt words page (and the dev tools' "uncomplete").
export async function getCompletedLessons(courseSlug: string): Promise<CompletedLesson[]> {
  const { user, where } = await learnerLessonWhere(courseSlug);
  const completions = await prisma.lessonCompletion.findMany({
    where: { userId: user.id, lesson: where },
    orderBy: { completedAt: "desc" },
    select: {
      completedAt: true,
      correct: true,
      total: true,
      lesson: {
        select: {
          id: true,
          title: true,
          titleSource: true,
          xpReward: true,
          languageDeck: { select: { id: true, title: true } },
        },
      },
    },
  });
  return completions.map(({ lesson, completedAt, correct, total }) => ({
    id: lesson.id,
    title: lesson.title,
    titleSource: lesson.titleSource,
    deckId: lesson.languageDeck.id,
    deckTitle: lesson.languageDeck.title,
    xpReward: lesson.xpReward,
    completedAt,
    correct,
    total,
  }));
}

// Dev mode (admins only): forget they finished these lessons in this
// course — or all of them — so they can be played through again. The XP
// and review items from the first time stay.
export async function uncompleteLessonsFor(courseSlug: string, lessonIds: string[] | null): Promise<number> {
  await requireAdminProfile();
  const { user, course } = await requireEnrolledCourse(courseSlug);
  const removed = await prisma.lessonCompletion.deleteMany({
    where: {
      userId: user.id,
      lesson: { languageDeck: { courseId: course.id }, ...(lessonIds ? { id: { in: lessonIds } } : {}) },
    },
  });
  return removed.count;
}
