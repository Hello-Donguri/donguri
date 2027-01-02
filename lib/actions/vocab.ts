"use server";

import { revalidatePath } from "next/cache";
import { ReviewCardSchema } from "@/lib/lesson-schema";
import { isRightAnswer, rightAnswer } from "@/lib/lesson-types";
import {
  bumpStreak,
  ensureDeckActivations,
  introduceLearnWords,
  requireLearner,
} from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import {
  MAX_STAGE,
  nextReviewAtForStage,
  nextStageAfterAnswer,
  streakBonusXp,
  toUTCDateString,
} from "@/lib/srs";
import { parseDonguriConfig } from "@/lib/levels";
import { getLevelUpState } from "@/lib/avatar";
import { scheduleWeeklyCrownCheck } from "@/lib/weekly-crown";
import type { OptionMeaning, QuizDirection } from "@/lib/definitions";
import { plainTerm } from "@/lib/grammar-marks";
import { usesUsSpelling, withPreferredSpelling } from "@/lib/spelling";
import {
  RETRY_XP,
  choiceSpec,
  formClozeSpec,
  gradeAnswer,
  markedClozeSpec,
  termClozeSpec,
  typedAnswerSpec,
  type RetryReason,
  type SpecWord,
} from "@/lib/answer-check";

export type { RetryReason } from "@/lib/answer-check";

// The response for an answer being offered a retry — nothing is recorded
// yet, so the XP is just the learner's current total.
async function retryResponse(userId: string, retry: { reason: RetryReason; answer: string }) {
  const profile = await prisma.profile.findUniqueOrThrow({
    where: { id: userId },
    select: { xp: true },
  });
  return {
    correct: false,
    retry: retry.reason,
    correctAnswer: retry.answer,
    xp: profile.xp,
    alternatives: [],
    fullAnswer: null,
  };
}

// +1 XP per correct quiz answer (both multiple-choice and fill-in-the-form
// questions) — see `completeQuiz` below for the +5 perfect-quiz bonus on top
// of this. Returns the profile's new total so the caller can hand it
// straight to the client for the XP counter animation, without a second
// round trip.
async function awardXp(userId: string, amount: number): Promise<number> {
  if (amount === 0) {
    const profile = await prisma.profile.findUniqueOrThrow({
      where: { id: userId },
      select: { xp: true },
    });
    return profile.xp;
  }

  // Logged alongside the running total so "XP this week" can be summed
  // (see XpEvent in prisma/schema.prisma).
  const [profile] = await prisma.$transaction([
    prisma.profile.update({
      where: { id: userId },
      data: { xp: { increment: amount } },
      select: { xp: true },
    }),
    prisma.xpEvent.create({ data: { userId, amount } }),
  ]);
  // Did this take someone's #1 spot? Checked after the response.
  if (amount > 0) scheduleWeeklyCrownCheck();

  return profile.xp;
}

