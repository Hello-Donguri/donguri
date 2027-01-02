"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { SessionResults } from "@/components/vocab/session-results";
import { useRouter } from "next/navigation";
import {
  submitAnswer,
  submitFormAnswer,
  submitMarkedClozeAnswer,
  submitTypedAnswer,
  submitLessonCardAnswer,
  completeQuiz,
  refreshDashboardHeader,
} from "@/lib/actions/vocab";
import type { QuizQuestion } from "@/lib/definitions";
import { gradeAnswer } from "@/lib/answer-check";
import { useBackgroundSaves } from "@/lib/use-background-saves";
import {
  SpeakButton,
  ProgressSegments,
  ClozeCard,
  reducedSessionCardVariants,
  sessionCardVariants,
  FormChoiceOptions,
  useAnswerFocus,
  useEnterToContinue,
  MultipleChoiceOptions,
  RetryNote,
  isHalfXpRetry,
  retriedMessage,
  type PendingRetry,
  type ChoiceFeedback,
} from "@/components/vocab/session-ui";
import { DevRawExample } from "@/components/vocab/dev-raw-example";
import { WordImage } from "@/components/ui/word-image";
import { XpGainToast, type XpGain } from "@/components/xp/xp-gain-toast";
import { LiveScore } from "@/components/vocab/live-score";
import { announceReviewQueueChanged } from "@/lib/review-sync";
import { LevelUpModal } from "@/components/donguri/level-up-modal";
import { markLevelUpSeen } from "@/lib/actions/donguri";
import { Button } from "@/components/ui/button";
import { useLocale, useTranslations } from "@/components/i18n/locale-provider";
import { Jyutping, JyutpingInput } from "@/components/vocab/jyutping";
import { InlineLesson, LessonButton, loadLesson } from "@/components/vocab/word-lesson";
import { FlagButton } from "@/components/vocab/flag-button";
import { formatXp } from "@/lib/levels";
import { useAnswerSound } from "@/lib/use-answer-sound";
import { useStudyTime } from "@/lib/study-time";
import { Text } from "@/components/ui/text";
import { HUE_VAR_CLASSES, HUES, hueVars } from "@/components/ui/hue";
import Link from "next/link";
import { BookOpenText } from "lucide-react";
import { isRightAnswer, lessonTitleFor, rightAnswer } from "@/lib/lesson-types";

type ReviewSessionProps = {
  quiz: QuizQuestion[];
  courseSlug: string;
  initialXp: number;
  // An admin's preview of one word's review (see PreviewReviewButton):
  // graded in the browser, nothing recorded — no progress, XP, study time
  // or flags — and finishing calls `onClose` instead of the results screen.
  preview?: boolean;
  onClose?: () => void;
  // Words already flagged to revisit (see FlagButton), so each question
  // shows its flag as it stands.
  flaggedWordIds: string[];
};

type Feedback = ChoiceFeedback;

// The results screen's mascots — swap these for the final artwork.
const CORRECT_MASCOT = "/images/mascot.png";
const QUEUE_MASCOT = "/images/rabbit-reading.webp";

// The answer box: a blue-tinted border on a lighter background, and a clear
// focus ring, so where to type stands out from the card above it.
const ANSWER_FIELD_CLASS =
  "h-14 w-full rounded-2xl border-2 border-(--sticker-line-strong) bg-raised px-5 font-nunito text-lg font-bold text-sumi shadow-[3px_4px_0_0_var(--sticker-line)] outline-none transition placeholder:font-semibold placeholder:text-sumi-soft/70 hover:border-(--sticker) focus:border-(--sticker) focus:ring-4 focus:ring-(--sticker-band) disabled:opacity-60";

// The review's hue — raspberry, as its card on the course page.
const REVIEW_HUE = HUE_VAR_CLASSES.raspberry;
// Above this many words the progress pill shows a bar, not a segment each —
// more don't fit its small space (each segment and gap needs about 12px).
const MAX_SEGMENTS = 6;

type LevelUpInfo = { newLevel: number };

