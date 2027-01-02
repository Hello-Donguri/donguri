"use client";

import { useCallback, useEffect, useEffectEvent, useMemo, useRef } from "react";
import { Check, Volume2, X } from "lucide-react";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import { useRecording, useSpeech } from "@/lib/speech";
import { countListen } from "@/lib/listens";
import { useTranslations } from "@/components/i18n/locale-provider";
import { Jyutping, ToneHelp } from "@/components/vocab/jyutping";
import { HintText } from "@/components/vocab/hint-text";
import type { MultipleChoiceQuestion, OptionMeaning, QuizOption, WordAudio } from "@/lib/definitions";
import type { RetryReason } from "@/lib/actions/vocab";
import { Text } from "@/components/ui/text";
import { HUE_VAR_CLASSES } from "@/components/ui/hue";
import { GrammarMarked } from "@/components/vocab/grammar-marked";
import { hasGrammarMarks } from "@/lib/grammar-marks";
// The listen buttons, in Donguri's blue sticker style wherever they sit:
// a tinted pill with a darker rim and small hard shadow that it presses
// into when tapped.
const LISTEN_BASE = `${HUE_VAR_CLASSES.oceanBlue} border-2 border-(--sticker-line-strong) bg-(--sticker-wash) text-(--sticker-ink) shadow-[2px_3px_0_0_var(--sticker-line)] transition hover:-translate-y-0.5 hover:bg-(--sticker-band) active:translate-y-0.5 active:shadow-none disabled:opacity-60 dark:text-(--sticker)`;
const LISTEN_PILL = `${LISTEN_BASE} inline-flex h-9 items-center justify-center gap-2 rounded-full px-4 font-nunito text-sm font-extrabold`;
const LISTEN_ICON = `${LISTEN_BASE} relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full`;


// The word's uploaded recordings, one button each — female, then male —
// in place of the read-through. "icon" is SpeakButton's round button with
// a ♀/♂ tag; "labelled" is ListenButton's pill with the voice named.
// `wordId`, when it's the word itself being played, counts each listen
// (see countListen).
function RecordingButtons({
  text,
  audio,
  variant,
  wordId,
}: {
  text: string;
  audio: WordAudio;
  variant: "icon" | "labelled";
  wordId?: string;
}) {
  const t = useTranslations();
  const { play, playing } = useRecording();
  const voices = [
    { url: audio.female, symbol: "♀", label: t("session_ui.female_voice", "Female"), source: "female" as const },
    { url: audio.male, symbol: "♂", label: t("session_ui.male_voice", "Male"), source: "male" as const },
  ].filter(
    (voice): voice is { url: string; symbol: string; label: string; source: "female" | "male" } => voice.url !== null,
  );

  return (
    <span className="inline-flex shrink-0 items-center gap-2">
      {voices.map((voice) => {
        const active = playing === voice.url;
        const ariaLabel = t("session_ui.listen_to_voice", "Listen to {{text}} ({{voice}} voice)", {
          text,
          voice: voice.label.toLowerCase(),
        });
        return variant === "icon" ? (
          <button
            key={voice.url}
            type="button"
            onClick={() => {
              play(voice.url);
              countListen(wordId, voice.source);
            }}
            aria-label={ariaLabel}
            className={LISTEN_ICON}
          >
            <Volume2 aria-hidden className={`h-5 w-5 ${active ? "animate-pulse" : ""}`} strokeWidth={2.5} />
            <span
              aria-hidden
              className="absolute -right-1.5 -bottom-1.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-raised bg-(--sticker) text-[11px] font-bold leading-none text-white"
            >
              {voice.symbol}
            </span>
          </button>
        ) : (
          <button
            key={voice.url}
            type="button"
            onClick={() => {
              play(voice.url);
              countListen(wordId, voice.source);
            }}
            aria-label={ariaLabel}
            className={LISTEN_PILL}
          >
            <Volume2 aria-hidden className={`h-4 w-4 ${active ? "animate-pulse" : ""}`} strokeWidth={2.5} />
            {voice.label}
          </button>
        );
      })}
    </span>
  );
}