// Shared by `submitAnswer`/`submitFormAnswer`/`submitTypedAnswer`: records
// one answer's result — counts, `lastSeenAt`, XP — always. Stage transition
// (see the STAGES table in lib/srs.ts) only happens when `advancesStage` is
// true, i.e. only for an answer given in the *scheduled review queue*. The
// post-learn quiz deliberately does NOT advance stage: a word's first
// real review has to wait for its stage-1 `nextReviewAt` (set 15 minutes out
// by its first answer in that quiz) to actually pass — answering
// it twice correctly thirty seconds after learning it isn't evidence of
// retention over time, so it must not fast-forward the schedule. Without
// this split, a perfect post-learn quiz (2 correct answers) would silently
// jump a fresh word from stage 1 to stage 3, skipping its 4-hour and 1-day
// check-ins entirely — which is exactly the bug this parameter fixes.
// No `revalidatePath` here — this is invoked from the test/review routes
// themselves, and any revalidatePath call, no matter which path it targets,
// makes Next.js re-render *this* route in the same response (see
// node_modules/next/dist/docs/01-app/02-guides/server-actions.md). Since
// `getTestQueue`/`getReviewQueue` reshuffle the session randomly on every
// render, that would swap the current question out from under the user
// mid-session. The dashboard/decks pages read the session via cookies() and
// are already fully dynamic (staleTimes.dynamic defaults to 0), so they pick
// up the updated progress on their own next visit without on-demand
// revalidation.
async function recordAnswer(
  userId: string,
  wordId: string,
  correct: boolean,
  advancesStage: boolean,
  xpForCorrect = 1,
): Promise<{ xp: number }> {
  const progress = await prisma.userWordProgress.findUniqueOrThrow({
    where: { userId_wordId: { userId, wordId } },
    select: {
      stage: true,
      correctCount: true,
      incorrectCount: true,
      nextReviewAt: true,
      status: true,
      word: { select: { languageDeck: { select: { courseId: true } } } },
    },
  });

  const stage = advancesStage ? nextStageAfterAnswer(progress.stage, correct) : progress.stage;
  const mastered = advancesStage && stage >= MAX_STAGE && correct;
  // A word's first answer in its post-learn test puts it on the review
  // schedule (see `introduceLearnWords` in lib/dal.ts).
  const firstTested =
    !advancesStage && progress.nextReviewAt === null && progress.status !== "known" && progress.stage < MAX_STAGE;

  await prisma.userWordProgress.update({
    where: { userId_wordId: { userId, wordId } },
    data: {
      ...(advancesStage
        ? {
            stage,
            nextReviewAt: mastered ? null : nextReviewAtForStage(stage),
            status: mastered ? "known" : "learning",
          }
        : firstTested
          ? { nextReviewAt: nextReviewAtForStage(progress.stage) }
          : {}),
      correctCount: correct ? progress.correctCount + 1 : progress.correctCount,
      incorrectCount: correct ? progress.incorrectCount : progress.incorrectCount + 1,
      lastSeenAt: new Date(),
    },
  });

  // A scheduled review is logged (for the activity chart, review accuracy
  // and the streak — see ReviewEvent) and counts as the day's activity, so
  // reviewing alone keeps the streak going.
  if (advancesStage) {
    await Promise.all([
      prisma.reviewEvent.create({ data: { userId, wordId, correct } }),
      bumpStreak(userId, progress.word.languageDeck.courseId, new Date()),
    ]);
  }

  const xp = await awardXp(userId, correct ? xpForCorrect : 0);

  return { xp };
}

// Mostly the post-learn quiz (`advancesStage: false`). The review queue
// only asks multiple choice for a non-Latin-script grammar point with no
// cloze content (see grammarChoiceFallback in lib/dal.ts), and passes true.
export async function submitAnswer(
  wordId: string,
  direction: QuizDirection,
  selectedAnswer: string,
  advancesStage = false,
  // Every option on screen, so each one's meaning can be shown once it's
  // answered — looked up by text within the word's own course, the pool
  // the distractors were drawn from (see buildMultipleChoiceQuestion in
  // lib/dal.ts).
  optionTexts: string[] = [],
): Promise<{
  correct: boolean;
  correctAnswer: string;
  xp: number;
  meanings: Record<string, OptionMeaning>;
}> {
  const user = await requireLearner();

  const word = await prisma.word.findUniqueOrThrow({
    where: { id: wordId },
    select: {
      term: true,
      usSpelling: true,
      translation: true,
      romanization: true,
      languageDeck: { select: { courseId: true, course: { select: { targetLanguage: true } } } },
    },
  });

  // The options were shown in the learner's spelling (see
  // withPreferredSpelling); either spelling of the word is still it.
  const useUs = usesUsSpelling(user.spelling_preference, word.languageDeck.course.targetLanguage);
  const optionsAreTerms = direction === "translation-to-term";
  const { correct, correctAnswer } = gradeAnswer(
    choiceSpec({ ...word, path: "vocab", alternateAnswers: [], forms: [], targetLanguage: word.languageDeck.course.targetLanguage }, direction, useUs),
    selectedAnswer,
  );

  const { xp } = await recordAnswer(user.id, wordId, correct, advancesStage);

  const meaningOf = (option: {
    term: string;
    usSpelling: string | null;
    translation: string;
    romanization: string | null;
  }): OptionMeaning =>
    optionsAreTerms
      ? { text: option.translation, romanization: null }
      : { text: plainTerm(withPreferredSpelling(option, useUs).term), romanization: option.romanization };

  const optionWords =
    optionTexts.length > 0
      ? await prisma.word.findMany({
          where: {
            active: true,
            languageDeck: { courseId: word.languageDeck.courseId },
            ...(optionsAreTerms
              ? { OR: [{ term: { in: optionTexts } }, { usSpelling: { in: optionTexts } }] }
              : { translation: { in: optionTexts } }),
          },
          select: { term: true, usSpelling: true, translation: true, romanization: true },
        })
      : [];

  const meanings: Record<string, OptionMeaning> = {};
  for (const option of optionWords) {
    const text = optionsAreTerms ? plainTerm(withPreferredSpelling(option, useUs).term) : option.translation;
    meanings[text] ??= meaningOf(option);
  }
  // Two words can share a translation — the right answer always shows its
  // own word's meaning.
  meanings[correctAnswer] = meaningOf(word);

  return { correct, correctAnswer, xp, meanings };
}