// One review queue per course (see `getReviewQueue` in lib/dal.ts), mixing
// due words from every deck's vocab and grammar together — not scoped to a
// single deck. Questions are typed — `type-form` (a cloze sentence) or
// `type-answer` (the plain term/translation prompt) — except where typing
// can't work: a cloze whose answer isn't Latin script is `form-choice`, and
// a non-Latin grammar point with no cloze content is `multiple-choice` (see
// buildTypedQuestion in lib/dal.ts).
// Nothing due when the learner arrives: straight back to the course (its
// review card says when the next word is due) rather than an empty screen.
function BackToCourse({ courseSlug }: { courseSlug: string }) {
  const router = useRouter();
  useEffect(() => {
    router.replace(`/dashboard/courses/${courseSlug}`);
  }, [router, courseSlug]);
  return null;
}

// Always rendered by the review page, even with nothing due, so a
// finished session's results stay on screen when the page re-renders
// underneath them with an empty queue (see refreshDashboardHeader). Which
// way it goes is decided once, on arrival — that later empty queue must
// not turn a finished session into a redirect.
export const ReviewSession = (props: ReviewSessionProps) => {
  const [nothingDue] = useState(props.quiz.length === 0 && !props.preview);
  return nothingDue ? (
    <BackToCourse courseSlug={props.courseSlug} />
  ) : (
    <ReviewSessionQuestions {...props} />
  );
};

