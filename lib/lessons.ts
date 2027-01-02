import "server-only";

import { redirect } from "next/navigation";
import { withinAllowance } from "@/lib/access";
import { imageUrl } from "@/lib/bunny";
import { bumpStreak, getLearningAllowance, requireAdminProfile, requireEnrolledCourse } from "@/lib/dal";
import { LessonDraftSchema } from "@/lib/lesson-schema";
import {
  isRightAnswer,
  playableQuestion,
  questionCount,
  rightAnswer,
  type LessonBlock,
  type LessonDraft,
  type LessonPracticeSet,
  type LessonReviewCard,
} from "@/lib/lesson-types";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { nextReviewAtForStage } from "@/lib/srs";
import { scheduleWeeklyCrownCheck } from "@/lib/weekly-crown";

// Hand-built lessons in a course (see Lesson in prisma/schema.prisma and
// sections 90 and 94 of supabase/schema.sql): the admin builder's reads,
// the learner's reads, and what finishing one does.

// A lesson's blocks as saved. Checked again on the way out, so a row
// edited by hand can't break the pages — anything unreadable is dropped.
function readBlocks(json: unknown): LessonBlock[] {
  const parsed = LessonDraftSchema.shape.blocks.safeParse(json);
  return parsed.success ? (parsed.data as LessonBlock[]) : [];
}

function readPractice(json: unknown): LessonPracticeSet[] {
  const parsed = LessonDraftSchema.shape.practice.safeParse(json);
  return parsed.success ? (parsed.data as LessonPracticeSet[]) : [];
}

function readReviewCards(json: unknown): LessonReviewCard[] {
  const parsed = LessonDraftSchema.shape.reviewCards.safeParse(json);
  return parsed.success ? (parsed.data as LessonReviewCard[]) : [];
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
  reviewCards: number;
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
  reviewCards: true,
} as const;

function toSummary(lesson: {
  id: string;
  title: string;
  titleSource: string;
  published: boolean;
  xpReward: number;
  blocks: unknown;
  reviewCards: unknown;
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
    reviewCards: readReviewCards(lesson.reviewCards).filter(playableQuestion).length,
  };
}

// --- Admin ------------------------------------------------------------------

// A course's lessons for its admin page, drafts included, in order.
export async function getAdminCourseLessons(courseId: string): Promise<LessonSummary[]> {
  await requireAdminProfile();
  const lessons = await prisma.lesson.findMany({
    where: { courseId },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: SUMMARY_SELECT,
  });
  return lessons.map(toSummary);
}

export type AdminLesson = {
  id: string;
  draft: LessonDraft;
  audioUrls: Record<string, string>;
  course: { id: string; slug: string; title: string; targetLanguage: string; sourceLanguage: string };
};

// One lesson for the builder.
export async function getAdminLesson(lessonId: string): Promise<AdminLesson | null> {
  await requireAdminProfile();
  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    include: {
      course: { select: { id: true, slug: true, title: true, targetLanguage: true, sourceLanguage: true } },
    },
  });
  if (!lesson) return null;

  const blocks = readBlocks(lesson.blocks);
  return {
    id: lesson.id,
    draft: {
      title: lesson.title,
      titleSource: lesson.titleSource ?? "",
      xpReward: lesson.xpReward,
      requireAllCorrect: lesson.requireAllCorrect ?? false,
      published: lesson.published,
      blocks,
      practice: readPractice(lesson.practice),
      reviewCards: readReviewCards(lesson.reviewCards),
    },
    audioUrls: audioUrls(blocks),
    course: lesson.course,
  };
}

// The course's hidden deck of lesson review cards, made the first time
// it's needed. Active and released (the review queue only takes words
// from those — see reviewableWhere in lib/dal.ts), but never listed: every
// learner-facing deck list leaves `isLessonItems` decks out. Lesson study
// time is kept under it too (see app/api/study-time).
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