// The typed counterpart to `submitAnswer`, for `TypeAnswerQuestion` — same
// term/translation fact, checked with `matchesTypedAnswer`'s trimmed,
// case-insensitive, comma-list-tolerant comparison instead of an exact
// option match (some translations carry more than one accepted reading,
// e.g. "こんにちは, もしもし"). The word's own alternate answers (see
// WordAlternateAnswer) aren't accepted, on whichever side is being typed:
// one of those comes back as a "synonym" retry (see synonymFor). The
// correct-answer shown back to the learner is just the first reading, not
// the full stored list. Shared by the quiz's typed half (`advancesStage: false`) and
// the review queue's fallback typed question for words with no cloze
// content (`advancesStage: true`).
// A nearly-right answer (a tone slip in Jyutping, a spelling slip in
// English — see retryFor) comes back with `retry` set and nothing recorded
// yet; the learner retypes it and the client sends that with `isRetry`,
// which is recorded as usual but only earns RETRY_XP if right.
export async function submitTypedAnswer(
  wordId: string,
  direction: QuizDirection,
  typedAnswer: string,
  advancesStage: boolean,
  isRetry = false,
): Promise<{
  correct: boolean;
  retry: RetryReason | null;
  correctAnswer: string;
  xp: number;
  alternatives: string[];
  fullAnswer: string | null;
}> {
  const user = await requireLearner();
  const word = await loadSpecWord(wordId);
  // Graded exactly as the review does in the browser (see gradeAnswer).
  const useUs = usesUsSpelling(user.spelling_preference, word.targetLanguage);
  const result = gradeAnswer(typedAnswerSpec(word, direction, useUs), typedAnswer, isRetry);
  if (result.retry) return retryResponse(user.id, result.retry);

  const { xp } = await recordAnswer(user.id, wordId, result.correct, advancesStage, isRetry ? RETRY_XP : 1);
  return {
    correct: result.correct,
    retry: null,
    correctAnswer: result.correctAnswer,
    xp,
    alternatives: result.alternatives,
    fullAnswer: result.fullAnswer,
  };
}

// A word as the answer specs need it (see SpecWord in lib/answer-check.ts).
async function loadSpecWord(wordId: string): Promise<SpecWord & { courseId: string }> {
  const word = await prisma.word.findUniqueOrThrow({
    where: { id: wordId },
    select: {
      term: true,
      usSpelling: true,
      translation: true,
      romanization: true,
      path: true,
      alternateAnswers: { select: { value: true } },
      forms: { select: { id: true, value: true }, orderBy: { position: "asc" } },
      languageDeck: { select: { course: { select: { id: true, targetLanguage: true } } } },
    },
  });
  const { languageDeck, ...rest } = word;
  return { ...rest, targetLanguage: languageDeck.course.targetLanguage, courseId: languageDeck.course.id };
}