// Plays the word: its recordings when it has any (see RecordingButtons),
// otherwise the browser's read-through.
// `wordId` (when it's the word itself, not a sentence) counts each listen.
export const SpeakButton = ({
  text,
  language,
  audio = null,
  wordId,
}: {
  text: string;
  language: string;
  audio?: WordAudio | null;
  wordId?: string;
}) => {
  if (audio) return <RecordingButtons text={text} audio={audio} variant="icon" wordId={wordId} />;
  return <ReadThroughSpeakButton text={text} language={language} wordId={wordId} />;
};

const ReadThroughSpeakButton = ({ text, language, wordId }: { text: string; language: string; wordId?: string }) => {
  const t = useTranslations();
  const { speak, speaking } = useSpeech();

  return (
    <button
      type="button"
      onClick={() => {
        speak(text, language);
        countListen(wordId, "speech");
      }}
      aria-label={t("session_ui.listen_to", "Listen to {{text}}", { text })}
      disabled={speaking}
      className={LISTEN_ICON}
    >
      <Volume2
        aria-hidden
        className={`h-5 w-5 ${speaking ? "animate-pulse" : ""}`}
        strokeWidth={2.5}
      />
    </button>
  );
};

// The learn card's labelled take on SpeakButton. Kept small and quiet so it
// reads as "hear the pronunciation above", not as the word's meaning.
export const ListenButton = ({
  text,
  language,
  audio = null,
  wordId,
}: {
  text: string;
  language: string;
  audio?: WordAudio | null;
  wordId?: string;
}) => {
  if (audio) return <RecordingButtons text={text} audio={audio} variant="labelled" wordId={wordId} />;
  return <ReadThroughListenButton text={text} language={language} wordId={wordId} />;
};

const ReadThroughListenButton = ({ text, language, wordId }: { text: string; language: string; wordId?: string }) => {
  const t = useTranslations();
  const { speak, speaking } = useSpeech();

  return (
    <button
      type="button"
      onClick={() => {
        speak(text, language);
        countListen(wordId, "speech");
      }}
      aria-label={t("session_ui.listen_to", "Listen to {{text}}", { text })}
      disabled={speaking}
      className={LISTEN_PILL}
    >
      <Volume2 aria-hidden className={`h-4 w-4 ${speaking ? "animate-pulse" : ""}`} strokeWidth={2.5} />
      {t("session_ui.listen", "Listen")}
    </button>
  );
};

// Segmented progress (the learn card) — one bar per word, filled up to the
// current one.
// How far through the batch, as a row of little sticker bars. Done ones
// filled in the hue (--sticker, from the card it sits on — blue
// elsewhere), the rest outlined. `onSticker`: drawn on a solid sticker of
// that hue (the learn card's progress pill), so done ones go white.
export const ProgressSegments = ({
  current,
  total,
  onSticker = false,
}: {
  current: number;
  total: number;
  onSticker?: boolean;
}) => (
  <div
    className="flex w-full max-w-sm items-center justify-center gap-1.5"
    role="progressbar"
    aria-valuemin={1}
    aria-valuemax={total}
    aria-valuenow={current}
  >
    {/* Full-width bars for a short batch, shrinking to fit a long quiz. */}
    {Array.from({ length: total }).map((_, index) => {
      const done = index + 1 <= current;
      return (
        <span
          key={index}
          className={`h-2.5 max-w-11 min-w-1.5 flex-1 rounded-full border-[1.5px] transition-colors ${
            onSticker
              ? done
                ? "border-white bg-white"
                : "border-white/60 bg-transparent"
              : done
                ? "border-(--sticker-ink,var(--color-ai-dark)) bg-(--sticker,var(--color-ai))"
                : "border-(--sticker-line,rgb(0_0_0/0.12)) bg-raised"
          }`}
        />
      );
    })}
  </div>
);

export const ProgressDots = ({
  current,
  total,
}: {
  current: number;
  total: number;
}) => (
  <div
    className="flex items-center justify-center gap-2"
    role="progressbar"
    aria-valuemin={1}
    aria-valuemax={total}
    aria-valuenow={current}
  >
    {Array.from({ length: total }).map((_, index) => (
      <span
        key={index}
        className={`h-2 rounded-full transition-all ${
          index + 1 === current
            ? "w-7 bg-ai"
            : index + 1 < current
              ? "w-2 bg-ai/40"
              : "w-2 bg-sumi/10"
        }`}
      />
    ))}
  </div>
);