// Keeps a lesson's review cards in step with the words they're kept as:
// a word in the hidden deck for each card worth asking (made, or updated
// in place so learners keep their progress on it), with the question in
// `lessonCard`; any it made before for cards since removed are switched
// off — out of the review queue, history kept. Returns the cards with
// each one's `wordId` filled in.
export async function syncReviewCards(
  lessonId: string,
  courseId: string,
  cards: LessonReviewCard[],
): Promise<LessonReviewCard[]> {
  const wanted = cards.filter(playableQuestion);
  const existing = await prisma.word.findMany({ where: { lessonId }, select: { id: true } });
  const existingIds = new Set(existing.map((word) => word.id));
  if (wanted.length === 0 && existing.length === 0) return cards;

  const deckId = await ensureLessonItemsDeck(courseId);
  const last = await prisma.word.aggregate({ where: { languageDeckId: deckId }, _max: { position: true } });
  let position = last._max.position ?? 0;

  const wordIdFor = new Map<string, string>();
  for (const card of wanted) {
    const { wordId, ...question } = card;
    const data = { term: question.prompt, translation: rightAnswer(question), lessonCard: question, active: true };
    if (wordId && existingIds.has(wordId)) {
      await prisma.word.update({ where: { id: wordId }, data });
      wordIdFor.set(card.id, wordId);
    } else {
      position += 1;
      const word = await prisma.word.create({
        data: { ...data, languageDeckId: deckId, lessonId, path: "vocab", position },
        select: { id: true },
      });
      wordIdFor.set(card.id, word.id);
    }
  }

  const kept = new Set(wordIdFor.values());
  const dropped = [...existingIds].filter((id) => !kept.has(id));
  if (dropped.length > 0) {
    await prisma.word.updateMany({ where: { id: { in: dropped } }, data: { active: false } });
  }

  return cards.map((card) => ({ ...card, wordId: wordIdFor.get(card.id) ?? null }));
}

// --- Learners ---------------------------------------------------------------

// Where a learner may open a lesson: published, in this course.
async function learnerLessonWhere(courseSlug: string) {
  const { user, course } = await requireEnrolledCourse(courseSlug);
  return { user, course, where: { published: true, courseId: course.id } };
}

const LESSON_ORDER = [{ position: "asc" as const }, { createdAt: "asc" as const }];

// The course's published lessons, in order, each marked done or not — for
// the Lessons page.
export async function getCourseLessons(courseSlug: string): Promise<LessonSummary[]> {
  const { user, where } = await learnerLessonWhere(courseSlug);
  const lessons = await prisma.lesson.findMany({
    where,
    orderBy: LESSON_ORDER,
    select: { ...SUMMARY_SELECT, completions: { where: { userId: user.id }, select: { completedAt: true } } },
  });
  return lessons.map((lesson) => ({ ...toSummary(lesson), completed: lesson.completions.length > 0 }));
}

export type LearnerLesson = {
  id: string;
  title: string;
  titleSource: string;
  // Its place in the course's lessons, from 1.
  number: number;
  xpReward: number;
  requireAllCorrect: boolean;
  blocks: LessonBlock[];
  // "Test yourself" sets, for the tab beside the lesson (none: no tab).
  practice: LessonPracticeSet[];
  audioUrls: Record<string, string>;
  completed: boolean;
  // How many cards finishing it would put into the review queue.
  reviewItems: number;
  course: { slug: string; title: string };
  // The next lesson they haven't finished, for "Next lesson" at the end.
  nextLessonId: string | null;
};

export async function getLearnerLesson(courseSlug: string, lessonId: string): Promise<LearnerLesson> {
  const { user, course, where } = await learnerLessonWhere(courseSlug);
  const lessons = await prisma.lesson.findMany({
    where,
    orderBy: LESSON_ORDER,
    select: { id: true, completions: { where: { userId: user.id }, select: { completedAt: true } } },
  });
  const index = lessons.findIndex((entry) => entry.id === lessonId);
  const lesson =
    index === -1 ? null : await prisma.lesson.findUnique({ where: { id: lessonId } });
  if (!lesson) redirect(`/dashboard/courses/${courseSlug}/lessons`);

  const blocks = readBlocks(lesson.blocks);
  // The next unfinished one after this, wrapping round to any before it.
  const after = [...lessons.slice(index + 1), ...lessons.slice(0, index)];
  const next = after.find((entry) => entry.completions.length === 0);

  return {
    id: lesson.id,
    title: lesson.title,
    titleSource: lesson.titleSource,
    number: index + 1,
    xpReward: lesson.xpReward,
    requireAllCorrect: lesson.requireAllCorrect,
    blocks,
    practice: readPractice(lesson.practice),
    audioUrls: audioUrls(blocks),
    completed: lessons[index].completions.length > 0,
    reviewItems: readReviewCards(lesson.reviewCards).filter((card) => card.wordId && playableQuestion(card)).length,
    course: { slug: course.slug, title: course.title },
    nextLessonId: next?.id ?? null,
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
// lesson's XP awarded, its review cards put into their review queue (first review 15 minutes on,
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
    select: { id: true, xpReward: true, requireAllCorrect: true, blocks: true },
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
      lessonId: lesson.id,
      lessonCard: { not: Prisma.DbNull },
      languageDeck: { courseId: course.id },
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
        },
      },
    },
  });
  return completions.map(({ lesson, completedAt, correct, total }) => ({
    id: lesson.id,
    title: lesson.title,
    titleSource: lesson.titleSource,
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
      lesson: { courseId: course.id, ...(lessonIds ? { id: { in: lessonIds } } : {}) },
    },
  });
  return removed.count;
}