// Checks a typed answer against a word form's value — trimmed and
// case-insensitive, so "Went"/"went "/"WENT" all count. A null `formId`
// means the blank was the word's own term (see findTermClozeMatches in
// lib/cloze.ts), checked against the term — one of its alternate answers
// is a "synonym" retry (see synonymFor). Shared by the
// quiz's cloze-preferred typed half (`advancesStage: false`) and the review
// queue's cloze question (`advancesStage: true`) — see `submitTypedAnswer`,
// including its spelling retry (`retry` / `isRetry`).
export async function submitFormAnswer(
  wordId: string,
  formId: string | null,
  typedAnswer: string,
  advancesStage: boolean,
  isRetry = false,
  // A multiple-choice cloze's options, so what each one means can be shown
  // once it's answered (see formOptionMeanings). Empty for a typed one.
  optionTexts: string[] = [],
): Promise<{
  correct: boolean;
  retry: RetryReason | null;
  correctAnswer: string;
  xp: number;
  alternatives?: string[];
  fullAnswer?: string | null;
  meanings?: Record<string, OptionMeaning>;
}> {
  const user = await requireLearner();
  const word = await loadSpecWord(wordId);
  const useUs = usesUsSpelling(user.spelling_preference, word.targetLanguage);
  // The term itself (formId null), or one of its forms — either spelling
  // counts, case, spacing and contractions don't matter (see gradeAnswer).
  const spec = formId === null ? termClozeSpec(word, useUs) : formClozeSpec(word, formId, useUs);
  if (!spec) throw new Error("Form does not belong to the given word.");
  const result = gradeAnswer(spec, typedAnswer, isRetry);
  if (result.retry) return retryResponse(user.id, result.retry);

  const { xp } = await recordAnswer(user.id, wordId, result.correct, advancesStage, isRetry ? RETRY_XP : 1);
  return {
    correct: result.correct,
    retry: null,
    correctAnswer: result.correctAnswer,
    xp,
    ...(formId === null ? { alternatives: result.alternatives, fullAnswer: result.fullAnswer } : {}),
    meanings: await formOptionMeanings(word.courseId, optionTexts),
  };
}

// A grammar example's "&&&" blanks (see buildMarkedClozeQuestions in
// lib/dal.ts), each typed in its own box: right only when every one is.
// Each blank is compared the same forgiving way as any typed form (case,
// spacing, contractions). `blanksCorrect` says which were right, so the
// card can mark each box.
export async function submitMarkedClozeAnswer(
  wordId: string,
  exampleId: string,
  typedAnswers: string[],
  advancesStage: boolean,
): Promise<{
  correct: boolean;
  retry: RetryReason | null;
  correctAnswer: string;
  correctAnswers: string[];
  blanksCorrect: boolean[];
  xp: number;
}> {
  const user = await requireLearner();
  const example = await prisma.wordExample.findUniqueOrThrow({
    where: { id: exampleId },
    select: {
      wordId: true,
      en: true,
      ja: true,
      word: {
        select: {
          alternateAnswers: { select: { value: true } },
          languageDeck: { select: { course: { select: { targetLanguage: true } } } },
        },
      },
    },
  });
  if (example.wordId !== wordId) throw new Error("Example does not belong to the given word.");

  const target = example.word.languageDeck.course.targetLanguage === "en" ? example.en : example.ja;
  const result = gradeAnswer(
    markedClozeSpec(target, example.word.alternateAnswers.map((alt) => alt.value)),
    typedAnswers,
  );
  // One of the pattern's alternate answers: nothing's recorded yet.
  if (result.retry) {
    return { ...(await retryResponse(user.id, result.retry)), correctAnswers: [], blanksCorrect: [] };
  }

  const { xp } = await recordAnswer(user.id, wordId, result.correct, advancesStage);
  return {
    correct: result.correct,
    retry: null,
    correctAnswer: result.correctAnswer,
    correctAnswers: result.correctAnswers ?? [],
    blanksCorrect: result.blanksCorrect ?? [],
    xp,
  };
}

// What each of a multiple-choice cloze's options means, for showing under
// them once it's answered — so the wrong ones teach something too. An
// option is a word (打 → "to hit") or a grammar pattern's form (之前 → the
// pattern's meaning); a word with exactly that text wins. Options with no
// match are left out.
async function formOptionMeanings(
  courseId: string,
  optionTexts: string[],
): Promise<Record<string, OptionMeaning>> {
  const texts = [...new Set(optionTexts.map((text) => text.trim()).filter(Boolean))].slice(0, 8);
  if (texts.length === 0) return {};

  const inCourse = { active: true, languageDeck: { courseId, active: true } };
  const [words, forms] = await Promise.all([
    prisma.word.findMany({
      where: { ...inCourse, term: { in: texts } },
      select: { term: true, translation: true },
    }),
    prisma.wordForm.findMany({
      where: { value: { in: texts }, word: inCourse },
      select: { value: true, word: { select: { translation: true } } },
    }),
  ]);

  const meanings: Record<string, OptionMeaning> = {};
  for (const form of forms) meanings[form.value] = { text: form.word.translation, romanization: null };
  for (const word of words) meanings[word.term] = { text: word.translation, romanization: null };
  return meanings;
}