const ReviewSessionQuestions = ({
  quiz: initialQuiz,
  courseSlug,
  initialXp,
  flaggedWordIds,
  preview = false,
  onClose,
}: ReviewSessionProps) => {
  // Fixed for the whole session — see the same note in TestSession.
  const [quiz] = useState(initialQuiz);
  const [flagged, setFlagged] = useState(() => new Set(flaggedWordIds));
  const t = useTranslations();
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const [quizIndex, setQuizIndex] = useState(0);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [typedAnswer, setTypedAnswer] = useState("");
  // A cloze with several blanks typed in place (see ClozeCard's `inputs`):
  // what's in each.
  const [blankAnswers, setBlankAnswers] = useState<string[]>([]);
  // A nearly-right answer being typed again (a tone or spelling slip).
  const [retry, setRetry] = useState<PendingRetry | null>(null);
  const [score, setScore] = useState({ correct: 0, incorrect: 0 });
  const [finished, setFinished] = useState(false);
  // XP when the session began, fixed: the page re-renders once it's over
  // (the header refresh) and hands down the new total as `initialXp`, which
  // made "XP earned" drop to zero.
  const [startXp] = useState(initialXp);
  const [xp, setXp] = useState(initialXp);
  // The last XP earned mid-session, for the pop-up that replaces an
  // always-visible counter.
  const [xpGain, setXpGain] = useState<XpGain | null>(null);
  const [bonusAwarded, setBonusAwarded] = useState(false);
  const [streakBonus, setStreakBonus] = useState(0);
  const [levelUpInfo, setLevelUpInfo] = useState<LevelUpInfo | null>(null);

  const question = quiz[quizIndex];
  // Time on each question (and its feedback) counts towards its word's deck.
  useStudyTime("review", finished || preview ? null : question?.wordId);

  // `getReviewQueue` (lib/dal.ts) only ever builds these four kinds via
  // `buildTypedQuestion`, plus lessons' review cards — narrowing here
  // (rather than a broader QuizQuestion prop type) is what lets the JSX
  // below access `clozeSentence`/`prompt`/etc. without a cast.
  if (
    question.kind !== "type-form" &&
    question.kind !== "type-answer" &&
    question.kind !== "form-choice" &&
    question.kind !== "multiple-choice" &&
    question.kind !== "lesson-card"
  ) {
    throw new Error(`ReviewSession received an unexpected question kind: ${question.kind}`);
  }

  // How many blanks a "&&&"-marked grammar cloze has — typed in the
  // sentence, every one needed before Check.
  const markedBlanks =
    question.kind === "type-form" && question.clozeExampleId ? (question.clozeInputs ?? 1) : 0;
  const answerReady =
    markedBlanks > 0
      ? Array.from({ length: markedBlanks }, (_, i) => blankAnswers[i] ?? "").every(
          (value) => value.trim() !== "",
        )
      : typedAnswer.trim() !== "";

  // Fetch this question's lesson in the background while it's being
  // answered, so it's ready to show the moment they get it wrong. A route
  // handler fetch at low priority, so it never holds up the answer itself.
  // (A lesson's review card has its lesson page instead.)
  const isLessonCard = question.kind === "lesson-card";
  useEffect(() => {
    if (!isLessonCard) loadLesson(courseSlug, question.wordId);
  }, [courseSlug, question.wordId, isLessonCard]);

  // Answers graded here and recorded in the background (see
  // useBackgroundSaves); each rise in XP pops up as it lands.
  const backgroundSaves = useBackgroundSaves(initialXp, (newXp, previous) => {
    if (newXp > previous) setXpGain({ from: previous, to: newXp, id: Date.now() });
    setXp(newXp);
  });
  const { settled, syncXp } = backgroundSaves;
  // A preview records nothing.
  const save: typeof backgroundSaves.save = preview ? () => {} : backgroundSaves.save;
  // The older path, for a question without a spec.
  const updateXp = (newXp: number) => {
    if (newXp > xp) setXpGain({ from: xp, to: newXp, id: Date.now() });
    setXp(newXp);
    syncXp(newXp);
  };

  const playAnswerSound = useAnswerSound();

  // Every answered question — not a near miss getting a second go.
  const recordResult = (correct: boolean) => {
    playAnswerSound(correct);
    setScore((current) => ({
      correct: current.correct + (correct ? 1 : 0),
      incorrect: current.incorrect + (correct ? 0 : 1),
    }));
    // The answer moved this word's next review — let other open tabs'
    // "words due" counts catch up (see ReviewCard).
    if (!preview) announceReviewQueueChanged(courseSlug);
  };

  // `skip` is the retry note's Skip: sent as an empty answer, which is
  // marked wrong with the answer shown (see RetryReason).
  const handleSubmit = async (skip = false) => {
    if (feedback || pending || (!skip && !answerReady)) return;

    // A lesson's typed review card: graded as the lesson grades it.
    if (question.kind === "lesson-card") {
      const answer = skip ? "" : typedAnswer;
      answerLessonCard(question.wordId, question.card, answer);
      return;
    }

    // Graded here and shown straight away; recorded in the background.
    const spec = question.answerSpec;
    if (spec) {
      const { wordId } = question;
      if (question.kind === "type-form" && question.clozeExampleId) {
        const exampleId = question.clozeExampleId;
        const answers = skip ? [] : [...blankAnswers];
        const result = gradeAnswer(spec, answers);
        // One of the pattern's alternate answers: another go, boxes cleared.
        if (result.retry) {
          setRetry({ answer: result.retry.answer, reason: result.retry.reason, typed: answers.join(" ") });
          setBlankAnswers([]);
          return;
        }
        setRetry(null);
        setFeedback({
          selected: answers.join(" "),
          correct: result.correct,
          correctAnswer: result.correctAnswer,
          correctAnswers: result.correctAnswers,
          blanksCorrect: result.blanksCorrect,
        });
        recordResult(result.correct);
        save(() => submitMarkedClozeAnswer(wordId, exampleId, answers, true));
        return;
      }
      if (question.kind === "type-form" || question.kind === "type-answer") {
        const answer = skip ? "" : typedAnswer;
        const halfXp = isHalfXpRetry(retry);
        const result = gradeAnswer(spec, answer, halfXp);
        // Nearly right, or another word or form: let them type it again.
        // Nothing's recorded for that, so there's nothing to send.
        if (result.retry) {
          setRetry({ answer: result.retry.answer, reason: result.retry.reason, typed: answer });
          setTypedAnswer("");
          return;
        }
        setFeedback({
          selected: answer,
          correct: result.correct,
          correctAnswer: result.correctAnswer,
          alternatives: result.alternatives,
          fullAnswer: result.fullAnswer,
          retried: halfXp && result.correct ? retry.reason : undefined,
        });
        setRetry(null);
        recordResult(result.correct);
        if (question.kind === "type-form") {
          const { formId } = question;
          save(() => submitFormAnswer(wordId, formId, answer, true, halfXp));
        } else {
          const { direction } = question;
          save(() => submitTypedAnswer(wordId, direction, answer, true, halfXp));
        }
        return;
      }
    }

    // A preview can't ask the server (that would record the answer):
    // say so, rather than grade it.
    if (preview) {
      setFeedback({
        selected: typedAnswer,
        correct: false,
        correctAnswer: t("review_session.preview_cant_check", "Can't be checked in a preview"),
      });
      return;
    }

    setPending(true);

    if (question.kind === "type-form" && question.clozeExampleId) {
      try {
        const result = await submitMarkedClozeAnswer(
          question.wordId,
          question.clozeExampleId,
          blankAnswers,
          true,
        );
        if (result.retry) {
          setRetry({ answer: result.correctAnswer, reason: result.retry, typed: blankAnswers.join(" ") });
          setBlankAnswers([]);
          return;
        }
        setRetry(null);
        setFeedback({
          selected: blankAnswers.join(" "),
          correct: result.correct,
          correctAnswer: result.correctAnswer,
          correctAnswers: result.correctAnswers,
          blanksCorrect: result.blanksCorrect,
        });
        recordResult(result.correct);
        updateXp(result.xp);
      } finally {
        setPending(false);
      }
      return;
    }

    const answer = skip ? "" : typedAnswer;
    try {
      const result =
        question.kind === "type-form"
          ? await submitFormAnswer(
              question.wordId,
              question.formId,
              answer,
              true,
              isHalfXpRetry(retry),
            )
          : question.kind === "type-answer"
            ? await submitTypedAnswer(
                question.wordId,
                question.direction,
                answer,
                true,
                isHalfXpRetry(retry),
              )
            : null;
      if (!result) return;

      // Nearly right, or another word or form: let them type it again.
      if (result.retry) {
        setRetry({ answer: result.correctAnswer, reason: result.retry, typed: answer });
        setTypedAnswer("");
        return;
      }

      setFeedback({
        selected: answer,
        correct: result.correct,
        correctAnswer: result.correctAnswer,
        alternatives: result.alternatives,
        fullAnswer: result.fullAnswer,
        retried: isHalfXpRetry(retry) && result.correct ? retry.reason : undefined,
      });
      setRetry(null);
      recordResult(result.correct);
      updateXp(result.xp);
    } finally {
      setPending(false);
    }
  };

  // A lesson's review card, either kind: shown right away, recorded in
  // the background (see submitLessonCardAnswer).
  const answerLessonCard = (wordId: string, card: Parameters<typeof isRightAnswer>[0], answer: string) => {
    const correct = isRightAnswer(card, answer);
    setFeedback({ selected: answer, correct, correctAnswer: rightAnswer(card) });
    recordResult(correct);
    save(() => submitLessonCardAnswer(wordId, answer));
  };

  const handleChoice = async (option: string) => {
    if (feedback || pending) return;

    if (question.kind === "lesson-card") {
      answerLessonCard(question.wordId, question.card, option);
      return;
    }

    // Graded here and shown straight away; what each option means arrives
    // with the background save.
    const spec = question.answerSpec;
    if (spec && (question.kind === "form-choice" || question.kind === "multiple-choice")) {
      const result = gradeAnswer(spec, option);
      const shown: Feedback = { selected: option, correct: result.correct, correctAnswer: result.correctAnswer };
      setFeedback(shown);
      recordResult(result.correct);
      const { wordId } = question;
      const optionTexts = question.options.map((choice) => choice.text);
      const addMeanings = (saved: { meanings?: Feedback["meanings"] }) =>
        setFeedback((current) => (current === shown ? { ...shown, meanings: saved.meanings } : current));
      if (question.kind === "form-choice") {
        const { formId } = question;
        save(() => submitFormAnswer(wordId, formId, option, true, false, optionTexts), addMeanings);
      } else {
        const { direction } = question;
        save(() => submitAnswer(wordId, direction, option, true, optionTexts), addMeanings);
      }
      return;
    }

    // A preview can't ask the server (that would record the answer).
    if (preview) {
      setFeedback({
        selected: option,
        correct: false,
        correctAnswer: t("review_session.preview_cant_check", "Can't be checked in a preview"),
      });
      return;
    }

    setPending(true);

    try {
      const result =
        question.kind === "form-choice"
          ? await submitFormAnswer(
              question.wordId,
              question.formId,
              option,
              true,
              false,
              question.options.map((choice) => choice.text),
            )
          : question.kind === "multiple-choice"
            ? await submitAnswer(
                question.wordId,
                question.direction,
                option,
                true,
                question.options.map((choice) => choice.text),
              )
            : null;
      if (!result) return;

      setFeedback({
        selected: option,
        correct: result.correct,
        correctAnswer: result.correctAnswer,
        meanings: "meanings" in result ? result.meanings : undefined,
      });
      recordResult(result.correct);
      updateXp(result.xp);
    } finally {
      setPending(false);
    }
  };

  const advance = () => {
    setFeedback(null);
    setTypedAnswer("");
    setBlankAnswers([]);

    if (quizIndex + 1 < quiz.length) {
      setQuizIndex((current) => current + 1);
    } else if (preview) {
      onClose?.();
    } else {
      setFinished(true);
      // Once every answer has been recorded (see save).
      settled()
        .then(() => completeQuiz(courseSlug, startXp, quiz.length, score.correct))
        .then((result) => {
        syncXp(result.xp);
        setXp(result.xp);
        setBonusAwarded(result.bonusAwarded);
        setStreakBonus(result.streakBonus);
        // Only when something unlocked just now — a level-up already shown
        // elsewhere (see LevelUpCelebration) isn't shown again.
        if (result.levelUp) {
          setLevelUpInfo(result.levelUp);
        } else {
          // No level-up modal to protect — safe to refresh the header now.
          // When there IS a level-up, this is deferred to the modal's
          // `onDone` instead (see below), so the dashboard-wide revalidation
          // it triggers can't unmount this still-visible modal out from
          // under the learner (that was the bug: revalidating immediately
          // here reached this page too, whose `quiz` prop was now empty).
          refreshDashboardHeader();
        }
      });
    }
  };

  useEnterToContinue(Boolean(feedback) && !finished, advance);
  const answerInputRef = useAnswerFocus(
    `${quizIndex}${retry ? "-retry" : ""}`,
    !feedback && !finished,
  );
  // On the results screen, Enter is "Back to course" — held off while the
  // level-up modal is up, which has its own button.
  useEnterToContinue(finished && !levelUpInfo, () =>
    router.push(`/dashboard/courses/${courseSlug}`),
  );

  if (finished) {
    const totalAnswers = score.correct + score.incorrect;
    const perfectScore = totalAnswers > 0 && score.incorrect === 0;

    return (
      <SessionResults
        perfect={perfectScore}
        title={
          perfectScore
            ? t("review_session.perfect_review", "Perfect review!")
            : t("review_session.review_complete", "Review complete!")
        }
        subtitle={t(
          "review_session.results_subtitle",
          "These words will come back around on their own schedule.",
        )}
        earned={xp - startXp}
        earnedLabel={t("review_session.xp_earned", "earned this review")}
        xp={xp}
        perfectBonus={bonusAwarded ? t("review_session.perfect_bonus", "+5 bonus for a perfect review!") : null}
        streakBonus={
          streakBonus > 0
            ? t("test_session.streak_bonus", "+{{amount}} streak bonus!", { amount: formatXp(streakBonus) })
            : null
        }
        tiles={[
          {
            image: CORRECT_MASCOT,
            count: score.correct,
            label: t("test_session.correct", "Correct"),
            tile: "bg-matcha-soft",
            text: "text-matcha-dark",
          },
          {
            image: QUEUE_MASCOT,
            count: score.incorrect,
            label: t("review_session.back_in_queue", "Back in your queue soon"),
            tile: "bg-ai-soft",
            text: "text-ai-dark",
          },
        ]}
        backHref={`/dashboard/courses/${courseSlug}`}
        backLabel={t("test_session.back_to_course", "Back to course")}
      >
        {levelUpInfo && (
          <LevelUpModal
            newLevel={levelUpInfo.newLevel}
            onDone={() => {
              markLevelUpSeen(levelUpInfo.newLevel).catch((error) =>
                console.error("Couldn't record the level-up as seen:", error),
              );
              setLevelUpInfo(null);
              refreshDashboardHeader();
            }}
          />
        )}
      </SessionResults>
    );
  }

  return (
    <section className="relative mx-auto flex w-full max-w-4xl flex-col items-center">
      <XpGainToast gain={xpGain} />

      {/* The running score, top right, above the card — clear of the
          progress pill on its top edge. */}
      <div className="flex min-h-9 w-full justify-end">
        <LiveScore correct={score.correct} answered={score.correct + score.incorrect} />
      </div>


      {/* Each question pops out to the left and the next springs in from
          the right, as in the learn and test sessions. The header above
          stays put, so progress doesn't jump around. */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={quizIndex}
          variants={reduceMotion ? reducedSessionCardVariants : sessionCardVariants}
          initial="enter"
          animate="center"
          exit="exit"
          className={`relative mt-6 flex w-full flex-col items-center rounded-4xl border-2 border-(--sticker-line) bg-raised-bright p-4 pt-8 shadow-[4px_6px_0_0_var(--sticker-line)] sm:p-6 sm:pt-9 ${REVIEW_HUE}`}
        >
          {/* "Review · word 3 of 12" and how far through, in a sticker pill
              across the card's top border — as on the learn card. */}
          <div className="sticker absolute top-0 left-1/2 flex -translate-x-1/2 -translate-y-1/2 -rotate-1 items-center gap-3 rounded-full px-4 py-1.5 whitespace-nowrap">
            <span className="font-nunito text-xs font-black tracking-[0.16em] text-white uppercase">
              {t("review_session.review", "Review")} ·{" "}
              {t("review_session.word_progress", "Word {{current}} of {{total}}", {
                current: quizIndex + 1,
                total: quiz.length,
              })}
            </span>
            <div className="w-16 shrink-0 sm:w-24">
              {quiz.length <= MAX_SEGMENTS ? (
                <ProgressSegments current={quizIndex + 1} total={quiz.length} onSticker />
              ) : (
                <div
                  role="progressbar"
                  aria-valuemin={1}
                  aria-valuemax={quiz.length}
                  aria-valuenow={quizIndex + 1}
                  className="h-2.5 overflow-hidden rounded-full border-[1.5px] border-white/60"
                >
                  <div
                    className="h-full rounded-full bg-white"
                    style={{ width: `${((quizIndex + 1) / quiz.length) * 100}%` }}
                  />
                </div>
              )}
            </div>
          </div>

          <div className={`mb-2 flex w-full justify-end ${isLessonCard || preview ? "hidden" : ""}`}>
            <FlagButton
              courseSlug={courseSlug}
              wordId={question.wordId}
              flagged={flagged.has(question.wordId)}
              onChange={(isFlagged) =>
                setFlagged((current) => {
                  const next = new Set(current);
                  if (isFlagged) next.add(question.wordId);
                  else next.delete(question.wordId);
                  return next;
                })
              }
            />
          </div>

          {question.kind === "lesson-card" ? (
            <LessonCardPrompt question={question} courseSlug={courseSlug} />
          ) : question.kind === "type-form" || question.kind === "form-choice" ? (
            <>
              <ClozeCard
                sentence={question.clozeSentence}
                translation={question.clozeSentenceJa}
                highlight={question.clozeHighlightJa}
                romanization={question.clozeRomanization}
                blankWords={question.clozeBlankWords}
                path={question.path}
                feedback={feedback}
                inputs={
                  markedBlanks > 0
                    ? {
                        values: blankAnswers,
                        onChange: (index, value) =>
                          setBlankAnswers((current) => {
                            const next = Array.from({ length: markedBlanks }, (_, i) => current[i] ?? "");
                            next[index] = value;
                            return next;
                          }),
                        onSubmit: () => handleSubmit(),
                        disabled: pending || Boolean(feedback),
                        inputRef: answerInputRef,
                      }
                    : undefined
                }
              />
              <DevRawExample exampleId={question.clozeExampleId} />
            </>
          ) : (
            <div className="w-full rounded-3xl border-2 border-(--sticker-line) bg-(--sticker-wash) p-7 text-center sm:p-9">
              {/* Only when the prompt is the meaning (type the Cantonese for
                  "sorry"): there the picture adds nothing the prompt doesn't
                  say. Asked for the meaning of 對唔住, it would give it away. */}
              {question.direction === "term-to-translation" ? null : (
                <WordImage
                  src={question.image}
                  svg={question.imageSvg}
                  alt={question.prompt}
                  className="mx-auto mb-6 max-h-64 w-full object-contain sm:max-h-72"
                />
              )}
              <Text variant="eyebrow" className="font-nunito font-black text-(--sticker-ink) dark:text-(--sticker)">
                {question.kind === "multiple-choice"
                  ? question.direction === "translation-to-term"
                    ? t("test_session.what_does_this_mean", "What does this mean?")
                    : t("test_session.find_the_right_word", "Can you find the right word?")
                  : question.answerRomanized
                    ? t("test_session.type_the_romanized_word", "Type the word in Jyutping or characters")
                    : question.direction === "translation-to-term"
                      ? t("test_session.what_does_this_mean", "What does this mean?")
                      : t("test_session.type_the_word", "Type the word")}
              </Text>
              <div className="mt-3 flex items-center justify-center gap-3">
                <Text variant="h1" as="p" className="font-nunito text-3xl font-black capitalize">{question.prompt}</Text>

                {question.direction === "term-to-translation" && (
                  <SpeakButton
                    text={question.prompt}
                    language={question.targetLanguage}
                    audio={question.promptAudio}
                    wordId={question.wordId}
                  />
                )}
              </div>
              {question.promptRomanization && (
                <Text variant="small" className="mt-2">
                  <Jyutping text={question.promptRomanization} />
                </Text>
              )}
            </div>
          )}

          {question.kind === "lesson-card" && question.card.kind === "choice" ? (
            <FormChoiceOptions
              options={question.options.map((text) => ({ text, romanization: null }))}
              feedback={feedback}
              disabled={pending || Boolean(feedback)}
              onChoose={handleChoice}
            />
          ) : question.kind === "form-choice" ? (
            <FormChoiceOptions
              options={question.options}
              feedback={feedback}
              disabled={pending || Boolean(feedback)}
              onChoose={handleChoice}
            />
          ) : question.kind === "multiple-choice" ? (
            <MultipleChoiceOptions
              question={question}
              feedback={feedback}
              disabled={pending || Boolean(feedback)}
              onChoose={(option) => handleChoice(option.text)}
            />
          ) : (
            <>
              {retry && !feedback && (
                <RetryNote retry={retry} onSkip={() => handleSubmit(true)} skipping={pending} />
              )}
              <form
                className="mt-5 flex w-full flex-col gap-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  handleSubmit();
                }}
              >
                {/* A marked cloze's boxes are in the sentence above. */}
                {markedBlanks > 0 ? null : question.kind === "type-answer" &&
                question.answerRomanized &&
                question.targetLanguage === "yue" ? (
                  <JyutpingInput
                    inputRef={answerInputRef}
                    autoFocus={false}
                    value={typedAnswer}
                    onChange={setTypedAnswer}
                    disabled={pending || Boolean(feedback)}
                    placeholder={t("test_session.type_jyutping_placeholder", "Jyutping or characters")}
                    className={ANSWER_FIELD_CLASS}
                  />
                ) : (
                  <input
                    type="text"
                    value={typedAnswer}
                    onChange={(event) => setTypedAnswer(event.target.value)}
                    disabled={pending || Boolean(feedback)}
                    ref={answerInputRef}
                    autoComplete="off"
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder={
                      question.kind === "type-answer" && question.answerRomanized
                        ? t("test_session.type_romanized_placeholder", "Type the romanization")
                        : t("test_session.type_answer_placeholder", "Type your answer")
                    }
                    className={ANSWER_FIELD_CLASS}
                  />
                )}

                {!feedback && (
                  <Button
                    type="submit"
                    disabled={pending || !answerReady}
                    size="lg"
                    fullWidth
                    className="shadow-sm hover:-translate-y-0.5 hover:shadow-md disabled:translate-y-0"
                  >
                    {t("test_session.check", "Check")}
                  </Button>
                )}
              </form>
            </>
          )}

          {feedback && (
            <div
              aria-live="polite"
              style={hueVars(feedback.correct ? HUES.jadeGreen : HUES.tangerine)}
              className="mt-5 w-full rounded-3xl border-2 border-(--sticker-line) bg-(--sticker-wash) px-5 py-4 text-center text-(--sticker-ink) shadow-[3px_4px_0_0_var(--sticker-line)] dark:text-(--sticker)"
            >
              {/* A right answer shows the word's own picture, as a reminder
                  of what it means (not for grammar points). Decorative. */}
              {feedback.correct && question.path === "vocab" && "image" in question && (
                <span className="mx-auto mb-3 flex h-20 w-20 -rotate-3 items-center justify-center overflow-hidden rounded-2xl border-2 border-(--sticker-ink) bg-raised shadow-[2px_3px_0_0_var(--sticker-ink)] empty:hidden sm:h-24 sm:w-24">
                  <WordImage
                    src={question.image}
                    svg={question.imageSvg}
                    alt=""
                    className="h-full w-full object-contain"
                  />
                </span>
              )}
              <Text variant="body" tone="inherit" className="font-nunito text-lg font-black">
                {feedback.correct
                  ? t("test_session.great_job", "Great job! You got it.")
                  : t("test_session.almost", "Almost! You'll get it next time.")}
              </Text>

              {!feedback.correct && (
                <Text variant="small" tone="inherit" className="mt-1">
                  {t("test_session.correct_answer_is", "The correct answer is")}{" "}
                  <strong>
                    <Jyutping text={feedback.correctAnswer} />
                  </strong>
                  .
                </Text>
              )}

              {feedback.correct && feedback.fullAnswer && (
                <Text variant="small" tone="inherit" className="mt-1">
                  {t("test_session.full_answer_is", "Just note the full answer:")}{" "}
                  <strong>{feedback.fullAnswer}</strong>
                </Text>
              )}

              {feedback.correct && feedback.alternatives && feedback.alternatives.length > 1 && (
                <Text variant="small" tone="inherit" className="mt-1">
                  {t("test_session.either_is_fine", "Either answer is fine:")}{" "}
                  <strong>{feedback.alternatives.join(" / ")}</strong>
                </Text>
              )}

              {feedback.retried && (
                <Text variant="small" tone="inherit" className="mt-1">{retriedMessage(feedback.retried, t)}</Text>
              )}
            </div>
          )}

          {feedback && (
            <Button
              onClick={advance}
              size="lg"
              fullWidth
              className="mt-5 shadow-sm hover:-translate-y-0.5 hover:shadow-md"
            >
              {quizIndex + 1 < quiz.length
                ? t("review_session.next_word", "Next word")
                : t("test_session.see_my_results", "See my results")}
            </Button>
          )}

          {feedback && (
            <Text variant="caption" className="mt-2 hidden text-center text-sumi-soft/80 sm:block">
              {t("learn_session.enter_hint", "or press Enter")}
            </Text>
          )}

          {/* Wrong: the lesson, right here. Right: still a tap away. */}
          {feedback && !feedback.correct && !isLessonCard && (
            <InlineLesson courseSlug={courseSlug} wordId={question.wordId} />
          )}

          {feedback && feedback.correct && !isLessonCard && (
            <div className="mt-3 flex justify-center">
              <LessonButton courseSlug={courseSlug} wordId={question.wordId} />
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </section>
  );
};

// A lesson's review card (see LessonCardQuestion): which lesson it's from
// — a link back to it — then the question as the lesson asked it.
function LessonCardPrompt({
  question,
  courseSlug,
}: {
  question: Extract<QuizQuestion, { kind: "lesson-card" }>;
  courseSlug: string;
}) {
  const t = useTranslations();
  const locale = useLocale();
  return (
    <div className="w-full rounded-3xl border-2 border-(--sticker-line) bg-(--sticker-wash) p-7 text-center sm:p-9">
      <Link
        href={`/dashboard/courses/${courseSlug}/lessons/${question.lesson.id}`}
        style={hueVars(HUES.oceanBlue)}
        className="sticker inline-flex -rotate-2 items-center gap-1.5 rounded-full px-3 py-0.5 font-nunito text-xs font-black transition hover:rotate-0"
      >
        <BookOpenText aria-hidden className="h-3.5 w-3.5" strokeWidth={2.5} />
        {t("review_session.from_lesson", "From the lesson: {{title}}", {
          title: lessonTitleFor(question.lesson, locale),
        })}
      </Link>
      <Text variant="h1" as="p" className="mt-4 font-nunito text-2xl font-black sm:text-3xl">
        {question.card.prompt}
      </Text>
      {question.card.source && (
        <Text variant="body" tone="muted" className="mt-2 font-bold">
          {question.card.source}
        </Text>
      )}
    </div>
  );
}