// What an answered question shows back — shared by the quiz and review
// sessions and the option grids below.
export type ChoiceFeedback = {
  correct: boolean;
  correctAnswer: string;
  selected: string;
  // Every accepted reading of a typed answer with more than one ("they /
  // them") — see alternativeReadings in lib/actions/vocab.ts.
  alternatives?: string[];
  // The full reading when a correct typed answer left off its bracketed
  // note ("you" for "you (plural)").
  fullAnswer?: string | null;
  // Right on the second go after a near miss (see RetryNote) — correct, but
  // for half XP.
  retried?: RetryReason;
  // What each multiple-choice option means, keyed by its text — revealed
  // under every option once answered.
  meanings?: Record<string, OptionMeaning>;
  // A cloze with several blanks (see ClozeCard's `inputs`): each blank's
  // answer, and whether the learner got it.
  correctAnswers?: string[];
  blanksCorrect?: boolean[];
};

// A nearly-right answer waiting to be typed again (see submitTypedAnswer's
// `retry` in lib/actions/vocab.ts): the right answer and why.
// `typed` is what the learner put, shown beside the answer to compare.
export type PendingRetry = { answer: string; reason: RetryReason; typed: string };

// Whether the next answer is a second go after a near miss, recorded for
// half XP. A "synonym" or "form" retry isn't: the learner just tries
// another word or form, as many times as they need, for the full XP.
export function isHalfXpRetry(retry: PendingRetry | null): retry is PendingRetry {
  return retry !== null && !isOpenRetry(retry);
}

// A retry that doesn't give the answer away — another word or another
// form is wanted — so it can be tried again and again, or skipped.
function isOpenRetry(retry: PendingRetry) {
  return retry.reason === "synonym" || retry.reason === "form" || retry.reason === "variant";
}

// What the learner typed, word by word (Jyutping syllable by syllable),
// with each one that doesn't match the answer in the same place marked.
function TypedComparison({ typed, answer }: { typed: string; answer: string }) {
  const answerWords = answer.trim().toLowerCase().split(/\s+/);
  return (
    <>
      {typed
        .trim()
        .split(/\s+/)
        .map((word, index) => (
          <span key={index}>
            {index > 0 && " "}
            <span
              className={
                word.toLowerCase() === answerWords[index]
                  ? undefined
                  : "text-shu-dark underline decoration-shu/60 decoration-wavy underline-offset-4"
              }
            >
              {word}
            </span>
          </span>
        ))}
    </>
  );
}

