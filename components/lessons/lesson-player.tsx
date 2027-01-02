"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BookOpenText,
  Check,
  CircleCheck,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import { useTranslations } from "@/components/i18n/locale-provider";
import { Button } from "@/components/ui/button";
import { HUES, HUE_VAR_CLASSES, hueVars } from "@/components/ui/hue";
import { StreakCelebration } from "@/components/vocab/streak-celebration";
import { completeLesson } from "@/lib/actions/lesson-learn";
import { setAudioSession } from "@/lib/audio-session";
import { useStudyTime } from "@/lib/study-time";
import {
  isRightAnswer,
  playableQuestion,
  type LessonAudioBlock,
  type LessonBlock,
  type LessonPracticeSet,
  type LessonQuestion,
  type LessonTestBlock,
  type LessonTranslationsBlock,
} from "@/lib/lesson-types";
import type { LessonCompleteResult } from "@/lib/lessons";
import { cn } from "@/lib/utils";

// What the player needs of a lesson — the learner's page passes all of it;
// the builder's preview just the content.
export type PlayableLesson = {
  id: string;
  title: string;
  xpReward: number;
  // Every answer has to be right (wrong ones retried) to finish.
  requireAllCorrect?: boolean;
  blocks: LessonBlock[];
  // "Test yourself" sets, in a tab beside the lesson.
  practice?: LessonPracticeSet[];
  audioUrls: Record<string, string>;
  reviewItems: number;
  completed?: boolean;
};

function isEmpty(block: LessonBlock): boolean {
  switch (block.type) {
    case "heading":
    case "text":
      return !block.target && !block.source;
    case "translations":
      return !block.items.some((item) => item.target || item.source);
    case "audio":
      return !block.audioKey;
    case "test":
      return !block.questions.some(playableQuestion);
  }
}