// A lesson review card answered in a review (see LessonCardQuestion):
// checked against the card as saved, as the lesson checks it, then
// recorded like any review answer — it moves the card along its schedule.
export async function submitLessonCardAnswer(
  wordId: string,
  given: string,
): Promise<{ correct: boolean; correctAnswer: string; xp: number }> {
  const user = await requireLearner();
  const word = await prisma.word.findUniqueOrThrow({ where: { id: wordId }, select: { lessonCard: true } });
  const parsed = ReviewCardSchema.safeParse(word.lessonCard);
  if (!parsed.success) throw new Error("That isn't a lesson review card.");

  const correct = isRightAnswer(parsed.data, given);
  const { xp } = await recordAnswer(user.id, wordId, correct, true);
  return { correct, correctAnswer: rightAnswer(parsed.data), xp };
}

// Checks a selected option against a hand-authored question's correct index.
export async function submitCustomAnswer(
  wordId: string,
  questionId: string,
  selectedOption: string,
): Promise<{ correct: boolean; correctAnswer: string; xp: number }> {
  const user = await requireLearner();

  const question = await prisma.wordQuizQuestion.findUniqueOrThrow({
    where: { id: questionId },
    select: { options: true, correctIndex: true, wordId: true },
  });

  if (question.wordId !== wordId) {
    throw new Error("Question does not belong to the given word.");
  }

  const correctAnswer = question.options[question.correctIndex];
  // Trimmed and case-insensitive: this same check backs both the
  // multiple-choice presentation (an exact click, so this is a no-op) and
  // the free-typed one, where "Correct"/"correct "/"CORRECT" should all count.
  const correct = selectedOption.trim().toLowerCase() === correctAnswer.trim().toLowerCase();

  const { xp } = await recordAnswer(user.id, wordId, correct, false);

  return { correct, correctAnswer, xp };
}

// Called once when a test session's summary screen is reached. Awards a +5
// bonus only when every question in that session was answered correctly —
// the per-question +1 XP was already awarded (and server-verified) by
// `submitAnswer`/`submitFormAnswer` as each question was answered, so this
// only ever adds the bonus on top, never re-awards the base points. Also
// awards the streak bonus (see `streakBonusXp`) — once per UTC day per
// course, tracked via `lastStreakBonusDate` on the enrollment, so finishing
// several quizzes the same day only pays it out once.
// `initialXp` is the XP the learner had when the test session *started*
// (passed back from the client, which got it from the page that fetched the
// session) — comparing its level against the level after this quiz's XP
// (including both bonuses below) is how a level-up crossed during the
// session is detected, regardless of which bonus tipped it over.
export async function completeQuiz(
  courseSlug: string,
  initialXp: number,
  totalQuestions: number,
  correctCount: number,
): Promise<{
  xp: number;
  bonusAwarded: boolean;
  streakBonus: number;
  // A level reached that the learner hasn't been shown yet — null when
  // there's none, or it was already shown (e.g. by the course page after an
  // earlier session they left early), so it's never shown twice.
  levelUp: { newLevel: number } | null;
}> {
  const user = await requireLearner();

  const perfect = totalQuestions > 0 && correctCount === totalQuestions;

  const course = await prisma.course.findUniqueOrThrow({
    where: { slug: courseSlug },
    select: { id: true },
  });
  const enrollment = await prisma.courseEnrollment.findUniqueOrThrow({
    where: { userId_courseId: { userId: user.id, courseId: course.id } },
    select: { currentStreak: true, lastStreakBonusDate: true },
  });

  const today = new Date();
  const alreadyAwardedToday =
    enrollment.lastStreakBonusDate !== null &&
    toUTCDateString(enrollment.lastStreakBonusDate) === toUTCDateString(today);
  const streakBonus = alreadyAwardedToday ? 0 : streakBonusXp(enrollment.currentStreak);

  if (streakBonus > 0) {
    await prisma.courseEnrollment.update({
      where: { userId_courseId: { userId: user.id, courseId: course.id } },
      data: { lastStreakBonusDate: today },
    });
  }

  const xp = await awardXp(user.id, (perfect ? 5 : 0) + streakBonus);

  // Including a level crossed by an answer earlier in the session.
  const { level, levelUpUnseen } = await getLevelUpState(user.id, xp);

  // Deliberately NOT revalidating here (see `refreshDashboardHeader` below)
  // — a level-up modal may still be showing, and revalidating now was
  // exactly the bug: `revalidatePath(..., "layout")` invalidates the
  // *whole* dashboard layout, including the test/review page still mounted
  // underneath, so Next re-renders it with a fresh (now-empty) `quiz`
  // array a second or two later, which swaps that page over to its
  // "nothing left" empty state — unmounting TestSession/ReviewSession, and
  // the level-up modal along with it, out from under the learner mid-choice.
  return {
    xp,
    bonusAwarded: perfect,
    streakBonus,
    levelUp: levelUpUnseen ? { newLevel: level } : null,
  };
}

