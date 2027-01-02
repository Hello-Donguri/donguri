"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Check, X } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  submitAnswer,
  submitFormAnswer,
  submitMarkedClozeAnswer,
  submitCustomAnswer,
  submitTypedAnswer,
  completeQuiz,
  refreshDashboardHeader,
} from "@/lib/actions/vocab";
import type { LessonCardQuestion, QuizOption, QuizQuestion } from "@/lib/definitions";
import { gradeAnswer, type GradeResult } from "@/lib/answer-check";
import { useBackgroundSaves } from "@/lib/use-background-saves";
import {
  SpeakButton,
  ClozeCard,
  FormChoiceOptions,
  ProgressSegments,
  reducedSessionCardVariants,
  sessionCardVariants,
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
import { XpCounter } from "@/components/xp/xp-counter";
import { SessionResults } from "@/components/vocab/session-results";
import { LevelUpModal } from "@/components/donguri/level-up-modal";
import { StreakCelebration } from "@/components/vocab/streak-celebration";
import { markLevelUpSeen } from "@/lib/actions/donguri";
import { Button } from "@/components/ui/button";
import { useTranslations } from "@/components/i18n/locale-provider";
import { Jyutping, JyutpingInput } from "@/components/vocab/jyutping";
import { LessonButton, lessonAccent } from "@/components/vocab/word-lesson";
import { formatXp } from "@/lib/levels";
import { useAnswerSound } from "@/lib/use-answer-sound";
import { useStudyTime } from "@/lib/study-time";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

// The typed-answer form lives in the card, its Check button below it (like
// the learn card's "Got it") — tied together by this id.
const TYPED_ANSWER_FORM = "test-typed-answer";

type TestSessionProps = {
  quiz: QuizQuestion[];
  courseSlug: string;
  initialXp: number;
};

type Feedback = ChoiceFeedback;

// What both typed-answer actions return (submitTypedAnswer, submitFormAnswer).
type TypedResult = Awaited<ReturnType<typeof submitFormAnswer | typeof submitTypedAnswer>>;

type LevelUpInfo = { newLevel: number };

type OptionMeaningShown = NonNullable<ChoiceFeedback["meanings"]>[string];

// How many extra times a question answered wrong comes back at the end of
// the test (so up to three tries in all).
const MAX_REQUEUES = 2;

export const TestSession = ({
  quiz: initialQuiz,
  courseSlug,
  initialXp,
}: TestSessionProps) => {
  // The questions are fixed for the whole session. The page can re-render
  // underneath it (e.g. the header refresh once it's finished), and the
  // queue it hands down is rebuilt — reshuffled, possibly longer — every
  // time; taking that mid-session swapped the current question and could
  // turn "See my results" into yet another question. The only change is
  // the session's own: a question answered wrong goes back on the end (see
  // recordResult).
  const [quiz, setQuiz] = useState(initialQuiz);
  const t = useTranslations();
  const reduceMotion = useReducedMotion();
  const router = useRouter();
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
  const [xp, setXp] = useState(initialXp);
  // XP when the quiz began, fixed: the page re-renders once it's over (the
  // header refresh) and hands down the new total as `initialXp`, which would
  // make "XP earned" drop to zero.
  const [startXp] = useState(initialXp);
  const [bonusAwarded, setBonusAwarded] = useState(false);
  const [streakBonus, setStreakBonus] = useState(0);
  const [levelUpInfo, setLevelUpInfo] = useState<LevelUpInfo | null>(null);

  // A lesson's review cards only ever come up in reviews (see
  // getReviewQueue), never a post-learn test.
  const question = quiz[quizIndex] as Exclude<QuizQuestion, LessonCardQuestion>;
  // The feedback banner, scrolled into view when it appears — on a phone
  // the question can run past the bottom of the screen, and the banner
  // comes in under it.
  const feedbackRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!feedback) return;
    feedbackRef.current?.scrollIntoView({
      block: "nearest",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }, [feedback]);
  // Time on each question (and its feedback) counts towards its word's deck.
  useStudyTime("test", finished ? null : question?.wordId);
  // How many blanks a "&&&"-marked grammar cloze has — typed in the
  // sentence, every one needed before Check.
  const markedBlanks =
    question?.kind === "type-form" && question.clozeExampleId ? (question.clozeInputs ?? 1) : 0;
  const answerReady =
    markedBlanks > 0
      ? Array.from({ length: markedBlanks }, (_, i) => blankAnswers[i] ?? "").every(
          (value) => value.trim() !== "",
        )
      : typedAnswer.trim() !== "";

  const playAnswerSound = useAnswerSound();

  // Answers graded here and recorded in the background (see
  // useBackgroundSaves).
  const { save, settled, syncXp } = useBackgroundSaves(initialXp, (newXp) => setXp(newXp));

  // A typed answer graded here: a near miss keeps the question open for
  // another go (nothing's recorded for that, so nothing's sent); anything
  // else shows its result, and `send` records it.
  const applyGraded = (result: GradeResult, answer: string, send: () => Promise<{ xp: number }>) => {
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
      retried: isHalfXpRetry(retry) && result.correct ? retry.reason : undefined,
    });
    setRetry(null);
    recordResult(result.correct);
    save(send);
  };

  // A tapped option graded here; what each option means arrives with the
  // background save.
  const applyChoice = (
    result: GradeResult,
    option: string,
    send: () => Promise<{ xp: number; meanings?: Record<string, OptionMeaningShown> }>,
  ) => {
    const shown = { selected: option, correct: result.correct, correctAnswer: result.correctAnswer };
    setFeedback(shown);
    recordResult(result.correct);
    save(send, (saved) =>
      setFeedback((current) => (current === shown ? { ...shown, meanings: saved.meanings } : current)),
    );
  };

  // Every answered question — not a near miss getting a second go.
  const recordResult = (correct: boolean) => {
    playAnswerSound(correct);
    setScore((current) => ({
      correct: current.correct + (correct ? 1 : 0),
      incorrect: current.incorrect + (correct ? 0 : 1),
    }));
    // Wrong: ask it again at the end of the test, so the word gets another
    // go once the rest are done — up to MAX_REQUEUES extra times, so one
    // word that won't stick can't keep the test going forever.
    if (!correct) {
      const asked = question;
      setQuiz((current) =>
        current.filter((item) => item === asked).length <= MAX_REQUEUES
          ? [...current, asked]
          : current,
      );
    }
  };

  const handleMultipleChoiceAnswer = async (option: QuizOption) => {
    if (feedback || pending || question.kind !== "multiple-choice") return;

    if (question.answerSpec) {
      const { wordId, direction } = question;
      const optionTexts = question.options.map((choice) => choice.text);
      applyChoice(gradeAnswer(question.answerSpec, option.text), option.text, () =>
        submitAnswer(wordId, direction, option.text, false, optionTexts),
      );
      return;
    }

    setPending(true);

    try {
      const result = await submitAnswer(
        question.wordId,
        question.direction,
        option.text,
        false,
        question.options.map((choice) => choice.text),
      );
      setFeedback({
        selected: option.text,
        correct: result.correct,
        correctAnswer: result.correctAnswer,
        meanings: result.meanings,
      });
      recordResult(result.correct);
      setXp(result.xp);
    } finally {
      setPending(false);
    }
  };

  // Shared by the two typed questions: a near miss (`result.retry`) keeps
  // the question open for another go; anything else is the answer's result.
  // `answer` is what was sent — empty for a skip.
  const applyTypedResult = (result: TypedResult, answer: string) => {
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
    setXp(result.xp);
  };

  // `skip` is the retry note's Skip: sent as an empty answer, which is
  // marked wrong with the answer shown (see RetryReason).
  const handleTypeFormSubmit = async (skip = false) => {
    if (feedback || pending || question.kind !== "type-form" || (!skip && !answerReady)) return;

    if (question.answerSpec) {
      const { wordId, formId, clozeExampleId } = question;
      if (clozeExampleId) {
        const answers = skip ? [] : [...blankAnswers];
        const result = gradeAnswer(question.answerSpec, answers);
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
        save(() => submitMarkedClozeAnswer(wordId, clozeExampleId, answers, false));
        return;
      }
      const answer = skip ? "" : typedAnswer;
      const halfXp = isHalfXpRetry(retry);
      applyGraded(gradeAnswer(question.answerSpec, answer, halfXp), answer, () =>
        submitFormAnswer(wordId, formId, answer, false, halfXp),
      );
      return;
    }

    setPending(true);

    if (question.clozeExampleId) {
      try {
        const result = await submitMarkedClozeAnswer(
          question.wordId,
          question.clozeExampleId,
          blankAnswers,
          false,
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
        setXp(result.xp);
      } finally {
        setPending(false);
      }
      return;
    }

    const answer = skip ? "" : typedAnswer;
    try {
      applyTypedResult(
        await submitFormAnswer(
          question.wordId,
          question.formId,
          answer,
          false,
          isHalfXpRetry(retry),
        ),
        answer,
      );
    } finally {
      setPending(false);
    }
  };

  const handleFormChoiceAnswer = async (optionValue: string) => {
    if (feedback || pending || question.kind !== "form-choice") return;

    if (question.answerSpec) {
      const { wordId, formId } = question;
      const optionTexts = question.options.map((choice) => choice.text);
      applyChoice(gradeAnswer(question.answerSpec, optionValue), optionValue, () =>
        submitFormAnswer(wordId, formId, optionValue, false, false, optionTexts),
      );
      return;
    }

    setPending(true);

    try {
      const result = await submitFormAnswer(
        question.wordId,
        question.formId,
        optionValue,
        false,
        false,
        question.options.map((choice) => choice.text),
      );
      setFeedback({
        selected: optionValue,
        correct: result.correct,
        correctAnswer: result.correctAnswer,
        meanings: result.meanings,
      });
      recordResult(result.correct);
      setXp(result.xp);
    } finally {
      setPending(false);
    }
  };

  const handleCustomChoiceAnswer = async (optionValue: string) => {
    if (feedback || pending || question.kind !== "custom-choice") return;

    setPending(true);

    try {
      const result = await submitCustomAnswer(question.wordId, question.questionId, optionValue);
      setFeedback({ selected: optionValue, correct: result.correct, correctAnswer: result.correctAnswer });
      recordResult(result.correct);
      setXp(result.xp);
    } finally {
      setPending(false);
    }
  };

  const handleCustomTypeSubmit = async () => {
    if (feedback || pending || question.kind !== "custom-type" || typedAnswer.trim() === "") return;

    setPending(true);

    try {
      const result = await submitCustomAnswer(question.wordId, question.questionId, typedAnswer);
      setFeedback({ selected: typedAnswer, correct: result.correct, correctAnswer: result.correctAnswer });
      recordResult(result.correct);
      setXp(result.xp);
    } finally {
      setPending(false);
    }
  };

  const handleTypeAnswerSubmit = async (skip = false) => {
    if (feedback || pending || question.kind !== "type-answer" || (!skip && typedAnswer.trim() === "")) return;

    if (question.answerSpec) {
      const { wordId, direction } = question;
      const answer = skip ? "" : typedAnswer;
      const halfXp = isHalfXpRetry(retry);
      applyGraded(gradeAnswer(question.answerSpec, answer, halfXp), answer, () =>
        submitTypedAnswer(wordId, direction, answer, false, halfXp),
      );
      return;
    }

    setPending(true);

    const answer = skip ? "" : typedAnswer;
    try {
      applyTypedResult(
        await submitTypedAnswer(
          question.wordId,
          question.direction,
          answer,
          false,
          isHalfXpRetry(retry),
        ),
        answer,
      );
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
    } else {
      setFinished(true);
      // Once every answer has been recorded (see save).
      settled()
        .then(() => completeQuiz(courseSlug, initialXp, quiz.length, score.correct))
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

  // Landed with nothing to test (everything's been quizzed): straight back
  // to the course rather than an empty screen. Only on arrival — once a
  // quiz is finished its results stay put, even though the page behind
  // them re-renders with an empty queue (see refreshDashboardHeader).
  const nothingToTest = quiz.length === 0 && !finished;
  useEffect(() => {
    if (nothingToTest) router.replace(`/dashboard/courses/${courseSlug}`);
  }, [nothingToTest, router, courseSlug]);

  if (nothingToTest) return null;

  if (finished) {
    const totalAnswers = score.correct + score.incorrect;
    const perfectScore = totalAnswers > 0 && score.incorrect === 0;

    return (
      <SessionResults
        perfect={perfectScore}
        title={
          perfectScore
            ? t("test_session.perfect_score", "Perfect score!")
            : t("test_session.lovely_work", "Lovely work today!")
        }
        subtitle={t(
          "test_session.results_subtitle",
          "Every practice session helps these words stick a little better.",
        )}
        earned={xp - startXp}
        earnedLabel={t("test_session.xp_earned", "earned this quiz")}
        xp={xp}
        perfectBonus={bonusAwarded ? t("test_session.perfect_bonus", "+5 bonus for a perfect quiz!") : null}
        streakBonus={
          streakBonus > 0
            ? t("test_session.streak_bonus", "+{{amount}} streak bonus!", { amount: formatXp(streakBonus) })
            : null
        }
        tiles={[
          {
            image: "/images/mascot.png",
            count: score.correct,
            label: t("test_session.correct", "Correct"),
            tile: "bg-matcha-soft",
            text: "text-matcha-dark",
          },
          {
            image: "/images/rabbit-flash.webp",
            count: score.incorrect,
            label: t("test_session.to_practise_again", "To practise again"),
            tile: "bg-ai-soft",
            text: "text-ai-dark",
          },
        ]}
        backHref={`/dashboard/courses/${courseSlug}`}
        backLabel={t("test_session.back_to_course", "Back to course")}
      >
        {/* The streak going up today, if this was the first thing done. */}
        <StreakCelebration courseSlug={courseSlug} />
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

  // Laid out like a learn card (see LearnSession and WordLesson): a vocab
  // question puts the word's picture on the left and the question beside
  // it; everything else is one column. Only when the prompt is the meaning
  // ("drink" → find 飲), though — shown 飲 and asked what it means, the
  // picture would give the answer away, so that direction is one column
  // with no picture. (The review queue does the same — see ReviewSession.)
  const showPicture =
    (question.kind === "multiple-choice" || question.kind === "type-answer") &&
    question.path === "vocab" &&
    question.direction === "translation-to-term";
  const isTyped =
    question.kind === "type-form" ||
    question.kind === "custom-type" ||
    question.kind === "type-answer";
  const inputClass =
    "h-14 w-full rounded-2xl border-2 border-sumi/10 bg-washi-soft/60 px-6 text-xl text-sumi outline-none transition focus:border-ai/60 focus:bg-washi focus:ring-4 focus:ring-ai/10 disabled:opacity-60";

  const header = (
    <div className="flex flex-col items-center text-center">
      <span
        className={`mb-3 rounded-full px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] ${
          question.path === "grammar"
            ? "bg-matcha-soft text-matcha-dark"
            : "bg-ai-soft text-ai-dark"
        }`}
      >
        {question.path === "grammar"
          ? t("course_home.grammar", "Grammar")
          : t("course_home.vocabulary", "Vocabulary")}
      </span>
      <Text variant="eyebrow" className="font-medium tracking-[0.18em]">
        {t("test_session.question_progress", "Question {{current}} of {{total}}", {
          current: quizIndex + 1,
          total: quiz.length,
        })}
      </Text>
      <div className="mt-2 flex w-full justify-center">
        <ProgressSegments current={quizIndex + 1} total={quiz.length} />
      </div>
    </div>
  );

  const typedInput = (onSubmit: () => void, placeholder: string) => (
    <form
      id={TYPED_ANSWER_FORM}
      className="mt-6 w-full"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {question.kind === "type-answer" &&
      question.answerRomanized &&
      question.targetLanguage === "yue" ? (
        <JyutpingInput
          inputRef={answerInputRef}
          autoFocus={false}
          value={typedAnswer}
          onChange={setTypedAnswer}
          disabled={pending || Boolean(feedback)}
          placeholder={t("test_session.type_jyutping_placeholder", "Jyutping or characters")}
          className={inputClass}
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
          placeholder={placeholder}
          className={inputClass}
        />
      )}
    </form>
  );

  // The question itself (prompt + answer area), whichever kind it is.
  let body: React.ReactNode;
  if (question.kind === "type-form" || question.kind === "form-choice") {
    body = (
      <>
        <div className="mt-6 w-full">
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
                    onSubmit: () => handleTypeFormSubmit(),
                    disabled: pending || Boolean(feedback),
                    inputRef: answerInputRef,
                  }
                : undefined
            }
          />
          <DevRawExample exampleId={question.clozeExampleId} />
        </div>
        {markedBlanks > 0 ? (
          // The boxes are in the sentence; this is just what Check submits.
          <>
          {retry && !feedback && (
            <RetryNote retry={retry} onSkip={() => handleTypeFormSubmit(true)} skipping={pending} />
          )}
          <form
            id={TYPED_ANSWER_FORM}
            onSubmit={(event) => {
              event.preventDefault();
              handleTypeFormSubmit();
            }}
          />
          </>
        ) : question.kind === "type-form" ? (
          <>
            {retry && !feedback && (
              <RetryNote retry={retry} onSkip={() => handleTypeFormSubmit(true)} skipping={pending} />
            )}
            {typedInput(
              () => handleTypeFormSubmit(),
              t("test_session.type_answer_placeholder", "Type your answer"),
            )}
          </>
        ) : (
          <FormChoiceOptions
            options={question.options}
            feedback={feedback}
            disabled={pending || Boolean(feedback)}
            onChoose={handleFormChoiceAnswer}
          />
        )}
      </>
    );
  } else if (question.kind === "custom-choice" || question.kind === "custom-type") {
    body = (
      <>
        <div className="mt-6 flex flex-col items-center text-center">
          <Text variant="eyebrow" className="font-medium tracking-[0.14em]">
            {t("test_session.quiz_question", "Quiz question")}
          </Text>
          <Text variant="lead" tone="default" className="mt-3 text-2xl font-semibold sm:text-3xl">{question.prompt}</Text>
          {question.promptJa && <Text variant="body" tone="muted" className="mt-2">{question.promptJa}</Text>}
        </div>
        {question.kind === "custom-type" ? (
          typedInput(
            handleCustomTypeSubmit,
            t("test_session.type_answer_placeholder", "Type your answer"),
          )
        ) : (
          <FormChoiceOptions
            options={question.options.map((option) => ({ text: option, romanization: null }))}
            feedback={feedback}
            disabled={pending || Boolean(feedback)}
            onChoose={handleCustomChoiceAnswer}
          />
        )}
      </>
    );
  } else {
    const promptLabel =
      question.kind === "type-answer" && question.answerRomanized
        ? t("test_session.type_the_romanized_word", "Type the word in Jyutping or characters")
        : question.direction === "translation-to-term"
          ? t("test_session.what_does_this_mean", "What does this mean?")
          : question.kind === "type-answer"
            ? t("test_session.type_the_word", "Type the word")
            : t("test_session.find_the_right_word", "Can you find the right word?");
    // A grammar point's translation is a whole explanation — too long for
    // the big headline size a single word gets.
    const longPrompt = question.prompt.length > 24;

    body = (
      <>
        <div className="mt-6 flex flex-col items-center text-center">
          <Text variant="eyebrow" className="font-medium tracking-[0.14em]">
            {promptLabel}
          </Text>
          <div className="mt-3 flex items-center justify-center gap-3">
            <Text
              variant="display"
              as="p"
              className={cn(
                "capitalize",
                longPrompt ? "text-2xl sm:text-3xl" : "text-4xl sm:text-5xl",
              )}
            >
              {question.prompt}
            </Text>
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
            <Text variant="lead" className="mt-2">
              <Jyutping text={question.promptRomanization} />
            </Text>
          )}
        </div>
        {question.kind === "type-answer" ? (
          <>
            {retry && !feedback && (
              <RetryNote retry={retry} onSkip={() => handleTypeAnswerSubmit(true)} skipping={pending} />
            )}
            {typedInput(
              () => handleTypeAnswerSubmit(),
              question.answerRomanized
                ? t("test_session.type_romanized_placeholder", "Type the romanization")
                : t("test_session.type_answer_placeholder", "Type your answer"),
            )}
          </>
        ) : (
          <MultipleChoiceOptions
            question={question}
            feedback={feedback}
            disabled={pending || Boolean(feedback)}
            onChoose={handleMultipleChoiceAnswer}
            singleColumn={showPicture}
          />
        )}
      </>
    );
  }

  // A vocab word's picture, for the "Great job!" banner (grammar points
  // and custom questions keep Donguri cheering).
  const wordPicture = question.path === "vocab" && "image" in question ? question.image : null;
  const wordPictureSvg = question.path === "vocab" && "image" in question ? question.imageSvg : null;

  const feedbackBanner = feedback && (
    <motion.div
      key={`${quizIndex}-feedback`}
      ref={feedbackRef}
      aria-live="polite"
      initial={{ opacity: 0, y: 12, scale: 0.96 }}
      animate={
        reduceMotion
          ? { opacity: 1, y: 0, scale: 1 }
          : feedback.correct
            ? { opacity: 1, y: 0, scale: [0.96, 1.04, 1] }
            : { opacity: 1, y: 0, scale: 1, x: [0, -10, 10, -6, 6, 0] }
      }
      transition={{ duration: 0.45, ease: "easeOut" }}
      className={`relative mt-5 flex w-full scroll-mb-28 items-center gap-4 overflow-hidden rounded-3xl px-5 py-4 sm:mb-0 sm:px-6 ${
        feedback.correct
          ? "bg-matcha-soft text-matcha-dark ring-2 ring-matcha/30"
          : "bg-shu/10 text-shu-dark ring-2 ring-shu/25"
      }`}
    >
      <span
        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-washi shadow-sm ${
          feedback.correct ? "bg-matcha" : "bg-shu"
        }`}
      >
        {feedback.correct ? (
          <Check aria-hidden className="h-7 w-7" strokeWidth={3} />
        ) : (
          <X aria-hidden className="h-7 w-7" strokeWidth={3} />
        )}
      </span>

      <div className="min-w-0 flex-1">
        <Text variant="lead" tone="inherit" className="font-bold">
          {feedback.correct
            ? t("test_session.great_job", "Great job! You got it.")
            : t("test_session.almost", "Almost! You'll get it next time.")}
        </Text>

        {!feedback.correct && (
          <Text variant="body" tone="inherit" className="mt-1">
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

      {/* A right answer shows the word's own picture, as a reminder of what
          it means (Donguri cheering when it's a grammar point, or has no
          picture); the reading rabbit for one to learn from. Decorative,
          so hidden from screen readers. */}
      {feedback.correct && wordPicture ? (
        <span className="-my-2 flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-raised shadow-sm ring-2 ring-matcha/30 sm:h-24 sm:w-24">
          <WordImage
            src={wordPicture}
            svg={wordPictureSvg}
            alt=""
            className="h-full w-full object-contain"
            fallback={
              <Image src="/images/mascot.png" alt="" aria-hidden="true" width={1224} height={1285} className="h-16 w-auto object-contain" />
            }
          />
        </span>
      ) : feedback.correct ? (
        <Image
          src="/images/mascot.png"
          alt=""
          aria-hidden="true"
          width={1224}
          height={1285}
          className="-my-3 hidden h-20 w-auto shrink-0 object-contain sm:block"
        />
      ) : (
        <Image
          src="/images/rabbit-reading.webp"
          alt=""
          aria-hidden="true"
          width={905}
          height={929}
          className="-my-3 hidden h-20 w-auto shrink-0 object-contain sm:block"
        />
      )}
    </motion.div>
  );

  return (
    <section
      className={cn(
        "mx-auto w-full overflow-x-clip",
        showPicture ? "max-w-6xl" : "max-w-3xl",
        (feedback || isTyped) && "max-sm:pb-24",
      )}
    >
      <div className="mb-4 flex w-full justify-center">
        <XpCounter value={xp} />
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={quizIndex}
          variants={reduceMotion ? reducedSessionCardVariants : sessionCardVariants}
          initial="enter"
          animate="center"
          exit="exit"
          className={`relative rounded-4xl bg-raised px-5 pb-5 pt-6 sm:px-10 sm:pb-8 sm:pt-8 ${
            lessonAccent(question.path).card
          }`}
        >
          {showPicture &&
          (question.kind === "multiple-choice" || question.kind === "type-answer") ? (
            <div className="grid items-center gap-4 sm:gap-8 md:grid-cols-[1.1fr_1fr] md:gap-12">
              {/* On a phone, a small 4:3 box in the middle (its width from
                  its height) so the question and answers fit under it. */}
              <div className="flex aspect-[4/3] max-h-[35vh] w-full items-center justify-center overflow-hidden rounded-3xl bg-washi-soft shadow-inner max-sm:mx-auto max-sm:h-[18vh] max-sm:max-h-40 max-sm:w-auto max-sm:rounded-2xl md:max-h-[55vh]">
                <WordImage
                  src={question.image}
                  svg={question.imageSvg}
                  alt={question.direction === "term-to-translation" ? question.prompt : ""}
                  // On a phone the box is capped short, so covering it would
                  // crop the picture — show all of it there instead.
                  className="h-full w-full object-contain sm:object-cover"
                  fallback={
                    // No picture for this word yet: Donguri keeps the space.
                    <Image
                      src="/images/mascot.png"
                      alt=""
                      aria-hidden="true"
                      width={1224}
                      height={1285}
                      className="h-1/2 w-auto object-contain opacity-90"
                    />
                  }
                />
              </div>
              <div className="flex flex-col items-center py-2">
                {header}
                {body}
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center">
              {header}
              {body}
            </div>
          )}

          {feedbackBanner}
        </motion.div>
      </AnimatePresence>

      {/* The main button — Check, or Next once answered. On a phone it
          floats at the bottom of the screen, so it's always in reach
          however long the question; the section's bottom padding keeps
          the end of the card clear of it. */}
      {(feedback || isTyped) && (
        <div className="mx-auto mt-6 flex w-full max-w-md flex-col items-center gap-3 max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-40 max-sm:mt-0 max-sm:max-w-none max-sm:border-t max-sm:border-sumi/10 max-sm:bg-washi max-sm:px-4 max-sm:pt-3 max-sm:pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          {feedback ? (
            <Button
              onClick={advance}
              size="lg"
              fullWidth
              className="h-14 text-lg shadow-sm hover:-translate-y-0.5 hover:shadow-md"
            >
              {quizIndex + 1 < quiz.length
                ? t("test_session.next_question", "Next question")
                : t("test_session.see_my_results", "See my results")}
              <ArrowRight aria-hidden className="h-5 w-5" />
            </Button>
          ) : (
            <Button
              type="submit"
              form={TYPED_ANSWER_FORM}
              disabled={pending || !answerReady}
              size="lg"
              fullWidth
              className="h-14 text-lg shadow-sm hover:-translate-y-0.5 hover:shadow-md disabled:translate-y-0"
            >
              {t("test_session.check", "Check")}
            </Button>
          )}
          {feedback && (
            <Text variant="caption" className="hidden text-sumi-soft/80 sm:block">
              {t("learn_session.enter_hint", "or press Enter")}
            </Text>
          )}
        </div>
      )}

      {feedback && (
        <div className="mx-auto mt-3 flex w-full max-w-md justify-center">
          <LessonButton courseSlug={courseSlug} wordId={question.wordId} />
        </div>
      )}
    </section>
  );
};