// Pops in when a typed answer was nearly right — a Jyutping answer with a
// tone wrong, or an English answer with a small spelling slip: the correct
// answer, and a prompt to type it in for half XP. For a synonym (one of
// the word's alternate answers) or another form of the word the answer
// stays hidden — they're asked for another word or form instead, with
// `onSkip` (marked wrong, answer shown) for when they really don't know.
export const RetryNote = ({
  retry,
  onSkip,
  skipping = false,
}: {
  retry: PendingRetry;
  onSkip?: () => void;
  skipping?: boolean;
}) => {
  const t = useTranslations();
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      key={`${retry.reason}-${retry.answer}`}
      role="status"
      aria-live="polite"
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.85, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={reduceMotion ? { duration: 0.15 } : { type: "spring", stiffness: 420, damping: 18 }}
      // The site's usual card: soft paper and a hairline border.
      className="mt-5 w-full rounded-3xl border border-card-border bg-washi-soft px-5 py-5 text-center text-sumi shadow-sm"
    >
      <Text variant="h2" as="p" tone="inherit" className="font-extrabold">
        {isOpenRetry(retry)
          ? t("test_session.nearly_there", "You're nearly there!")
          : t("test_session.nearly", "Nearly!")}
      </Text>
      {retry.reason === "synonym" ? (
        <Text variant="body" tone="inherit" className="mt-1 font-semibold">
          <strong className="text-lg">{retry.answer}</strong>{" "}
          {t("test_session.synonym_miss", "is close, but we're looking for another word.")}
        </Text>
      ) : retry.reason === "form" ? (
        <Text variant="body" tone="inherit" className="mt-1 font-semibold">
          <strong className="text-lg">{retry.answer}</strong>{" "}
          {t("test_session.form_miss", "is close, but we're looking for another form.")}
        </Text>
      ) : retry.reason === "variant" ? (
        <Text variant="body" tone="inherit" className="mt-1 font-semibold">
          <strong className="text-lg">{retry.answer}</strong>{" "}
          {t("test_session.variant_miss", "is close, but we're looking for a different spelling.")}
        </Text>
      ) : retry.reason === "tone" ? (
        <Text variant="body" tone="inherit" className="mt-1 font-semibold">
          {t("test_session.tone_miss", "So close — just the tones! It's")}{" "}
          <strong className="text-lg">
            <Jyutping text={retry.answer} />
          </strong>
        </Text>
      ) : (
        <Text variant="body" tone="inherit" className="mt-1 font-semibold">
          {t("test_session.spelling_miss", "The correct spelling is")}{" "}
          <strong className="text-lg">
            {/* A Jyutping answer (tone numbers) gets its tone colours. */}
            {/[a-z][1-6]\b/i.test(retry.answer) ? <Jyutping text={retry.answer} /> : retry.answer}
          </strong>
        </Text>
      )}
      {!isOpenRetry(retry) && retry.typed.trim() && (
        <Text variant="small" className="mt-1">
          {t("test_session.you_typed", "You typed")}{" "}
          <span className="font-semibold">
            <TypedComparison typed={retry.typed} answer={retry.answer} />
          </span>
        </Text>
      )}
      <Text variant="small" className="mt-2">
        {isOpenRetry(retry)
          ? t("test_session.synonym_retry", "Have another go — no XP lost.")
          : retry.reason === "tone"
            ? t("test_session.tone_retry", "Type it again with the right tones for half XP.")
            : t("test_session.spelling_retry", "Type it in correctly for half XP.")}
      </Text>
      {isOpenRetry(retry) && onSkip && (
        <button
          type="button"
          onClick={onSkip}
          disabled={skipping}
          className="mt-3 rounded-full px-4 py-1.5 text-sm font-semibold text-sumi-soft underline-offset-2 transition hover:bg-sumi/5 hover:text-sumi hover:underline disabled:opacity-60"
        >
          {t("test_session.skip_question", "Skip — I don't know")}
        </button>
      )}
    </motion.div>
  );
};

// The line under a correct answer that took a second go.
export function retriedMessage(reason: RetryReason, t: ReturnType<typeof useTranslations>) {
  return reason === "tone"
    ? t("test_session.tone_fixed", "Tones fixed — +0.5 XP this time.")
    : t("test_session.spelling_fixed", "Spelling fixed — +0.5 XP this time.");
}

function choiceStyle(feedback: ChoiceFeedback | null, option: string): string {
  if (!feedback) {
    return "border-sumi/10 bg-washi hover:-translate-y-0.5 hover:border-ai/40 hover:bg-ai-soft/30 hover:shadow-sm";
  }
  if (option === feedback.correctAnswer) {
    return "border-matcha bg-matcha-soft text-matcha-dark shadow-sm";
  }
  if (option === feedback.selected && !feedback.correct) {
    return "border-shu bg-shu/5 text-shu-dark";
  }
  return "border-sumi/10 bg-washi opacity-60";
}

// Each option's number badge colour, in turn — a splash of the app's
// palette so a page of answers isn't all beige.
const BADGE_COLOURS = [
  "bg-ai-soft text-ai-dark",
  "bg-sakura-soft text-sakura-dark",
  "bg-kin/25 text-sumi",
  "bg-matcha-soft text-matcha-dark",
  "bg-ai-soft text-ai-dark",
  "bg-sakura-soft text-sakura-dark",
];