// The revalidation `completeQuiz` above deliberately skips — call this once
// the finished screen is truly done being looked at (immediately, if there
// was no level-up; from the level-up modal's `onDone`, if there was one).
// Keeps the header's XP badge (read from the shared dashboard layout)
// correct once the learner navigates away, without risking unmounting a
// still-visible modal the way calling it from inside `completeQuiz` did.
export async function refreshDashboardHeader(): Promise<void> {
  revalidatePath("/dashboard", "layout");
}

// Flags or unflags a word to revisit its lesson later (see getFlaggedWords
// in lib/dal.ts) — from a review question, or the course page's flagged
// list. Only the course page is revalidated, by its literal path: flagging
// mid-review must not re-render the review and swap its questions out (see
// submitAnswer), and the review page isn't that path.
export async function setWordFlag(courseSlug: string, wordId: string, flagged: boolean): Promise<void> {
  const user = await requireLearner();

  await prisma.userWordProgress.updateMany({
    where: { userId: user.id, wordId },
    data: { flaggedAt: flagged ? new Date() : null },
  });

  revalidatePath(`/dashboard/courses/${courseSlug}`);
}

// Called by LearnSession each time the learner clicks "Got it", to mark
// that one word as learnt — see `introduceLearnWords` in lib/dal.ts. Only
// then: the learn page itself is read-only, so opening or refreshing it
// learns nothing. Same reasoning as `submitAnswer` above for no
// revalidatePath: it would re-render the learn page and swap the batch out
// from under the user.
export async function learnWord(courseSlug: string, wordId: string): Promise<void> {
  await introduceLearnWords(courseSlug, [wordId]);
}

export async function skipWord(wordId: string): Promise<void> {
  const user = await requireLearner();

  await prisma.userWordProgress.upsert({
    where: { userId_wordId: { userId: user.id, wordId } },
    create: {
      userId: user.id,
      wordId,
      status: "known",
      skipped: true,
      stage: MAX_STAGE,
      nextReviewAt: null,
    },
    update: {
      status: "known",
      // A word they've already been taught stays counted against a free
      // allowance (see lib/access.ts) — otherwise learn-then-skip would
      // hand the slot back for something new.
      ...(user.tier === "member" && { skipped: true }),
      stage: MAX_STAGE,
      nextReviewAt: null,
    },
  });

  // Same reasoning as `submitAnswer` above — no revalidatePath here.
}

// The starter deck only gives guests their first words (see
// getStarterWordIds in lib/dal.ts) — it's never one a learner chooses,
// skips or restarts, though the deck lists already leave it out.
async function isStarterDeck(languageDeckId: string) {
  const deck = await prisma.languageDeck.findUnique({
    where: { id: languageDeckId },
    select: { isStarter: true },
  });
  return deck?.isStarter ?? false;
}

export async function skipLanguageDeck(languageDeckId: string): Promise<void> {
  const user = await requireLearner();
  if (await isStarterDeck(languageDeckId)) return;

  const words = await prisma.word.findMany({
    where: { languageDeckId },
    select: { id: true },
  });

  if (words.length === 0) {
    return;
  }

  await prisma.userWordProgress.createMany({
    data: words.map((word) => ({
      userId: user.id,
      wordId: word.id,
      status: "known",
      skipped: true,
      stage: MAX_STAGE,
      nextReviewAt: null,
    })),
    skipDuplicates: true,
  });

  await prisma.userWordProgress.updateMany({
    where: {
      userId: user.id,
      wordId: { in: words.map((word) => word.id) },
      status: { not: "known" },
    },
    // Same as skipWord: already-taught words stay counted against a free
    // allowance.
    data: {
      status: "known",
      ...(user.tier === "member" && { skipped: true }),
      stage: MAX_STAGE,
      nextReviewAt: null,
    },
  });

  // "page" scope (the default) only revalidates this exact path, not the
  // whole dashboard subtree — safe even if a practice session happens to be
  // open in another tab.
  revalidatePath("/dashboard");
}