// The same shuffle every render, so options don't jump about.
function seededShuffle<T>(items: T[], seed: string): T[] {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    hash = (hash * 1103515245 + 12345) | 0;
    const j = Math.abs(hash) % (i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

type Answer = { correct: boolean; given: string };

// A hand-built lesson, read top to bottom: its blocks in order, up to the
// next test — answering that test's questions opens the rest, a stretch at
// a time — and "Finish lesson" at the end, which (on the learner's page)
// awards its XP and puts its review items into their queue the first time.
// "Test yourself" practice is in a tab of its own beside it, unscored.
// `preview` is the builder's: everything plays, nothing's saved.
export function LessonPlayer({
  lesson,
  courseSlug,
  nextHref,
  preview = false,
}: {
  lesson: PlayableLesson;
  courseSlug?: string;
  nextHref?: string | null;
  preview?: boolean;
}) {
  const t = useTranslations();
  // "Test yourself" blocks go in their own tab; the rest is the lesson.
  const blocks = useMemo(
    () =>
      lesson.blocks
        .filter((block) => !isEmpty(block))
        .map((block) =>
          block.type === "test" ? { ...block, questions: block.questions.filter(playableQuestion) } : block,
        ),
    [lesson.blocks],
  );
  // Only sets with something to ask — none at all, and there's no tab.
  const practice = useMemo(
    () =>
      (lesson.practice ?? [])
        .map((set) => ({ ...set, questions: set.questions.filter(playableQuestion) }))
        .filter((set) => set.questions.length > 0),
    [lesson.practice],
  );
  const [tab, setTab] = useState<"lesson" | "practice">("lesson");
  const strict = Boolean(lesson.requireAllCorrect);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  // Whether each question was right the first time — the score kept,
  // however many retries a strict lesson took.
  const [firstTries, setFirstTries] = useState<Record<string, boolean>>({});
  // How many stretches (up to and including a test) are open.
  const [opened, setOpened] = useState(1);
  const [result, setResult] = useState<LessonCompleteResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const endRef = useRef<HTMLDivElement>(null);
  // Time on the lesson counts towards their time spent learning, until
  // it's finished (not in the builder's preview).
  useStudyTime("lesson", preview || result ? null : lesson.id);

  // The blocks split after each test.
  const stretches = useMemo(() => {
    const out: LessonBlock[][] = [[]];
    for (const block of blocks) {
      out[out.length - 1].push(block);
      if (block.type === "test") out.push([]);
    }
    return out.filter((stretch) => stretch.length > 0);
  }, [blocks]);

  const questions = blocks.flatMap((block) => (block.type === "test" ? block.questions : []));
  const correct = questions.filter((question) => firstTries[question.id]).length;
  const shown = stretches.slice(0, opened);
  const lastShown = shown[shown.length - 1] ?? [];
  const lastTest = lastShown.findLast((block) => block.type === "test") as LessonTestBlock | undefined;
  const settled = (question: LessonQuestion) =>
    strict ? answers[question.id]?.correct === true : Boolean(answers[question.id]);
  const testDone = !lastTest || lastTest.questions.every(settled);
  const atEnd = opened >= stretches.length;

  function answer(question: LessonQuestion, given: string) {
    const right = isRightAnswer(question, given);
    setAnswers((current) => ({ ...current, [question.id]: { correct: right, given } }));
    setFirstTries((current) => (question.id in current ? current : { ...current, [question.id]: right }));
  }

  // A strict lesson's wrong answer, cleared to try again.
  function retry(question: LessonQuestion) {
    setAnswers((current) => {
      const next = { ...current };
      delete next[question.id];
      return next;
    });
  }

  function next() {
    setOpened((count) => count + 1);
    window.setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }

  function finish() {
    if (preview || !courseSlug) {
      setResult({ firstTime: true, xpAwarded: lesson.xpReward, totalXp: null, reviewItemsAdded: lesson.reviewItems });
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        const given = Object.fromEntries(Object.entries(answers).map(([id, answer]) => [id, answer.given]));
        setResult(await completeLesson(courseSlug, lesson.id, { correct, total: questions.length }, given));
      } catch {
        setError(t("lesson_player.finish_error", "That didn't save. Try again."));
      }
    });
  }

  // Answers in the Test yourself tab, cleared to go again.
  function resetPractice() {
    const ids = new Set(practice.flatMap((block) => block.questions.map((question) => question.id)));
    setAnswers((current) => Object.fromEntries(Object.entries(current).filter(([id]) => !ids.has(id))));
  }

  const practiceQuestions = practice.flatMap((block) => block.questions);
  const practiceRight = practiceQuestions.filter((question) => answers[question.id]?.correct).length;
  const practiceAnswered = practiceQuestions.filter((question) => answers[question.id]).length;

  return (
    <div className="flex flex-col gap-5">
      {practice.length > 0 && (
        <LessonTabs
          tab={tab}
          onChange={setTab}
          practiceCount={practiceQuestions.length}
        />
      )}

      {/* Test yourself: every practice question at once, as often as they
          like — kept mounted, so answers survive switching tabs. */}
      {practice.length > 0 && (
        <div className={cn("flex flex-col gap-5", tab !== "practice" && "hidden")}>
          <div
            style={hueVars(HUES.goldenOchre)}
            className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border-2 border-(--sticker-line) bg-(--sticker-wash) px-4 py-3"
          >
            <p className="font-nunito text-sm font-bold text-sumi-soft">
              {t(
                "lesson_player.practice_intro",
                "Practise what the lesson covers. These aren't scored — have as many goes as you like.",
              )}
            </p>
            <div className="flex items-center gap-3">
              <span className="sticker -rotate-2 rounded-full px-3 py-0.5 font-nunito text-sm font-black">
                {t("lesson_player.practice_score", "{{right}}/{{total}} right", {
                  right: practiceRight,
                  total: practiceQuestions.length,
                })}
              </span>
              {practiceAnswered > 0 && (
                <Button size="sm" variant="secondary" onClick={resetPractice}>
                  <RotateCcw aria-hidden className="h-4 w-4" />
                  {t("lesson_player.practice_reset", "Start again")}
                </Button>
              )}
            </div>
          </div>
          {practice.map((set) => (
            <TestView
              key={set.id}
              block={set}
              practice
              answers={answers}
              strict={false}
              onAnswer={answer}
              onRetry={retry}
            />
          ))}
          <div className="flex justify-center">
            <Button size="lg" variant="secondary" onClick={() => setTab("lesson")}>
              {t("lesson_player.back_to_lesson", "Back to the lesson")}
            </Button>
          </div>
        </div>
      )}

      <div className={cn("flex flex-col gap-5", tab !== "lesson" && "hidden")}>
      {shown.map((stretch, index) => (
        <div key={index} ref={index === shown.length - 1 ? endRef : undefined} className="flex scroll-mt-24 flex-col gap-5">
          {stretch.map((block) => (
            <motion.div
              key={block.id}
              initial={index === 0 ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
            >
              <LessonBlockView
                block={block}
                audioUrls={lesson.audioUrls}
                answers={answers}
                strict={strict}
                onAnswer={answer}
                onRetry={retry}
              />
            </motion.div>
          ))}
        </div>
      ))}

      {blocks.length === 0 && (
        <p className="rounded-3xl border-2 border-dashed border-card-border px-4 py-8 text-center font-nunito font-bold text-sumi-soft">
          {t("lesson_player.empty", "Nothing in this lesson yet.")}
        </p>
      )}

      {result ? (
        <LessonFinished
          result={result}
          questions={questions.length}
          correct={correct}
          preview={preview}
          courseSlug={courseSlug}
          nextHref={nextHref}
        />
      ) : !atEnd ? (
        <div className="flex justify-center">
          <Button size="lg" onClick={next} disabled={!testDone}>
            {testDone
              ? t("lesson_player.continue", "Continue")
              : strict
                ? t("lesson_player.all_right_first", "Get every answer right to carry on")
                : t("lesson_player.answer_first", "Answer the questions to carry on")}
            {testDone && <ArrowRight aria-hidden className="h-5 w-5" />}
          </Button>
        </div>
      ) : (
        <div
          style={hueVars(HUES.jadeGreen)}
          className="flex flex-col items-center gap-3 rounded-4xl border-2 border-(--sticker-line) bg-(--sticker-wash) p-5 text-center shadow-[3px_4px_0_0_var(--sticker-line)]"
        >
          <p className="font-nunito font-extrabold text-sumi">
            {lesson.completed
              ? t("lesson_player.done_before", "You've finished this lesson before — go again any time.")
              : lesson.reviewItems > 0
                ? t("lesson_player.ready_reviews", "Finish to earn {{xp}} XP and add {{count}} items to your reviews.", {
                    xp: lesson.xpReward,
                    count: lesson.reviewItems,
                  })
                : t("lesson_player.ready", "Finish to earn {{xp}} XP.", { xp: lesson.xpReward })}
          </p>
          {strict && questions.length > 0 && !lesson.completed && (
            <p className="-mt-1 text-sm font-semibold text-sumi-soft">
              {t("lesson_player.strict_note", "Every answer has to be right to finish.")}
            </p>
          )}
          <Button size="lg" onClick={finish} disabled={!testDone || pending}>
            <CircleCheck aria-hidden className="h-5 w-5" />
            {pending ? t("common.please_wait", "Please wait…") : t("lesson_player.finish", "Finish lesson")}
          </Button>
          {error && <p className="text-sm font-semibold text-shu">{error}</p>}
        </div>
      )}
      </div>
    </div>
  );
}

// "Lesson" and "Test yourself", over the lesson — only when it has
// practice questions.
function LessonTabs({
  tab,
  onChange,
  practiceCount,
}: {
  tab: "lesson" | "practice";
  onChange: (tab: "lesson" | "practice") => void;
  practiceCount: number;
}) {
  const t = useTranslations();
  const tabs = [
    { key: "lesson" as const, hue: HUES.oceanBlue, icon: BookOpenText, label: t("lesson_player.tab_lesson", "Lesson") },
    {
      key: "practice" as const,
      hue: HUES.goldenOchre,
      icon: Lightbulb,
      label: t("lesson_player.test_yourself", "Test yourself"),
      count: practiceCount,
    },
  ];
  return (
    <div role="tablist" className="flex flex-wrap gap-2">
      {tabs.map(({ key, hue, icon: Icon, label, count }) => (
        <button
          key={key}
          type="button"
          role="tab"
          aria-selected={tab === key}
          onClick={() => onChange(key)}
          style={hueVars(hue)}
          className={cn(
            "inline-flex items-center gap-2 rounded-full px-4 py-2 font-nunito text-sm font-extrabold transition",
            tab === key
              ? "sticker -rotate-1"
              : "border-2 border-(--sticker-line) bg-raised text-(--sticker-ink) hover:-translate-y-0.5 hover:bg-(--sticker-wash) dark:text-(--sticker)",
          )}
        >
          <Icon aria-hidden className="h-4 w-4" strokeWidth={2.5} />
          {label}
          {count !== undefined && (
            <span
              className={cn(
                "rounded-full px-1.5 text-xs font-black",
                tab === key ? "bg-white/25" : "bg-(--sticker-wash)",
              )}
            >
              {count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

// --- Blocks -------------------------------------------------------------------

function LessonBlockView({
  block,
  audioUrls,
  answers,
  strict,
  onAnswer,
  onRetry,
}: {
  block: LessonBlock;
  audioUrls: Record<string, string>;
  answers: Record<string, Answer>;
  strict: boolean;
  onAnswer: (question: LessonQuestion, given: string) => void;
  onRetry: (question: LessonQuestion) => void;
}) {
  switch (block.type) {
    case "heading":
      return (
        <div className="pt-2">
          {block.target && (
            <h2 className="font-nunito text-2xl leading-tight font-black text-sumi sm:text-3xl">{block.target}</h2>
          )}
          {block.source && <p className="mt-1 font-nunito text-base font-bold text-sumi-soft">{block.source}</p>}
        </div>
      );
    case "text":
      return (
        <div className="flex flex-col gap-2">
          {block.target && <p className="text-lg leading-relaxed whitespace-pre-line text-sumi">{block.target}</p>}
          {block.source && (
            <p
              className={cn(
                "leading-relaxed whitespace-pre-line text-sumi-soft",
                block.target && "border-l-4 border-card-border pl-3",
              )}
            >
              {block.source}
            </p>
          )}
        </div>
      );
    case "translations":
      return <TranslationsView block={block} />;
    case "audio":
      return <AudioView block={block} url={block.audioKey ? audioUrls[block.audioKey] : undefined} />;
    case "test":
      return <TestView block={block} answers={answers} strict={strict} onAnswer={onAnswer} onRetry={onRetry} />;
  }
}

function TranslationsView({ block }: { block: LessonTranslationsBlock }) {
  const items = block.items.filter((item) => item.target || item.source);
  return (
    <section
      className={cn(
        HUE_VAR_CLASSES.oceanBlue,
        "overflow-hidden rounded-3xl border-2 border-(--sticker-line) bg-raised shadow-[3px_4px_0_0_var(--sticker-line)]",
      )}
    >
      {block.title && (
        <h3 className="border-b-2 border-(--sticker-line) bg-(--sticker-wash) px-4 py-2.5 font-nunito font-black text-(--sticker-ink) dark:text-(--sticker)">
          {block.title}
        </h3>
      )}
      <ul className="divide-y-2 divide-(--sticker-wash)">
        {items.map((item) => (
          <li key={item.id} className="grid grid-cols-1 gap-x-4 gap-y-0.5 px-4 py-2.5 sm:grid-cols-2 sm:items-center">
            <span className="font-nunito text-lg font-extrabold text-sumi">{item.target}</span>
            <span className="text-sumi-soft">{item.source}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function AudioView({ block, url }: { block: LessonAudioBlock; url?: string }) {
  const t = useTranslations();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  if (!url) return null;

  function toggle() {
    let audio = audioRef.current;
    if (!audio) {
      audio = new Audio(url);
      audio.addEventListener("timeupdate", () => {
        if (audio && audio.duration) setProgress(audio.currentTime / audio.duration);
      });
      audio.addEventListener("ended", () => {
        setPlaying(false);
        setProgress(0);
      });
      audioRef.current = audio;
    }
    if (playing) {
      audio.pause();
      setPlaying(false);
    } else {
      setAudioSession("transient");
      audio.play().then(
        () => setPlaying(true),
        () => setPlaying(false),
      );
    }
  }

  return (
    <div
      style={hueVars(HUES.tangerine)}
      className="flex items-start gap-4 rounded-3xl border-2 border-(--sticker-line) bg-(--sticker-wash) p-4 shadow-[3px_4px_0_0_var(--sticker-line)]"
    >
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? t("lesson_player.pause", "Pause") : t("lesson_player.play", "Play")}
        className="sticker flex h-14 w-14 shrink-0 -rotate-3 items-center justify-center rounded-2xl transition hover:-translate-y-0.5"
      >
        {playing ? (
          <Pause aria-hidden className="h-6 w-6" strokeWidth={2.5} />
        ) : (
          <Play aria-hidden className="h-6 w-6 translate-x-0.5" strokeWidth={2.5} />
        )}
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className="flex items-center gap-1.5 font-nunito font-black text-(--sticker-ink) dark:text-(--sticker)">
          <Volume2 aria-hidden className="h-4 w-4" />
          {block.label || t("lesson_player.listen", "Listen")}
        </p>
        <div className="h-2 overflow-hidden rounded-full bg-raised">
          <div className="h-full rounded-full bg-(--sticker) transition-[width]" style={{ width: `${progress * 100}%` }} />
        </div>
        {block.transcript && <p className="whitespace-pre-line text-sumi-soft">{block.transcript}</p>}
      </div>
    </div>
  );
}

// A test — or a "Test yourself" set (`practice`), asked the same way but
// unscored: golden rather than purple, the answer always shown, and
// another go offered on each question.
function TestView({
  block,
  practice = false,
  answers,
  strict,
  onAnswer,
  onRetry,
}: {
  block: LessonTestBlock | LessonPracticeSet;
  practice?: boolean;
  answers: Record<string, Answer>;
  strict: boolean;
  onAnswer: (question: LessonQuestion, given: string) => void;
  onRetry: (question: LessonQuestion) => void;
}) {
  const t = useTranslations();
  const Icon = practice ? Lightbulb : Sparkles;
  return (
    <section
      style={hueVars(practice ? HUES.goldenOchre : HUES.lavender)}
      className={cn(
        "flex flex-col gap-4 rounded-4xl border-2 border-(--sticker-line) bg-(--sticker-wash) p-5 sm:p-6",
        practice ? "border-dashed" : "shadow-[4px_6px_0_0_var(--sticker-line)]",
      )}
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="sticker flex h-9 w-9 shrink-0 -rotate-6 items-center justify-center rounded-xl">
          <Icon aria-hidden className="h-4.5 w-4.5" strokeWidth={2.5} />
        </span>
        <h3 className="font-nunito text-lg font-black text-sumi">
          {block.title ||
            (practice ? t("lesson_player.test_yourself", "Test yourself") : t("lesson_player.quick_test", "Quick test"))}
        </h3>
      </div>
      <ol className="flex flex-col gap-4">
        {block.questions.map((question, index) => (
          <li key={question.id} className="flex flex-col gap-2 rounded-3xl border-2 border-(--sticker-line) bg-raised p-4">
            <p className="font-nunito font-extrabold text-sumi">
              <span className="mr-1.5 text-(--sticker-ink) dark:text-(--sticker)">{index + 1}.</span>
              {question.prompt}
              {question.source && (
                <span className="mt-0.5 block text-sm font-bold text-sumi-soft">{question.source}</span>
              )}
            </p>
            {question.kind === "choice" ? (
              <ChoiceQuestion question={question} answer={answers[question.id]} strict={strict} onAnswer={onAnswer} />
            ) : (
              <TypedQuestion
                key={answers[question.id] ? "answered" : "open"}
                question={question}
                answer={answers[question.id]}
                strict={strict}
                onAnswer={onAnswer}
              />
            )}
            {practice && answers[question.id] && (
              <button
                type="button"
                onClick={() => onRetry(question)}
                className="inline-flex items-center gap-1.5 self-start font-nunito text-sm font-extrabold text-sumi-soft transition hover:text-sumi"
              >
                <RotateCcw aria-hidden className="h-3.5 w-3.5" />
                {t("lesson_player.another_go", "Have another go")}
              </button>
            )}
            {strict && answers[question.id]?.correct === false && (
              <div
                style={hueVars(HUES.raspberry)}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-(--sticker-line) bg-(--sticker-wash) px-3 py-2"
              >
                <span className="font-nunito text-sm font-extrabold text-(--sticker-ink) dark:text-(--sticker)">
                  {t("lesson_player.not_quite", "Not quite — have another go.")}
                </span>
                <Button size="sm" variant="secondary" onClick={() => onRetry(question)}>
                  <RotateCcw aria-hidden className="h-4 w-4" />
                  {t("lesson_player.try_again", "Try again")}
                </Button>
              </div>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

function ChoiceQuestion({
  question,
  answer,
  strict,
  onAnswer,
}: {
  question: Extract<LessonQuestion, { kind: "choice" }>;
  answer?: Answer;
  // A strict lesson doesn't give the right answer away after a wrong one.
  strict: boolean;
  onAnswer: (question: LessonQuestion, given: string) => void;
}) {
  const options = useMemo(
    () => seededShuffle(question.options.filter(Boolean), question.id),
    [question.id, question.options],
  );
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {options.map((option) => {
        const right = option === question.options[0];
        const picked = answer?.given === option;
        const state = !answer
          ? "idle"
          : picked
            ? right
              ? "right"
              : "wrong"
            : right && !strict
              ? "right"
              : "faded";
        return (
          <button
            key={option}
            type="button"
            disabled={Boolean(answer)}
            onClick={() => onAnswer(question, option)}
            style={
              state === "right" ? hueVars(HUES.jadeGreen) : state === "wrong" ? hueVars(HUES.raspberry) : undefined
            }
            className={cn(
              "flex items-center justify-between gap-2 rounded-2xl border-2 px-4 py-3 text-left font-nunito font-extrabold transition",
              state === "idle" &&
                "border-(--sticker-line) bg-raised text-sumi hover:-translate-y-0.5 hover:bg-(--sticker-wash)",
              (state === "right" || state === "wrong") &&
                "border-(--sticker-line-strong) bg-(--sticker-wash) text-(--sticker-ink) dark:text-(--sticker)",
              state === "faded" && "border-card-border bg-raised text-sumi-soft opacity-60",
            )}
          >
            {option}
            {state === "right" && <Check aria-hidden className="h-5 w-5 shrink-0" strokeWidth={3} />}
            {state === "wrong" && <X aria-hidden className="h-5 w-5 shrink-0" strokeWidth={3} />}
          </button>
        );
      })}
    </div>
  );
}

function TypedQuestion({
  question,
  answer,
  strict,
  onAnswer,
}: {
  question: Extract<LessonQuestion, { kind: "typed" }>;
  answer?: Answer;
  strict: boolean;
  onAnswer: (question: LessonQuestion, given: string) => void;
}) {
  const t = useTranslations();
  const [value, setValue] = useState("");
  const expected = question.answers.find(Boolean) ?? "";
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (value.trim()) onAnswer(question, value);
      }}
    >
      <div className="flex gap-2">
        <input
          value={answer ? answer.given : value}
          onChange={(event) => setValue(event.target.value)}
          disabled={Boolean(answer)}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          placeholder={t("lesson_player.type_answer", "Type your answer")}
          style={answer ? hueVars(answer.correct ? HUES.jadeGreen : HUES.raspberry) : undefined}
          className={cn(
            "min-w-0 flex-1 rounded-2xl border-2 border-(--sticker-line) bg-raised px-4 py-2.5 text-base text-sumi outline-none focus:border-(--sticker-line-strong)",
            answer && "bg-(--sticker-wash) font-bold",
          )}
        />
        {!answer && (
          <Button type="submit" disabled={!value.trim()}>
            {t("lesson_player.check", "Check")}
          </Button>
        )}
      </div>
      {answer && (answer.correct || !strict) && (
        <p
          style={hueVars(answer.correct ? HUES.jadeGreen : HUES.raspberry)}
          className="font-nunito text-sm font-extrabold text-(--sticker-ink) dark:text-(--sticker)"
        >
          {answer.correct
            ? t("lesson_player.correct", "That's right!")
            : t("lesson_player.answer_was", "The answer: {{answer}}", { answer: expected })}
        </p>
      )}
    </form>
  );
}

// --- Finished -----------------------------------------------------------------

function LessonFinished({
  result,
  questions,
  correct,
  preview,
  courseSlug,
  nextHref,
}: {
  result: LessonCompleteResult;
  questions: number;
  correct: number;
  preview: boolean;
  courseSlug?: string;
  nextHref?: string | null;
}) {
  const t = useTranslations();
  const tiles = [
    questions > 0 && {
      hue: HUES.lavender,
      value: `${correct}/${questions}`,
      label: t("lesson_player.score", "Questions right"),
    },
    result.xpAwarded > 0 && {
      hue: HUES.goldenOchre,
      value: `+${result.xpAwarded}`,
      label: t("lesson_player.xp", "XP earned"),
    },
    result.reviewItemsAdded > 0 && {
      hue: HUES.oceanBlue,
      value: `${result.reviewItemsAdded}`,
      label: t("lesson_player.added", "Added to reviews"),
    },
  ].filter((tile) => tile !== false);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95, y: 12 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 260, damping: 20 }}
      style={hueVars(HUES.jadeGreen)}
      className="flex flex-col items-center gap-4 rounded-4xl border-2 border-(--sticker-line) bg-(--sticker-wash) p-6 text-center shadow-[4px_6px_0_0_var(--sticker-line)]"
    >
      <span className="sticker flex h-14 w-14 -rotate-6 items-center justify-center rounded-2xl">
        <CircleCheck aria-hidden className="h-7 w-7" strokeWidth={2.5} />
      </span>
      <div>
        <h2 className="font-nunito text-2xl font-black text-sumi">
          {t("lesson_player.finished", "Lesson finished!")}
        </h2>
        {!result.firstTime && (
          <p className="mt-1 text-sm text-sumi-soft">
            {t("lesson_player.again", "You'd already finished this one, so no new XP this time.")}
          </p>
        )}
        {preview && (
          <p className="mt-1 text-sm text-sumi-soft">
            {t("lesson_player.preview_note", "Preview — nothing was saved.")}
          </p>
        )}
      </div>
      {tiles.length > 0 && (
        <div className="flex flex-wrap justify-center gap-3">
          {tiles.map((tile) => (
            <div
              key={tile.label}
              style={hueVars(tile.hue)}
              className="flex min-w-28 flex-col items-center rounded-2xl border-2 border-(--sticker-line) bg-raised px-4 py-3"
            >
              <span className="font-nunito text-2xl font-black text-(--sticker-ink) dark:text-(--sticker)">
                {tile.value}
              </span>
              <span className="text-xs font-bold text-sumi-soft">{tile.label}</span>
            </div>
          ))}
        </div>
      )}
      {/* Done: back to the dashboard — or straight on to the deck's next
          lesson, for those who want more. */}
      {!preview && courseSlug && (
        <div className="flex flex-wrap justify-center gap-2">
          <Button href={`/dashboard/courses/${courseSlug}`} size="lg">
            {t("lesson_player.back_to_dashboard", "Back to dashboard")}
            <ArrowRight aria-hidden className="h-5 w-5" />
          </Button>
          {nextHref && (
            <Button href={nextHref} size="lg" variant="secondary">
              {t("lesson_player.next_lesson", "Next lesson")}
            </Button>
          )}
        </div>
      )}
      {!preview && courseSlug && result.firstTime && <StreakCelebration courseSlug={courseSlug} />}
    </motion.div>
  );
}