// An option's number (which is also its keyboard shortcut — see
// useChoiceKeys) until it's answered, then a tick on the right answer and a
// cross on a wrong pick.
function ChoiceBadge({
  index,
  feedback,
  option,
}: {
  index: number;
  feedback: ChoiceFeedback | null;
  option: string;
}) {
  const t = useTranslations();

  if (feedback && option === feedback.correctAnswer) {
    return (
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-matcha text-washi shadow-sm"
        aria-label={t("test_session.correct_answer_aria", "Correct answer")}
      >
        <Check aria-hidden className="h-5 w-5" strokeWidth={3} />
      </span>
    );
  }
  if (feedback && option === feedback.selected && !feedback.correct) {
    return (
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-shu text-washi shadow-sm"
        aria-label={t("test_session.incorrect_answer_aria", "Incorrect answer")}
      >
        <X aria-hidden className="h-5 w-5" strokeWidth={3} />
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
        BADGE_COLOURS[index % BADGE_COLOURS.length]
      }`}
    >
      {index + 1}
    </span>
  );
}

const NEXT_KEYS = new Set(["ArrowDown", "ArrowRight"]);
const PREVIOUS_KEYS = new Set(["ArrowUp", "ArrowLeft"]);

// Keyboard control for an option list. Pressing 1, 2, 3… picks that option
// (the numbers on the badges). The arrow keys move focus between the
// options, wrapping round, and Enter then picks the focused one — the
// button's own Enter, so useEnterToContinue (which skips a focused button)
// never also fires. Ignored while typing into a field, with the lesson
// modal open, or once answered. Returns the refs to attach to each
// option's button.
function useChoiceKeys(count: number, disabled: boolean, onPick: (index: number) => void) {
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const pick = useEffectEvent(onPick);

  useEffect(() => {
    if (disabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable='true']")) return;
      if (document.querySelector("dialog[open]")) return;

      if (NEXT_KEYS.has(event.key) || PREVIOUS_KEYS.has(event.key)) {
        event.preventDefault();
        const buttons = optionRefs.current.slice(0, count);
        const current = buttons.findIndex((button) => button === document.activeElement);
        const step = NEXT_KEYS.has(event.key) ? 1 : -1;
        // From nowhere (or the speak button), Down starts at the top and
        // Up at the bottom.
        const next =
          current === -1 ? (step === 1 ? 0 : count - 1) : (current + step + count) % count;
        buttons[next]?.focus();
        return;
      }

      if (event.repeat) return;
      const index = Number(event.key) - 1;
      if (Number.isInteger(index) && index >= 0 && index < count) {
        event.preventDefault();
        pick(index);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [count, disabled]);

  return optionRefs;
}

// The focus ring an arrow key leaves on an option.
const FOCUS_RING = "outline-none focus-visible:ring-4 focus-visible:ring-ai/30";

// Short fill-ins (went/gone, 係/喺) — for a `form-choice` cloze, or any
// list of plain text options.
export const FormChoiceOptions = ({
  options,
  feedback,
  disabled,
  onChoose,
}: {
  options: { text: string; romanization: string | null }[];
  feedback: ChoiceFeedback | null;
  disabled: boolean;
  onChoose: (option: string) => void;
}) => {
  const optionRefs = useChoiceKeys(options.length, disabled, (index) =>
    onChoose(options[index].text),
  );

  return (
    <div className="mt-6 grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
      {options.map((option, index) => (
        <button
          key={option.text}
          ref={(element) => {
            optionRefs.current[index] = element;
          }}
          type="button"
          disabled={disabled}
          onClick={() => onChoose(option.text)}
          className={`flex min-h-16 items-center gap-4 rounded-2xl border-2 px-4 py-2.5 text-left text-lg font-semibold transition disabled:cursor-not-allowed ${FOCUS_RING} ${choiceStyle(feedback, option.text)}`}
        >
          <ChoiceBadge index={index} feedback={feedback} option={option.text} />
          <span className="flex min-w-0 flex-col">
            {option.text}
            {option.romanization && (
              <span className="mt-0.5 text-sm font-normal">
                <Jyutping text={option.romanization} explain={false} />
              </span>
            )}
            {/* Once answered: what every option means, not just the right one. */}
            {feedback?.meanings?.[option.text] && (
              <span className="mt-1 text-sm font-normal opacity-75">
                {feedback.meanings[option.text].text}
              </span>
            )}
          </span>
        </button>
      ))}
    </div>
  );
};

// The options for a `multiple-choice` question: whole terms or
// translations, with the term's romanization when it has one.
export const MultipleChoiceOptions = ({
  question,
  feedback,
  disabled,
  onChoose,
  singleColumn = false,
}: {
  question: MultipleChoiceQuestion;
  feedback: ChoiceFeedback | null;
  disabled: boolean;
  onChoose: (option: QuizOption) => void;
  // One option per row — for a narrow column (e.g. beside a picture).
  singleColumn?: boolean;
}) => {
  const t = useTranslations();
  const promptIsTargetLanguage = question.direction === "term-to-translation";
  const optionRefs = useChoiceKeys(question.options.length, disabled, (index) =>
    onChoose(question.options[index]),
  );

  return (
    <div
      className={`mt-6 grid w-full grid-cols-1 gap-3 ${singleColumn ? "" : "md:grid-cols-2"}`}
    >
      {question.options.map((option, index) => {
        const meaning = feedback?.meanings?.[option.text];
        return (
          <div
            key={option.text}
            // The ring goes on the whole row, since the focusable button is
            // only its middle (the speak button sits beside it).
            className={`flex min-h-16 items-center gap-4 rounded-2xl border-2 px-4 py-2.5 transition has-[[data-option]:focus-visible]:ring-4 has-[[data-option]:focus-visible]:ring-ai/30 ${choiceStyle(feedback, option.text)}`}
          >
            <ChoiceBadge index={index} feedback={feedback} option={option.text} />
            <button
              ref={(element) => {
                optionRefs.current[index] = element;
              }}
              data-option
              type="button"
              disabled={disabled}
              onClick={() => onChoose(option)}
              aria-label={t("test_session.choose_option", "Choose {{option}}", {
                option: option.text,
              })}
              className="flex min-w-0 flex-1 items-center self-stretch text-left text-lg font-semibold outline-none disabled:cursor-not-allowed"
            >
              <span className="capitalize">
                {option.text}
                {option.romanization && (
                  <span className="mt-0.5 block text-sm font-normal lowercase">
                    <Jyutping text={option.romanization} explain={false} />
                  </span>
                )}
                {meaning && (
                  <span className="mt-1 block text-sm font-normal normal-case opacity-75">
                    {meaning.text}
                    {meaning.romanization && (
                      <span className="lowercase">
                        {" "}
                        (<Jyutping text={meaning.romanization} explain={false} />)
                      </span>
                    )}
                  </span>
                )}
              </span>
            </button>
            {!promptIsTargetLanguage && (
              <SpeakButton text={option.text} language={question.targetLanguage} audio={option.audio} />
            )}
          </div>
        );
      })}
    </div>
  );
};

const BLANK = "___";

// Hands an element to a ref passed in from outside, whichever kind it is.
function setRef<T>(ref: React.Ref<T> | undefined, value: T | null) {
  if (typeof ref === "function") ref(value);
  else if (ref) ref.current = value;
}

// A fill-in-the-blank prompt: the learner's-language translation, the
// target sentence with the blank picked out as a coloured slot (green for
// grammar, blue for vocab), and — when there is one — the romanization
// underneath with the same syllables blanked. Once answered, the slot
// fills in with the correct answer.
export const ClozeCard = ({
  sentence,
  translation,
  highlight,
  romanization,
  path,
  feedback,
  blankWords = 1,
  inputs,
}: {
  sentence: string;
  translation: string;
  // The part of `translation` that corresponds to the blank, marked in the
  // blank's own colour — null to show the translation plain.
  highlight: string | null;
  romanization: string | null;
  path: "vocab" | "grammar";
  feedback: ChoiceFeedback | null;
  // How many words the answer is — one box each, so "___ live here?" shows
  // two boxes for "Does he".
  blankWords?: number;
  // A sentence with several blanks to type (a grammar example's "&&&"
  // marks): a box in each blank, typed straight into the sentence. Enter
  // in any of them submits.
  inputs?: {
    values: string[];
    onChange: (index: number, value: string) => void;
    onSubmit: () => void;
    disabled: boolean;
    inputRef?: React.Ref<HTMLInputElement>;
  };
}) => {
  const t = useTranslations();
  const blankCount = sentence.split(BLANK).length - 1;
  // Each blank's box, for Space to move on to the next one.
  const blankRefs = useRef<(HTMLInputElement | null)[]>([]);
  // Each box's ref callback, made once per question rather than inline:
  // an inline callback is a new function every render, so React detaches
  // and re-attaches it on each keystroke — and the first box's goes on to
  // `inputRef` (see useAnswerFocus), which focuses it, pulling the cursor
  // back from the second box after one letter.
  const inputRef = inputs?.inputRef;
  const slotRefs = useMemo(
    () =>
      Array.from({ length: blankCount }, (_, index) => (element: HTMLInputElement | null) => {
        blankRefs.current[index] = element;
        if (index === 0) setRef(inputRef, element);
      }),
    [blankCount, inputRef],
  );
  const highlightIndex = highlight ? translation.indexOf(highlight) : -1;
  // Once answered, the right answer fills the boxes a word each — or all of
  // it in one box, if it's an accepted answer with a different word count.
  const answerWords = feedback?.correctAnswer.trim().split(/\s+/) ?? [];
  const boxes =
    feedback && answerWords.length !== blankWords
      ? [feedback.correctAnswer]
      : Array.from({ length: Math.max(blankWords, 1) }, (_, index) => answerWords[index] ?? " ");
  const slotStyle = !feedback
    ? path === "grammar"
      ? "bg-matcha-soft text-matcha-dark ring-matcha/50"
      : "bg-ai-soft text-ai-dark ring-ai/50"
    : feedback.correct
      ? "bg-matcha-soft text-matcha-dark ring-matcha"
      : "bg-shu/10 text-shu-dark ring-shu/60";
  const answeredStyle = (correct: boolean) =>
    correct ? "bg-matcha-soft text-matcha-dark ring-matcha" : "bg-shu/10 text-shu-dark ring-shu/60";

  // One blank of a typed-in-place sentence: its box to type in, then — once
  // checked — its answer, marked right or wrong on its own.
  const inputSlot = (key: number) => {
    const index = key - 1;
    if (feedback?.correctAnswers) {
      return (
        <span
          key={key}
          className={`mx-1 inline-block min-w-[2.5em] rounded-lg px-2 ring-2 transition-colors ${answeredStyle(
            feedback.blanksCorrect?.[index] ?? feedback.correct,
          )}`}
        >
          {feedback.correctAnswers[index] ?? " "}
        </span>
      );
    }
    const value = inputs?.values[index] ?? "";
    return (
      <input
        key={key}
        ref={slotRefs[index]}
        type="text"
        value={value}
        onChange={(event) => inputs?.onChange(index, event.target.value)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Enter") {
            event.preventDefault();
            inputs?.onSubmit();
          }
          // Space moves on to the next blank, since a blank holds a single
          // word. In the last blank it types a space as usual.
          const next = blankRefs.current[index + 1];
          if (event.key === " " && next) {
            event.preventDefault();
            next.focus();
          }
        }}
        disabled={inputs?.disabled}
        aria-label={t("test_session.blank_n", "Blank {{n}}", { n: key })}
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        style={{ width: `${Math.max(value.length, 3) + 1.5}ch` }}
        className={`mx-1 inline-block rounded-lg px-2 text-center align-baseline ring-2 outline-none transition focus:ring-4 disabled:opacity-60 ${slotStyle}`}
      />
    );
  };
  const typedInPlace = Boolean(inputs || feedback?.correctAnswers);

  const fill = (
    text: string,
    slot: (key: number) => React.ReactNode,
    renderPart: (part: string, key: number) => React.ReactNode = (part) => part,
  ) =>
    text
      .split(BLANK)
      .flatMap((part, index) =>
        index === 0 ? [renderPart(part, index)] : [slot(index), renderPart(part, -index)],
      );

  return (
    <div className="w-full rounded-3xl border-2 border-(--sticker-line,var(--color-card-border)) bg-(--sticker-wash,var(--color-washi-soft)) p-5 text-center sm:p-7">
      <Text variant="eyebrow" className="font-nunito font-black text-(--sticker-ink,var(--color-sumi-soft)) dark:text-(--sticker,var(--color-sumi-soft))">
        {blankCount > 1
          ? t("test_session.fill_in_the_blanks", "Fill in the blanks")
          : t("test_session.fill_in_the_blank", "Fill in the blank")}
      </Text>
      <Text variant="lead" className="mt-3">
        {/* A grammar example's own marks, drawn as on the learn card. */}
        {hasGrammarMarks(translation) ? (
          <GrammarMarked text={translation} highlight={highlight} />
        ) : highlightIndex === -1 ? (
          <HintText text={translation} />
        ) : (
          <>
            <HintText text={translation.slice(0, highlightIndex)} />
            <mark
              className={`rounded-md px-1 font-semibold ${
                path === "grammar" ? "bg-matcha-soft text-matcha-dark" : "bg-ai-soft text-ai-dark"
              }`}
            >
              {highlight}
            </mark>
            <HintText text={translation.slice(highlightIndex + (highlight?.length ?? 0))} />
          </>
        )}
      </Text>
      <Text variant="lead" tone="default" className="mt-2 text-2xl font-semibold leading-relaxed">
        {fill(sentence, (key) => typedInPlace ? inputSlot(key) : (
          <span key={key} className="mx-1 inline-flex gap-1.5 align-baseline">
            {boxes.map((word, index) => (
              <span
                key={index}
                className={`inline-block min-w-[2.5em] rounded-lg px-2 ring-2 transition-colors ${slotStyle}`}
              >
                {word}
              </span>
            ))}
          </span>
        ), (part, key) =>
          hasGrammarMarks(part) ? (
            <GrammarMarked key={`part-${key}`} text={part} highlight={null} />
          ) : (
            <HintText key={`part-${key}`} text={part} />
          ),
        )}
      </Text>
      {romanization && (
        <Text variant="small" className="mt-2">
          {fill(romanization, (key) => (
            <span
              key={key}
              className="mx-0.5 inline-block min-w-[2.5em] border-b-2 border-current align-baseline opacity-70"
            >
              {" "}
            </span>
          ), (part, key) => <Jyutping key={`part-${key}`} text={part} explain={false} />)}
          <ToneHelp />
        </Text>
      )}
    </div>
  );
};

// Enter moves on once a quiz answer has been checked — the learner's hand
// is already on the keyboard from typing it. Ignored while a dialog is
// open (the lesson modal) or when focus is on a control that Enter already
// activates (a button or link), so one press never does two things.
export function useEnterToContinue(active: boolean, onContinue: () => void) {
  const continueEvent = useEffectEvent(onContinue);

  useEffect(() => {
    if (!active) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || event.repeat || event.isComposing) return;
      if (document.querySelector("dialog[open]")) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("button, a, [role='button']")) return;
      event.preventDefault();
      continueEvent();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active]);
}

// Focuses the answer box whenever a new question comes up, so the learner
// can just start typing — on landing, and after each "Next". `autoFocus`
// alone doesn't do it: moving on reuses the same <input> (disabled while
// the feedback showed), so it's never freshly mounted. Returns a callback
// ref for whichever input the current question renders.
// Also focuses an input as it appears, for sessions that animate each
// question's card in (the new input mounts only after the old card has
// animated out).
export function useAnswerFocus(questionKey: number | string, answering: boolean) {
  const input = useRef<HTMLInputElement | null>(null);
  const answeringRef = useRef(answering);

  useEffect(() => {
    answeringRef.current = answering;
    if (answering) input.current?.focus();
  }, [questionKey, answering]);

  return useCallback((element: HTMLInputElement | null) => {
    input.current = element;
    if (element && answeringRef.current) element.focus();
  }, []);
}

// The learn and test cards' transition: each card pops out to the left and
// the next springs in from the right — a quick shrink-and-slide out, then a
// slight overshoot on the way in. Just a fade with reduced motion.
export const sessionCardVariants: Variants = {
  enter: { opacity: 0, x: 96, scale: 0.9, rotate: 1.5 },
  center: {
    opacity: 1,
    x: 0,
    scale: 1,
    rotate: 0,
    transition: { type: "spring", stiffness: 380, damping: 24, mass: 0.8 },
  },
  exit: {
    opacity: 0,
    x: -96,
    scale: 0.9,
    rotate: -1.5,
    transition: { duration: 0.18, ease: [0.4, 0, 1, 1] },
  },
};

export const reducedSessionCardVariants: Variants = {
  enter: { opacity: 0 },
  center: { opacity: 1, transition: { duration: 0.2 } },
  exit: { opacity: 0, transition: { duration: 0.15 } },
};