// Turns a deck on/off in the user's personal "active decks" selection for a
// course (see getActiveDeckIds in lib/dal.ts) — upserts rather than
// creating/deleting the row, since `active` being a real column (not row
// presence) is what lets getActiveDeckIds tell "explicitly deactivated"
// apart from "never touched" even once every deck is off. A deck can hold
// vocab words, grammar points, or a mix (see the note on `Word.path` in
// prisma/schema.prisma) — activation is purely per-deck, not per content
// type.
export async function toggleDeckActivation(
  courseSlug: string,
  deckId: string,
  active: boolean,
): Promise<void> {
  const user = await requireLearner();
  if (await isStarterDeck(deckId)) return;

  await ensureDeckActivations(courseSlug);
  await prisma.userDeckActivation.upsert({
    where: { userId_languageDeckId: { userId: user.id, languageDeckId: deckId } },
    create: { userId: user.id, languageDeckId: deckId, active },
    update: { active },
  });

  revalidatePath(`/dashboard/courses/${courseSlug}`);
}

// Clears this user's progress on one deck's words so it can be learnt from
// scratch, and re-activates it so those words feed Learn again. Unlike
// `resetCourseProgress`, XP, streaks and review history are kept — that work
// still happened.
export async function restartDeck(courseSlug: string, deckId: string): Promise<void> {
  const user = await requireLearner();
  if (await isStarterDeck(deckId)) return;

  await ensureDeckActivations(courseSlug);

  await prisma.$transaction([
    prisma.userWordProgress.deleteMany({
      where: { userId: user.id, word: { languageDeckId: deckId } },
    }),
    prisma.userDeckActivation.upsert({
      where: { userId_languageDeckId: { userId: user.id, languageDeckId: deckId } },
      create: { userId: user.id, languageDeckId: deckId, active: true },
      update: { active: true },
    }),
  ]);

  revalidatePath(`/dashboard/courses/${courseSlug}`);
}

export async function resetCourseProgress(courseId: string): Promise<void> {
  const user = await requireLearner();

  await prisma.userWordProgress.deleteMany({
    where: { userId: user.id, word: { languageDeck: { courseId } } },
  });

  await prisma.courseEnrollment.update({
    where: { userId_courseId: { userId: user.id, courseId } },
    data: {
      currentStreak: 0,
      longestStreak: 0,
      lastActivityDate: null,
      lastStreakBonusDate: null,
    },
  });

  const profile = await prisma.profile.findUniqueOrThrow({
    where: { id: user.id },
    select: { donguriConfig: true },
  });
  const config = parseDonguriConfig(profile.donguriConfig);

  // XP history goes too, so "XP this week" can't exceed the reset total,
  // and this course's review history and daily-challenge attempts with its
  // progress — both feed the activity chart and the streak (see
  // getDailyActivityCounts / getCourseStreak in lib/dal.ts), so leaving
  // them kept the chart and the streak going after a reset.
  await Promise.all([
    prisma.xpEvent.deleteMany({ where: { userId: user.id } }),
    prisma.reviewEvent.deleteMany({
      where: { userId: user.id, word: { languageDeck: { courseId } } },
    }),
    prisma.dailyChallengeAttempt.deleteMany({ where: { userId: user.id, courseId } }),
    prisma.challengeConversation.deleteMany({ where: { userId: user.id, courseId } }),
    // Clothing is chosen with levels' picks, so it goes with the XP.
    prisma.userAvatarItem.deleteMany({ where: { userId: user.id } }),
  ]);

  await prisma.profile.update({
    where: { id: user.id },
    data: {
      xp: 0,
      // Back to level 0, so no level-up counts as seen any more. Other
      // hand-edited keys in the JSON blob are left alone.
      donguriConfig: { ...config, celebratedLevel: 0 },
    },
  });

  // "layout" scope too: the header's XP/level badge lives in the shared
  // dashboard layout, not just the vocab pages under this exact path.
  revalidatePath("/dashboard", "layout");
}
