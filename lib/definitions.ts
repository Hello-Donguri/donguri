import type { LessonQuestion } from "@/lib/lesson-types";
import * as z from "zod";
// Kept in lib/options.ts, which client components import from directly —
// importing anything that isn't a type from here bundles zod into the page.
export * from "@/lib/options";
import type { AccessTier } from "@/lib/access";
import type { Outfit } from "@/lib/levels";
import type { AnswerSpec } from "@/lib/answer-check";
import {
  LEARNING_REASONS,
  NATIVE_LANGUAGES,
  SPELLING_PREFERENCES,
  STUDY_TIMES,
  PREFECTURES,
  TOEIC_LEVELS,
  WORD_TYPES,
  MAX_DECK_COVER_BYTES,
  DECK_TIERS,
  DECK_LEVELS,
  type DeckTier,
  type LearningReason,
  type NativeLanguage,
  type SpellingPreference,
  type StudyTime,
  type Prefecture,
  type ToeicLevel,
  type WordType,
} from "@/lib/options";
import {
  BADGE_METRICS,
  BADGE_TIMESCALES,
  metricAllowsCourse,
  metricAllowsTimescale,
} from "@/lib/badge-metrics";

export const LoginFormSchema = z.object({
  email: z.email({ error: "Please enter a valid email." }).trim(),
  password: z.string().min(1, { error: "Password is required." }).trim(),
});

const FirstNameSchema = z
  .string()
  .trim()
  .min(1, { error: "First name is required." })
  .max(50, { error: "Keep it under 50 characters." });

const LastNameSchema = z
  .string()
  .trim()
  .min(1, { error: "Last name is required." })
  .max(50, { error: "Keep it under 50 characters." });

// Lowercased (and a leading "@" dropped) before checking, matching the
// `profiles_username_format` constraint in supabase/schema.sql — so
// "@Yuki_T" and "yuki_t" are the same handle.
export const UsernameSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/^@/, "").toLowerCase())
  .pipe(
    z
      .string()
      .min(3, { error: "At least 3 characters." })
      .max(20, { error: "At most 20 characters." })
      .regex(/^[a-z0-9_]+$/, {
        error: "Only letters, numbers and underscores.",
      }),
  );

const NativeLanguageSchema = z.enum(NATIVE_LANGUAGES, { error: "Choose your native language." });

const SpellingPreferenceSchema = z.enum(SPELLING_PREFERENCES, { error: "Choose UK or US spelling." });

const LearningReasonSchema = z.enum(LEARNING_REASONS, { error: "Choose your reason for learning." });

// Sign-up and onboarding ask for as many reasons as apply.
const LearningReasonsSchema = z
  .array(LearningReasonSchema)
  .min(1, { error: "Choose at least one reason for learning." })
  .transform((reasons) => [...new Set(reasons)]);

const ToeicLevelSchema = z.enum(TOEIC_LEVELS, { error: "Choose your level, or “Not sure”." });

const StudyTimeSchema = z.enum(STUDY_TIMES, { error: "Choose when you'd like to study." });

const PrefectureSchema = z.enum(PREFECTURES, { error: "Choose where you live." });

// As many times of day as suit them.
const StudyTimesSchema = z
  .array(StudyTimeSchema)
  .min(1, { error: "Choose at least one time to study." })
  .transform((times) => [...new Set(times)]);

const PasswordSchema = z
  .string()
  .min(8, { error: "Be at least 8 characters long." })
  .regex(/[a-zA-Z]/, { error: "Contain at least one letter." })
  .regex(/[0-9]/, { error: "Contain at least one number." })
  .trim();

// Sign-up's first step — the account itself — checked on its own before
// the learner moves on (see checkSignupAccount in lib/actions/auth.ts).
export const SignupAccountSchema = z.object({
  firstName: FirstNameSchema,
  lastName: LastNameSchema,
  email: z.email({ error: "Please enter a valid email." }).trim(),
  username: UsernameSchema,
  password: PasswordSchema,
});

// The rest of sign-up and onboarding: their goals (step 2) and about them
// (step 3).
const AboutYouSchema = z.object({
  learningReasons: LearningReasonsSchema,
  toeicLevel: ToeicLevelSchema,
  nativeLanguage: NativeLanguageSchema,
  studyTimes: StudyTimesSchema,
  prefecture: PrefectureSchema,
  spellingPreference: SpellingPreferenceSchema,
});

export const SignupFormSchema = SignupAccountSchema.extend(AboutYouSchema.shape);

export const ForgotPasswordFormSchema = z.object({
  email: z.email({ error: "Please enter a valid email." }).trim(),
});

export const ResetPasswordFormSchema = z.object({
  password: PasswordSchema,
});

export type LoginFormState =
  | {
      errors?: {
        email?: string[];
        password?: string[];
      };
      message?: string;
      // What they typed, to put back — React resets the form after the
      // action, and retyping an email to fix a password is a chore.
      email?: string;
    }
  | undefined;

export type SignupFormState =
  | {
      errors?: {
        firstName?: string[];
        lastName?: string[];
        username?: string[];
        nativeLanguage?: string[];
        spellingPreference?: string[];
        learningReasons?: string[];
        toeicLevel?: string[];
        studyTimes?: string[];
        prefecture?: string[];
        email?: string[];
        password?: string[];
      };
      message?: string;
      // Account made — `message` says what happens next (confirm the email).
      success?: boolean;
    }
  | undefined;

// The /onboarding step: everything sign-up collects beyond the credentials,
// for users who arrived some other way (OAuth, or before it was asked).
export const OnboardingFormSchema = z
  .object({
    firstName: FirstNameSchema,
    lastName: LastNameSchema,
    username: UsernameSchema,
  })
  .extend(AboutYouSchema.shape);

// Onboarding's first step on its own — names and username.
export const OnboardingAccountSchema = z.object({
  firstName: FirstNameSchema,
  lastName: LastNameSchema,
  username: UsernameSchema,
});

export type OnboardingFormState =
  | {
      errors?: {
        firstName?: string[];
        lastName?: string[];
        username?: string[];
        nativeLanguage?: string[];
        spellingPreference?: string[];
        learningReasons?: string[];
        toeicLevel?: string[];
        studyTimes?: string[];
        prefecture?: string[];
      };
      message?: string;
    }
  | undefined;

// Account settings — the username deliberately isn't here; it's fixed.
export const UpdateNameFormSchema = z.object({
  firstName: FirstNameSchema,
  lastName: LastNameSchema,
});

export type UpdateNameFormState =
  | {
      errors?: { firstName?: string[]; lastName?: string[] };
      message?: string;
      success?: boolean;
    }
  | undefined;

export type ForgotPasswordFormState =
  | {
      errors?: {
        email?: string[];
      };
      message?: string;
      success?: boolean;
    }
  | undefined;

export type ResetPasswordFormState =
  | {
      errors?: {
        password?: string[];
      };
      message?: string;
    }
  | undefined;

export const AdminResetPasswordFormSchema = z.object({
  email: z.email({ error: "Please enter a valid email." }).trim(),
  password: z
    .string()
    .min(8, { error: "Be at least 8 characters long." })
    .regex(/[a-zA-Z]/, { error: "Contain at least one letter." })
    .regex(/[0-9]/, { error: "Contain at least one number." })
    .trim(),
});

export type AdminResetPasswordFormState =
  | {
      errors?: {
        email?: string[];
        password?: string[];
      };
      message?: string;
      success?: boolean;
    }
  | undefined;

// `tester`: full learning access, like a member, without paying — and
// without any of an admin's abilities (every admin check is
// `role === "admin"`). Assigned by an admin from /dashboard/admin/users.
export type UserRole = "admin" | "tester" | "user";

// The roles an admin can give from the users page — never "admin", which
// is only ever set in the SQL editor (see section 1 of supabase/schema.sql).
export const ASSIGNABLE_ROLES = ["user", "tester"] as const;
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

export type Profile = {
  id: string;
  email: string;
  full_name: string | null;
  role: UserRole;
  xp: number;
  donguriConfig: unknown;
  first_name: string | null;
  last_name: string | null;
  username: string | null;
  // Whether their profile page is kept to themselves (see
  // app/user/[username]).
  profile_hidden: boolean;
  native_language: NativeLanguage | null;
  // Null until they've been asked — see SpellingPreferencePrompt.
  spelling_preference: SpellingPreference | null;
  // Every reason they picked, the first one first.
  learning_reasons: LearningReason[];
  // Their English level from sign-up — picks their first deck (see
  // getDefaultDeck in lib/dal.ts). Null until they've been asked.
  toeic_level: ToeicLevel | null;
  // When they'd rather study, from sign-up — as many as apply.
  study_times: StudyTime[];
  // Where in Japan they live, from sign-up. Null until they've been asked.
  prefecture: Prefecture | null;
  // Whether they've finished or dismissed the welcome tour (see
  // components/tour/app-tour.tsx).
  tour_seen: boolean;
  // Whether they get the "regain your crown" email (lib/weekly-crown.ts).
  email_overtaken: boolean;
  // Whether they get the "someone followed you" email (lib/emails/new-follower.ts).
  email_followed: boolean;
  // Synced copy of their Stripe subscription (see lib/billing.ts), null if
  // they've never started Checkout.
  subscription: ProfileSubscription | null;
  // Learning without an account (a Supabase anonymous user) — see
  // lib/access.ts.
  is_guest: boolean;
  // guest / free / member — what they can learn (see lib/access.ts).
  tier: AccessTier;
  // Whether they're a member right now (paid, or an admin) — the daily
  // challenge and unlimited learning. Same as `tier === "member"`.
  hasAccess: boolean;
};

export type ProfileSubscription = {
  status: string | null;
  trialEnd: Date | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  trialUsed: boolean;
};

// The streak numbers stored on the enrollment (see `bumpStreak`) — they
// drive the streak bonus XP. What's *shown* is recalculated from each
// course's activity instead (see `getCourseStreak` in lib/dal.ts), which
// also lapses on its own when a day is missed.
export type CourseStreak = {
  currentStreak: number;
  longestStreak: number;
};

// The "Your progress this week" tiles beside a course's activity chart —
// the same trailing 7 days (today included) the chart always shows.
// `accuracy` is a 0-100 percentage of this week's scheduled-review answers,
// null when nothing was reviewed.
export type WeeklyStats = {
  wordsLearnt: number;
  accuracy: number | null;
  // Account-wide, not just this course — XP is an app-wide stat.
  xpEarned: number;
};

// One course's streak, counted from that course's own activity — see
// `computeStreakFromActiveDays` in lib/srs.ts for how it's derived. XP and
// level are never duplicated here: they're shown straight from
// `Profile.xp` via the same `XpCounter` the header badge uses, so there's
// only one place that number can come from.
export type CourseStreakInfo = {
  currentStreak: number;
  longestStreak: number;
  // Whether today (UTC) already has recorded activity — false means the
  // current streak is riding on its one-day grace period and lapses if
  // nothing is learned before the day rolls over.
  activeToday: boolean;
};

// Which side of a word pair the quiz prompts with: the term is the word in
// the language being learned, the translation is its meaning in the
// learner's base language. Generic across every course/language pair.
export type QuizDirection = "term-to-translation" | "translation-to-term";

// A cross-deck topical tag with its own admin-managed color — see the note
// on the `WordCategory` Prisma model. Distinct from a "category" elsewhere
// in this file/app, which means a deck (`LanguageDeck`).

export type WordCategoryOption = {
  id: string;
  name: string;
  color: string;
};

export type WordFormSummary = {
  id: string;
  labelEn: string;
  labelJa: string;
  value: string;
};

export type WordExampleSummary = {
  id: string;
  formId: string | null;
  en: string;
  ja: string;
  // Pronunciation aid for the `ja`-side sentence (e.g. Jyutping) — see
  // WordExample.romanization.
  romanization: string | null;
  // The admin-marked part of each sentence to highlight — see
  // WordExample.enHighlight.
  enHighlight: string | null;
  jaHighlight: string | null;
  // The sentence's recordings (in the language being learnt), when it has
  // any — null means the browser reads it out instead. Only on the
  // learner's side (see toRevealWord); the admin editor leaves it out.
  audio?: WordAudio | null;
};

// An extra accepted spelling/answer for a word's typed-answer questions —
// see the WordAlternateAnswer prisma model and matchesTypedAnswer in
// lib/actions/vocab.ts.
export type WordAlternateAnswerSummary = {
  id: string;
  value: string;
};

// A word's pronunciation recordings (see Word.audioFemaleKey), as URLs —
// at least one is set. Wherever the word itself is spoken, the learner
// gets a button for each; a word with neither carries null instead, and
// the browser's read-through is used.
export type WordAudio = { female: string | null; male: string | null };

// One thing to record on the admin deck page's recording windows (see
// getDeckRecordingItems and RecordDeckAudio): a word or one of its example
// sentences, the text to say (in the language being learnt), what it means
// (shown smaller, as a prompt), and the recordings it already has.
export type RecordingTarget = "word" | "example";
export type RecordingVoice = "female" | "male";
export type RecordingItem = {
  target: RecordingTarget;
  id: string;
  text: string;
  context: string;
  // An example sentence's place among its word's (0 for the first) — the
  // first two come up sooner when recording (see `ordered` in
  // RecordDeckAudio). Null for the word itself.
  exampleIndex: number | null;
  audio: WordAudio;
  // Who recorded each, where that was noted (see section 86 of
  // supabase/schema.sql).
  recordedBy: { female: string | null; male: string | null };
};

// One of a word's linked words (see WordLink), as debug mode shows it on
// the learn card: already learnt, coming up in this batch, or still to come.
export type LinkedWordStatus = { term: string; status: "learnt" | "this-batch" | "later" };

// An SVG word picture ready to put straight into a page (see
// lib/inline-svg.ts and WordImage): its viewBox, for sizing, and its
// markup, with its ids and styles prefixed so they can't clash with the
// page's or another picture's.
export type InlineSvg = { viewBox: string; markup: string };

export type RevealWord = {
  // Only on the learn queue's words — see LinkedWordStatus.
  linkedWords?: LinkedWordStatus[];
  id: string;
  term: string;
  translation: string;
  romanization: string | null;
  // Part of speech (noun, numeral…) — null for grammar points, or an
  // unrecognised value.
  wordType: WordType | null;
  // A second part of speech, shown beside the first; null when there's none.
  secondaryWordType: WordType | null;
  exampleSentence: string | null;
  explanation: string | null;
  explanationJa: string | null;
  forms: WordFormSummary[];
  examples: WordExampleSummary[];
  image: string;
  // The picture's markup, when it's an SVG that's put straight into the
  // page instead of loaded from `image` (see withInlineSvgs).
  imageSvg?: InlineSvg | null;
  targetLanguage: string;
  // The originating languageDeck's path — Learn now pools vocab and grammar
  // together (see getLearnQueueForCourse in lib/dal.ts), so each word
  // carries its own kind rather than the whole session being one or the
  // other.
  path: "vocab" | "grammar";
  audio: WordAudio | null;
  // The deck it's from, named in the learn card's header.
  deckTitle: string;
};

// A multiple-choice option — text only, never a picture (see toOption in
// buildMultipleChoiceQuestion, lib/dal.ts).
export type QuizOption = {
  text: string;
  romanization: string | null;
  // The option word's recordings, when the options are terms (the
  // language being learned) — null otherwise.
  audio: WordAudio | null;
};

// What a multiple-choice option means — the other side of the word it came
// from (its translation when the options are terms, its term when they're
// translations). Only sent back once the question's answered (see
// submitAnswer in lib/actions/vocab.ts), since the right option's meaning
// is the prompt itself.
export type OptionMeaning = {
  text: string;
  romanization: string | null;
};

export type MultipleChoiceQuestion = {
  kind: "multiple-choice";
  wordId: string;
  // "grammar" when a grammar point has too few example sentences to fill
  // both its quiz questions with fill-in-the-blanks (see
  // buildGrammarQuizQuestions in lib/dal.ts), or none at all (see
  // grammarChoiceFallback). Lets Test, which pools vocab and grammar
  // together, label every question kind uniformly.
  path: "vocab" | "grammar";
  direction: QuizDirection;
  prompt: string;
  // Romanization only applies to the term (the language being learned) —
  // null when the prompt is showing the translation side instead.
  promptRomanization: string | null;
  // Always the language being learned (course.targetLanguage), regardless
  // of which side the prompt/options are currently showing — read-aloud
  // only ever speaks this language, never the learner's base language.
  targetLanguage: string;
  options: QuizOption[];
  // Same convention as RevealWord.image — one picture per word, independent
  // of quiz direction.
  image: string;
  // The picture's markup, when it's an SVG that's put straight into the
  // page instead of loaded from `image` (see withInlineSvgs).
  imageSvg?: InlineSvg | null;
  // The word's recordings, when the prompt is its term — null when the
  // prompt is the translation, or there are none.
  promptAudio: WordAudio | null;
};

// A cloze/fill-in-the-blank exercise built from one of the word's own
// example sentences with the tested form blanked out (e.g. "Yesterday I
// ___ to the shops." for "went") — only generated for a (form, example)
// pair where the form's value actually appears in that example's
// target-language sentence. `clozeSentenceJa` is the same example in the
// learner's own language (Japanese, or English for the Cantonese course —
// the name predates that), shown underneath as context/translation. `formId` is null when the blank is
// the word's own term rather than one of its forms — the fallback for
// words with no forms (e.g. the numbers deck), where the answer is the term
// or any of its alternate answers ("four" or "4").
type FormClozeQuestion = {
  wordId: string;
  formId: string | null;
  clozeSentence: string;
  clozeSentenceJa: string;
  // The part of `clozeSentenceJa` that translates the blank, highlighted
  // there — null when the word's translation doesn't literally appear in
  // it (see findTranslationSpan in lib/cloze.ts).
  clozeHighlightJa: string | null;
  // The target sentence's romanization with the answer blanked too (e.g.
  // "ngo5 ___ uk1 kei2." for Cantonese) — null when there isn't one.
  clozeRomanization: string | null;
  // How many words the blank's answer is ("Does he" is 2), so the card
  // draws a box for each. Always 1 for answers without spaces (Chinese).
  clozeBlankWords: number;
  // Set for a grammar example written with "&&&" blanks (see
  // lib/grammar-marks.ts): the example it's from, which the answer is
  // checked against, and how many separate blanks it has — each typed in
  // its own box, in the sentence. `clozeSentence`/`clozeSentenceJa` keep
  // their "$$" hints, drawn as a dotted underline.
  clozeExampleId?: string;
  clozeInputs?: number;
  targetLanguage: string;
  path: "vocab" | "grammar";
  // The word's picture — shown in the quiz's "Great job!" banner.
  image: string;
  // The picture's markup, when it's an SVG that's put straight into the
  // page instead of loaded from `image` (see withInlineSvgs).
  imageSvg?: InlineSvg | null;
};

// Free-text version: the learner types the missing form.
export type TypeFormQuestion = FormClozeQuestion & { kind: "type-form" };

// Multiple-choice version, for an answer that can't be typed on a Latin
// keyboard (a Cantonese 係): the options are the word's own other forms,
// topped up with other grammar points' forms from the course (see
// buildFormChoiceOptions in lib/dal.ts).
export type FormChoiceQuestion = FormClozeQuestion & {
  kind: "form-choice";
  // `romanization` is each option's pronunciation (e.g. "hai2"), where the
  // examples can supply one — see romanizeFromExamples in lib/cloze.ts.
  options: { text: string; romanization: string | null }[];
};

// A hand-authored question an admin added for this specific word (see
// AdminQuizQuestionSummary/WordQuizQuestionInputSchema below) — mixed into
// the quiz pool alongside the auto-generated question kinds above, never
// replacing them. Presented either way at random, the same split as the
// auto-generated form questions: as multiple choice among the admin's own
// options, or as a free-text typed answer (never both for the same
// occurrence) — `correctAnswer` is deliberately omitted from the type-in
// variant so it isn't sent to the client before it's answered.
type CustomQuestionBase = {
  wordId: string;
  questionId: string;
  prompt: string;
  promptJa: string | null;
  targetLanguage: string;
  path: "vocab" | "grammar";
};

export type CustomChoiceQuestion = CustomQuestionBase & {
  kind: "custom-choice";
  options: string[];
};
export type CustomTypeQuestion = CustomQuestionBase & { kind: "custom-type" };

// The generic typed counterpart to `MultipleChoiceQuestion` — same term/
// translation prompt, but answered by typing instead of picking an option.
// Used as the "typed half" of a freshly-learned word's quiz (see
// `getTestQueue`) and as the fallback review-queue question for words with
// no form/example cloze content to draw on (see `getReviewQueue`).
export type TypeAnswerQuestion = {
  kind: "type-answer";
  wordId: string;
  // "grammar" only for a Latin-script grammar point with no cloze content;
  // a non-Latin one is asked as multiple choice instead (see
  // grammarChoiceFallback in lib/dal.ts). Present for the same uniform
  // labelling reason as MultipleChoiceQuestion.path.
  path: "vocab" | "grammar";
  direction: QuizDirection;
  prompt: string;
  promptRomanization: string | null;
  // True when the term isn't Latin-typeable and the expected typed answer
  // is therefore the term's romanization rather than the term itself (see
  // isLatinTypeable in lib/language.ts) — lets the UI ask for "the
  // romanized word" instead of just "the word".
  answerRomanized: boolean;
  targetLanguage: string;
  image: string;
  // The picture's markup, when it's an SVG that's put straight into the
  // page instead of loaded from `image` (see withInlineSvgs).
  imageSvg?: InlineSvg | null;
  // As MultipleChoiceQuestion.promptAudio.
  promptAudio: WordAudio | null;
};

// A lesson's review card (see LessonReviewCard in lib/lesson-types.ts):
// its question asked as written — picked from `options` (already shuffled)
// or typed — and graded against `card` as the lesson grades it (see
// isRightAnswer). `lesson` is where it came from, to go back to.
export type LessonCardQuestion = {
  kind: "lesson-card";
  wordId: string;
  path: "vocab";
  card: LessonQuestion;
  options: string[];
  lesson: { id: string; title: string; titleSource: string };
};

export type QuizQuestion = (
  | MultipleChoiceQuestion
  | TypeFormQuestion
  | FormChoiceQuestion
  | CustomChoiceQuestion
  | CustomTypeQuestion
  | TypeAnswerQuestion
  | LessonCardQuestion
) & {
  // What the answer is checked against, on the review's questions (see
  // getReviewQueue) — so it's graded in the browser the moment Check is
  // pressed, while the server records it in the background.
  answerSpec?: AnswerSpec;
};

// Deck-page summary of what's due in the scheduled review queue (see the
// STAGES table in lib/srs.ts) — deliberately just a count/next-due hint, not
// the full question set, which `getReviewQueue` builds only when the
// learner actually starts a review session.
export type ReviewQueueSummary = {
  dueCount: number;
  nextDueAt: Date | null;
  // When more words come due over the next day (see upcomingDueTimes in
  // lib/dal.ts), for the course page's live count.
  upcomingDue: Date[];
};

// Admin-only "dev mode" debug view on the deck page — every word in this
// deck's review queue (see getReviewQueueDebug in lib/dal.ts), not just the
// due count, so an admin can see exactly what's queued and when each word
// is due. `lastSeenAt: null` means it hasn't had its post-learn quiz yet,
// so it isn't on the review schedule at all (`nextReviewAt` is also null).
export type ReviewQueueDebugEntry = {
  wordId: string;
  term: string;
  translation: string;
  stage: number;
  stageName: string;
  lastSeenAt: Date | null;
  nextReviewAt: Date | null;
};

export type LanguageDeckWordSummary = {
  id: string;
  term: string;
  translation: string;
  romanization: string | null;
  known: boolean;
  // 'vocab' | 'grammar' — see the note on `Word.path` in
  // prisma/schema.prisma. Per-word now that a deck can mix both.
  path: string;
};

export type LanguageDeckSummary = {
  id: string;
  title: string;
  subheading: string | null;
  description: string | null;
  // Resolved bunny.net URL, or null if no cover has been uploaded — see
  // `deckCoverImagePath` in lib/images.ts.
  coverImage: string | null;
  // Admin-set theme hex colors — pass through `getContrastTextClass` (see
  // lib/utils.ts) rather than assuming light or dark text.
  bgColor: string | null;
  primaryColor: string | null;
  // Short admin-set labels shown as badges on the deck card — e.g.
  // "Beginner", "JLPT N5". Never empty-string entries; may be [].
  tags: string[];
  // Where it sits in the deck library's Explore tab — see DECK_TIERS and
  // DECK_LEVELS in lib/options.ts. `levels` empty: not sorted yet.
  tier: DeckTier;
  levels: number[];
  // A deck's content mix, computed from its words' own `path` (a deck can
  // hold both) — lets learn/test/review pages branch behavior (e.g. an
  // all-cloze quiz for the grammar half) without a second round trip.
  vocabCount: number;
  grammarCount: number;
  position: number;
  totalWords: number;
  // Words with any practice history (revealed or quizzed at least once),
  // regardless of mastery — a superset of knownWords.
  learntWords: number;
  // ISO time the last word was learnt, once every word has been; null while
  // the deck is incomplete (or with no per-user progress, e.g. public pages).
  completedAt: string | null;
  knownWords: number;
  words: LanguageDeckWordSummary[];
};

export type CourseSummary = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  targetLanguage: string;
  sourceLanguage: string;
};

// A course the learner isn't in — `previouslyEnrolled` when they left it,
// so rejoining picks their progress back up.
// A word or grammar point the learner flagged (from a review) to revisit
// its lesson — listed on its own page, newest first.
// `stage`: where it's got to in reviews, 1-8 (see STAGES in lib/srs.ts).
export type FlaggedWord = {
  id: string;
  term: string;
  translation: string;
  romanization: string | null;
  path: string;
  stage: number;
};

// A word or grammar point the learner has learnt, for the "revisit learnt
// words" list — and whether it's flagged.
export type LearntWord = FlaggedWord & {
  flagged: boolean;
};

// The level a learner picks when they enroll in a course — sets how Charles
// Duck talks to them in the daily challenge (see levelProfile in
// lib/daily-challenge.ts).
export const COURSE_LEVELS = ["beginner", "intermediate", "advanced"] as const;
export type CourseLevel = (typeof COURSE_LEVELS)[number];

export function parseCourseLevel(value: unknown): CourseLevel {
  return COURSE_LEVELS.includes(value as CourseLevel) ? (value as CourseLevel) : "beginner";
}

// `previousLevel`: the level they had in a course they've left, so
// re-enrolling starts from it; null if they've never been in it.
export type AvailableCourse = CourseSummary & {
  previouslyEnrolled: boolean;
  previousLevel: CourseLevel | null;
};

export type EnrolledCourseSummary = CourseSummary &
  CourseStreak & {
    totalWords: number;
    knownWords: number;
    totalLanguageDecks: number;
    languageDecksDone: number;
  };

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const IMAGE_FIELD_SCHEMA = z
  .file({ error: "Choose an image." })
  .max(MAX_IMAGE_BYTES, { error: "Image must be under 5MB." })
  .mime(["image/webp", "image/png", "image/jpeg"], {
    error: "Use a WebP, PNG, or JPEG image.",
  })
  .optional();

const DECK_COVER_IMAGE_FIELD_SCHEMA = z
  .file({ error: "Choose an image." })
  .max(MAX_DECK_COVER_BYTES, { error: "Cover images must be 70KB or smaller." })
  .mime(["image/svg+xml"], {
    error: "Cover images must be SVGs.",
  })
  .optional();

// A word's picture is always an SVG — crisp at any size, and small.
// lib/svg.ts turns away any SVG with scripting in it, since they're also
// put straight into learners' pages (see lib/inline-svg.ts).
const WORD_IMAGE_FIELD_SCHEMA = z
  .file({ error: "Choose an image." })
  .max(MAX_IMAGE_BYTES, { error: "Image must be under 5MB." })
  .mime(["image/svg+xml"], {
    error: "Word pictures must be SVGs.",
  })
  .optional();

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

const OPTIONAL_HEX_COLOR_SCHEMA = z
  .string()
  .trim()
  .regex(HEX_COLOR_REGEX, { error: "Use a hex color like #2563eb." })
  .optional();

const TAGS_MAX_COUNT = 6;
const TAG_MAX_LENGTH = 24;

// Submitted as one comma-separated text field (see TagsField), parsed into
// a deduped, trimmed, capped array — same free-text-in/array-out shape as
// the admin word-import textarea, just for a handful of short labels
// instead of rows.
const TAGS_FIELD_SCHEMA = z
  .string()
  .trim()
  .max(300, { error: "Keep the tags under 300 characters total." })
  .transform((value) =>
    Array.from(
      new Set(
        value
          .split(",")
          .map((tag) => tag.trim())
          .filter((tag) => tag.length > 0),
      ),
    ).slice(0, TAGS_MAX_COUNT),
  )
  .refine((tags) => tags.every((tag) => tag.length <= TAG_MAX_LENGTH), {
    error: `Keep each tag under ${TAG_MAX_LENGTH} characters.`,
  });

// Shared by create and edit — only the id fields (which course, which deck)
// differ between the two. `bgColor`/`primaryColor` aren't rendered anywhere
// yet — just admin-editable and stored, for a later UI pass.
const CategoryFieldsSchema = {
  title: z
    .string()
    .trim()
    .min(1, { error: "Title is required." })
    .max(100, { error: "Keep it under 100 characters." }),
  subheading: z
    .string()
    .trim()
    .max(150, { error: "Keep it under 150 characters." })
    .optional(),
  description: z
    .string()
    .trim()
    .max(500, { error: "Keep it under 500 characters." })
    .optional(),
  coverImage: DECK_COVER_IMAGE_FIELD_SCHEMA,
  bgColor: OPTIONAL_HEX_COLOR_SCHEMA,
  primaryColor: OPTIONAL_HEX_COLOR_SCHEMA,
  tags: TAGS_FIELD_SCHEMA,
  tier: z.enum(DECK_TIERS, { error: "Choose core or extra." }),
  // The ticked levels (any number, none: not sorted yet), as strings from
  // the form's checkboxes.
  levels: z.preprocess(
    (value) => (Array.isArray(value) ? value.map(Number) : []),
    z
      .array(
        z
          .number()
          .int()
          .refine((n) => (DECK_LEVELS as readonly number[]).includes(n), { error: "Choose levels from the list." }),
      )
      .transform((levels) => [...new Set(levels)].sort((a, b) => a - b)),
  ),
};

type CategoryFieldErrors = {
  title?: string[];
  subheading?: string[];
  description?: string[];
  coverImage?: string[];
  bgColor?: string[];
  primaryColor?: string[];
  tags?: string[];
  tier?: string[];
  levels?: string[];
};

export const CreateCategoryFormSchema = z.object({
  courseId: z.uuid({ error: "Missing course." }),
  ...CategoryFieldsSchema,
});

export type CreateCategoryFormState =
  | {
      errors?: CategoryFieldErrors & { courseId?: string[] };
      message?: string;
    }
  | undefined;

export const UpdateCategoryFormSchema = z.object({
  languageDeckId: z.uuid({ error: "Missing deck." }),
  ...CategoryFieldsSchema,
});

export type UpdateCategoryFormState =
  | {
      errors?: CategoryFieldErrors & { languageDeckId?: string[] };
      message?: string;
    }
  | undefined;

const WordCategoryFieldsSchema = {
  name: z
    .string()
    .trim()
    .min(1, { error: "Name is required." })
    .max(100, { error: "Keep it under 100 characters." }),
  color: z
    .string()
    .trim()
    .regex(HEX_COLOR_REGEX, { error: "Use a hex color like #2563eb." }),
};

export const CreateWordCategoryFormSchema = z.object(WordCategoryFieldsSchema);

// Badges (see lib/badges.ts). The metric is fixed once a badge exists — it
// decides who was skipped at creation — so only the create form has it,
// and the "give to existing users" choice.
const BadgeFieldsSchema = {
  name: z
    .string()
    .trim()
    .min(1, { error: "Give the badge a name." })
    .max(40, { error: "Keep it under 40 characters." }),
  threshold: z.coerce
    .number({ error: "Enter a number." })
    .int({ error: "Use a whole number." })
    .min(1, { error: "At least 1." })
    .max(1_000_000, { error: "That's too high." }),
  // Extra XP for earning it. Left empty, it's 0.
  xpReward: z.coerce
    .number({ error: "Enter a number." })
    .int({ error: "Use a whole number." })
    .min(0, { error: "Can't be negative." })
    .max(10_000, { error: "That's too high." }),
};

// A badge's picture — an SVG too, since badges are often drawn as vectors
// (checked for scripts on upload, as word images are — see isSafeSvg).
const BADGE_IMAGE_SCHEMA = z
  .file({ error: "Choose an image." })
  .max(MAX_IMAGE_BYTES, { error: "Image must be under 5MB." })
  .mime(["image/webp", "image/png", "image/jpeg", "image/svg+xml"], {
    error: "Use a WebP, PNG, JPEG or SVG image.",
  });

export const CreateBadgeFormSchema = z
  .object({
    ...BadgeFieldsSchema,
    metric: z.enum(BADGE_METRICS, { error: "Pick a milestone." }),
    // Empty means every course / all time.
    courseId: z.union([z.uuid(), z.literal("")]).transform((value) => value || null),
    timescale: z
      .union([z.enum(BADGE_TIMESCALES), z.literal("")])
      .transform((value) => value || null),
    image: BADGE_IMAGE_SCHEMA,
    awardExisting: z.boolean(),
  })
  .superRefine((badge, context) => {
    if (badge.courseId && !metricAllowsCourse(badge.metric)) {
      context.addIssue({
        code: "custom",
        path: ["courseId"],
        message: "XP isn't tracked per course, so XP badges are for all courses.",
      });
    }
    if (badge.timescale && !metricAllowsTimescale(badge.metric)) {
      context.addIssue({
        code: "custom",
        path: ["timescale"],
        message:
          badge.metric === "streak_days"
            ? "A streak is already about days, so it can't have a timescale."
            : badge.metric === "challenge_xp"
              ? "Daily challenge XP is always counted within one day."
              : "When a word was mastered isn't recorded, so this can't have a timescale.",
      });
    }
  });

export const UpdateBadgeFormSchema = z.object({
  badgeId: z.uuid({ error: "Missing badge." }),
  ...BadgeFieldsSchema,
  image: BADGE_IMAGE_SCHEMA.optional(),
});

// The world map's admin forms (lib/actions/world.ts) — countries, their
// slides and items, and the room background.
const REQUIRED_IMAGE_SCHEMA = z
  .file({ error: "Choose an image." })
  .max(MAX_IMAGE_BYTES, { error: "Image must be under 5MB." })
  .mime(["image/webp", "image/png", "image/jpeg"], {
    error: "Use a WebP, PNG, or JPEG image.",
  });

// Items sit on the room's background, so they need a transparent PNG (or
// WebP).
const ITEM_IMAGE_SCHEMA = z
  .file({ error: "Choose an image." })
  .max(MAX_IMAGE_BYTES, { error: "Image must be under 5MB." })
  .mime(["image/png", "image/webp"], { error: "Use a PNG (or WebP) with a transparent background." });

export const CreateWorldCountryFormSchema = z.object({
  mapKey: z.string().trim().min(1, { error: "Pick a country on the map." }),
  name: z.string().trim().min(1, { error: "Give it a name." }).max(80, { error: "Keep it under 80 characters." }),
});

export const UpdateWorldCountryFormSchema = z.object({
  countryId: z.uuid({ error: "Missing country." }),
  name: CreateWorldCountryFormSchema.shape.name,
});

const WorldSlideFieldsSchema = {
  title: z
    .string()
    .trim()
    .max(120, { error: "Keep it under 120 characters." })
    .transform((value) => value || null),
  body: z.string().trim().max(2000, { error: "Keep it under 2,000 characters." }),
  image: IMAGE_FIELD_SCHEMA,
};

export const CreateWorldSlideFormSchema = z.object({
  countryId: z.uuid({ error: "Missing country." }),
  ...WorldSlideFieldsSchema,
});

export const UpdateWorldSlideFormSchema = z.object({
  slideId: z.uuid({ error: "Missing slide." }),
  ...WorldSlideFieldsSchema,
  removeImage: z.boolean(),
});

const WorldItemNameSchema = z
  .string()
  .trim()
  .min(1, { error: "Give it a name." })
  .max(80, { error: "Keep it under 80 characters." });

export const CreateWorldItemFormSchema = z.object({
  countryId: z.uuid({ error: "Missing country." }),
  name: WorldItemNameSchema,
  image: ITEM_IMAGE_SCHEMA,
});

export const UpdateWorldItemFormSchema = z.object({
  itemId: z.uuid({ error: "Missing item." }),
  name: WorldItemNameSchema,
  image: ITEM_IMAGE_SCHEMA.optional(),
});

export const WorldRoomFormSchema = z.object({ image: REQUIRED_IMAGE_SCHEMA });

export type WorldFormState =
  | {
      errors?: Partial<Record<"mapKey" | "name" | "title" | "body" | "image", string[]>>;
      message?: string;
      success?: boolean;
    }
  | undefined;

export type BadgeFormState =
  | {
      errors?: {
        name?: string[];
        threshold?: string[];
        xpReward?: string[];
        metric?: string[];
        courseId?: string[];
        timescale?: string[];
        image?: string[];
      };
      message?: string;
      success?: boolean;
    }
  | undefined;

export type CreateWordCategoryFormState =
  | {
      errors?: { name?: string[]; color?: string[] };
      message?: string;
      success?: boolean;
    }
  | undefined;

export const UpdateWordCategoryFormSchema = z.object({
  categoryId: z.uuid({ error: "Missing category." }),
  ...WordCategoryFieldsSchema,
});

export type UpdateWordCategoryFormState =
  | {
      errors?: { name?: string[]; color?: string[] };
      message?: string;
      success?: boolean;
    }
  | undefined;

// Shared by create and edit — only the id field (which category vs. which
// word) differs between the two.
const WordFieldsSchema = {
  term: z
    .string()
    .trim()
    .min(1, { error: "Term is required." })
    .max(1000, { error: "Keep it under 1000 characters." }),
  translation: z
    .string()
    .trim()
    .min(1, { error: "Translation is required." })
    .max(1000, { error: "Keep it under 1000 characters." }),
  romanization: z
    .string()
    .trim()
    .max(1000, { error: "Keep it under 1000 characters." })
    .optional(),
  usSpelling: z
    .string()
    .trim()
    .max(1000, { error: "Keep it under 1000 characters." })
    .optional(),
  exampleSentence: z
    .string()
    .trim()
    .max(500, { error: "Keep it under 500 characters." })
    .optional(),
  explanation: z
    .string()
    .trim()
    .max(500, { error: "Keep it under 500 characters." })
    .optional(),
  explanationJa: z
    .string()
    .trim()
    .max(500, { error: "Keep it under 500 characters." })
    .optional(),
  categoryId: z.uuid({ error: "Invalid category." }).optional(),
  wordType: z.enum(WORD_TYPES, { error: "Invalid word type." }).optional(),
  secondaryWordType: z.enum(WORD_TYPES, { error: "Invalid word type." }).optional(),
  // Whether this is a vocab word or a grammar point — a deck can hold both,
  // so unlike everything else here this isn't inherited from the deck (see
  // the note on `Word.path` in prisma/schema.prisma).
  path: z.enum(["vocab", "grammar"], { error: "Choose vocabulary or grammar." }),
  image: WORD_IMAGE_FIELD_SCHEMA,
};

type WordFieldErrors = {
  term?: string[];
  translation?: string[];
  romanization?: string[];
  usSpelling?: string[];
  exampleSentence?: string[];
  explanation?: string[];
  explanationJa?: string[];
  categoryId?: string[];
  wordType?: string[];
  secondaryWordType?: string[];
  path?: string[];
  image?: string[];
  audioFemale?: string[];
  audioMale?: string[];
};

// One row of a word's inflected forms, submitted from a repeatable admin-form
// section as indexed fields (`forms[0].labelEn`, `forms[0].value`, ...).
// `clientId` round-trips whichever example rows in the same submission
// reference this form (see `WordExampleInputSchema.formClientId`) — it never
// reaches the database, just correlates the two arrays for one request.
export const WordFormInputSchema = z.object({
  clientId: z.string().min(1),
  labelEn: z.string().trim().min(1, { error: "Label is required." }).max(100),
  labelJa: z
    .string()
    .trim()
    .min(1, { error: "Japanese label is required." })
    .max(100),
  value: z.string().trim().min(1, { error: "Value is required." }).max(1000),
});

export const WordExampleInputSchema = z.object({
  en: z
    .string()
    .trim()
    .min(1, { error: "English sentence is required." })
    .max(500),
  ja: z
    .string()
    .trim()
    .min(1, { error: "Japanese sentence is required." })
    .max(500),
  romanization: z.string().trim().max(500).optional(),
  // Blank means "highlight automatically" — see WordExample.enHighlight.
  enHighlight: z.string().trim().max(1000).optional(),
  jaHighlight: z.string().trim().max(1000).optional(),
  // Empty string means "not tied to a form" — the browser <select> submits
  // "" for its blank option, so this stays a string rather than an optional.
  formClientId: z.string(),
});

export type WordFormInput = z.infer<typeof WordFormInputSchema>;
export type WordExampleInput = z.infer<typeof WordExampleInputSchema>;

// One row of a word's alternate accepted answers, submitted the same
// indexed-field way as forms/examples above (`alternateAnswers.0.value`,
// ...) — see WordAlternateAnswerSummary and matchesTypedAnswer in
// lib/actions/vocab.ts. No clientId: unlike forms, nothing else references
// a specific alternate-answer row.
export const WordAlternateAnswerInputSchema = z.object({
  value: z.string().trim().min(1, { error: "Value is required." }).max(1000),
});

export type WordAlternateAnswerInput = z.infer<typeof WordAlternateAnswerInputSchema>;

// One row of a word's hand-authored quiz questions, submitted the same
// indexed-field way as forms/examples above (`questions.0.prompt`, ...).
// Fixed option0-3 slots (rather than a nested array) so it fits the same
// flat-row parser; only the first two are required, so a 2- or 3-option
// question is fine too.
export const WordQuizQuestionInputSchema = z.object({
  prompt: z.string().trim().min(1, { error: "Prompt is required." }).max(300),
  promptJa: z.string().trim().max(300).optional(),
  option0: z
    .string()
    .trim()
    .min(1, { error: "At least two options are required." })
    .max(150),
  option1: z
    .string()
    .trim()
    .min(1, { error: "At least two options are required." })
    .max(150),
  option2: z.string().trim().max(150).optional(),
  option3: z.string().trim().max(150).optional(),
  correctIndex: z.coerce.number().int().min(0).max(3),
});

export type WordQuizQuestionInput = z.infer<typeof WordQuizQuestionInputSchema>;

export type AdminQuizQuestionSummary = {
  id: string;
  prompt: string;
  promptJa: string | null;
  options: string[];
  correctIndex: number;
};

export type SaveQuizQuestionsFormState =
  | {
      message?: string;
      success?: boolean;
    }
  | undefined;

// One entry of a bulk-imported JSON array (see BulkImportQuizQuestionsForm) —
// a plainer shape than WordQuizQuestionInputSchema above (a real array of
// options rather than 4 named slots) since this is meant to be easy to
// generate outside the app, not tied to the repeatable-row form fields.
export const BulkQuizQuestionSchema = z
  .object({
    prompt: z.string().trim().min(1, { error: "prompt is required" }).max(300),
    promptJa: z.string().trim().max(300).optional(),
    options: z
      .array(z.string().trim().min(1).max(150))
      .min(2, { error: "options needs at least 2 entries" })
      .max(4, { error: "options allows at most 4 entries" }),
    correctIndex: z.number().int().min(0),
  })
  .refine((entry) => entry.correctIndex < entry.options.length, {
    error: "correctIndex is out of range for options",
  });

export const BulkQuizQuestionsSchema = z
  .array(BulkQuizQuestionSchema)
  .min(1, { error: "Paste at least one question." })
  .max(200, { error: "Keep it to 200 questions or fewer per import." });

export type BulkImportQuizQuestionsFormState =
  | {
      message?: string;
      success?: boolean;
    }
  | undefined;

export const CreateWordFormSchema = z.object({
  languageDeckId: z.uuid({ error: "Missing category." }),
  ...WordFieldsSchema,
});

export type CreateWordFormState =
  | {
      errors?: WordFieldErrors & { languageDeckId?: string[] };
      message?: string;
      success?: boolean;
    }
  | undefined;

export const UpdateWordFormSchema = z.object({
  wordId: z.uuid({ error: "Missing word." }),
  ...WordFieldsSchema,
});

export type UpdateWordFormState =
  | {
      errors?: WordFieldErrors & { wordId?: string[]; linkedWords?: string[] };
      message?: string;
    }
  | undefined;

export const ImportWordsFormSchema = z.object({
  targetLanguageDeckId: z.uuid({ error: "Missing destination category." }),
  wordIds: z.array(z.uuid()).min(1, { error: "Select at least one word." }),
});

export type ImportWordsFormState =
  | {
      errors?: { targetLanguageDeckId?: string[]; wordIds?: string[] };
      message?: string;
    }
  | undefined;

const SPREADSHEET_MAX_BYTES = 2 * 1024 * 1024;

const SPREADSHEET_FIELD_SCHEMA = z
  .file({ error: "Choose a spreadsheet file." })
  .max(SPREADSHEET_MAX_BYTES, { error: "Keep the file under 2MB." })
  .mime(["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"], {
    error: "Upload an .xlsx file (Excel, or a Google Sheet downloaded as Excel).",
  });

export const ImportWordsFromSpreadsheetFormSchema = z.object({
  languageDeckId: z.uuid({ error: "Missing category." }),
  file: SPREADSHEET_FIELD_SCHEMA,
});

export type ImportWordsFromSpreadsheetFormState =
  | {
      errors?: { languageDeckId?: string[]; file?: string[] };
      // Blocking — nothing was imported; fix these rows and re-upload.
      rowErrors?: string[];
      // Non-blocking — the import went through, but these rows had a value
      // (category/word type) that couldn't be matched, so that one field was
      // left blank rather than failing the whole row.
      warnings?: string[];
      message?: string;
      success?: boolean;
    }
  | undefined;

// One parsed spreadsheet row, before category-name resolution — that needs
// a DB lookup, so it happens in the import action rather than here. Mirrors
// `WordFieldsSchema` above minus `categoryId`/`image`, which aren't things a
// spreadsheet cell holds directly. `wordNumber` is a plain admin-assigned
// label (not a database id) that the Quiz questions sheet references to say
// which word a row belongs to — see lib/word-import.ts. `forms` is packed
// into a single cell (parsed by `parseFormsCell` in lib/word-import.ts)
// rather than its own sheet, since it's scoped to this word alone — unlike
// quiz questions, nothing else needs to reference a form by number.
// `examplesEn`/`examplesJa` are each a semicolon-separated list, paired up
// by position (parsed by `parseExamplesColumns`) rather than packed
// together into one cell, since an example (unlike a form) has no other
// sub-fields to pack alongside its two sentences. `wordId` — unlike every
// other field here — is a real database id rather than spreadsheet-only
// data: present (filled in by an export) it means "update this word",
// absent it means "create a new one". See the import action for what it
// does with it.
export const WordImportRowSchema = z.object({
  wordNumber: z.string().trim().max(50).optional(),
  term: z.string().trim().min(1, { error: "Term is required." }).max(1000, { error: "Keep it under 1000 characters." }),
  translation: z
    .string()
    .trim()
    .min(1, { error: "Translation is required." })
    .max(1000, { error: "Keep it under 1000 characters." }),
  romanization: z.string().trim().max(1000, { error: "Keep it under 1000 characters." }).optional(),
  usSpelling: z.string().trim().max(1000, { error: "Keep it under 1000 characters." }).optional(),
  exampleSentence: z.string().trim().max(500, { error: "Keep it under 500 characters." }).optional(),
  explanation: z.string().trim().max(500, { error: "Keep it under 500 characters." }).optional(),
  explanationJa: z.string().trim().max(500, { error: "Keep it under 500 characters." }).optional(),
  category: z.string().trim().max(200).optional(),
  wordType: z.string().trim().max(50).optional(),
  secondaryWordType: z.string().trim().max(50).optional(),
  // Semicolon-separated — a single cell rather than its own sheet, since
  // unlike forms/examples/quiz questions an alternate answer has no
  // sub-fields of its own to justify a repeatable row.
  alternateSpellings: z.string().trim().max(500).optional(),
  forms: z.string().trim().max(2000).optional(),
  examplesEn: z.string().trim().max(3000).optional(),
  examplesJa: z.string().trim().max(3000).optional(),
  examplesRomanization: z.string().trim().max(3000).optional(),
  // Terms of other words, semicolon- or pipe-separated (see WordLink).
  linkedWords: z.string().trim().max(1000).optional(),
  wordId: z.string().trim().max(100).optional(),
});

// One row of the Quiz questions sheet — same shape as
// `WordQuizQuestionInputSchema`, with named option columns instead of a
// fixed option0-3 slot naming, and a 1-based `correctOption` (matching how
// the sheet's "Correct option (1-4)" column reads) instead of a 0-based
// index.
export const WordImportQuizRowSchema = z
  .object({
    wordNumber: z.string().trim().min(1, { error: "Word # is required." }).max(50),
    prompt: z.string().trim().min(1, { error: "Prompt is required." }).max(300),
    promptJa: z.string().trim().max(300).optional(),
    option1: z.string().trim().min(1, { error: "At least two options are required." }).max(150),
    option2: z.string().trim().min(1, { error: "At least two options are required." }).max(150),
    option3: z.string().trim().max(150).optional(),
    option4: z.string().trim().max(150).optional(),
    correctOption: z
      .string()
      .trim()
      .min(1, { error: "Correct option (1-4) is required." })
      .refine((value) => ["1", "2", "3", "4"].includes(value), {
        error: "Correct option must be 1, 2, 3, or 4.",
      }),
  })
  .refine(
    (row) => {
      const optionCount = [row.option1, row.option2, row.option3, row.option4].filter(
        (option) => Boolean(option && option.trim() !== ""),
      ).length;
      return Number(row.correctOption) <= optionCount;
    },
    { error: "Correct option (1-4) points past the last filled-in option." },
  );

export type WordImportQuizRow = z.infer<typeof WordImportQuizRowSchema>;

export type AdminCourseOption = {
  id: string;
  slug: string;
  title: string;
  active: boolean;
};

export type AdminCategorySummary = {
  id: string;
  title: string;
  // A deck's content mix — computed from its words' own `path` (see the
  // note on `Word.path` in prisma/schema.prisma) rather than a single
  // deck-level type, since a deck can hold both.
  vocabCount: number;
  grammarCount: number;
  position: number;
  active: boolean;
  tags: string[];
  isTest: boolean;
  // Going live but not finished yet (see section 73 of supabase/schema.sql).
  isUpcoming: boolean;
  // The course's starter deck (see section 66 of supabase/schema.sql).
  isStarter: boolean;
  subheading: string | null;
  coverImage: string | null;
  // How many of the deck's words have each kind of media — what's left to
  // make before the deck can go live. `svgImages` is how many have an SVG picture.
  // `sentences` counts its words' example sentences, and the sentence
  // voices how many of those have each recording.
  media: {
    total: number;
    svgImages: number;
    femaleVoice: number;
    maleVoice: number;
    sentences: number;
    sentenceFemaleVoice: number;
    sentenceMaleVoice: number;
  };
};

// Loaded by the admin deck-edit page to prefill `EditCategoryForm` — the
// raw `coverImageKey`, not a resolved URL, since `WordImage`/`wordImagePath`-
// style components take an already-built src, and the edit form builds that
// itself via `deckCoverImagePath`.
export type AdminCategoryDetail = {
  id: string;
  title: string;
  subheading: string | null;
  description: string | null;
  coverImageKey: string | null;
  bgColor: string | null;
  primaryColor: string | null;
  tags: string[];
  tier: DeckTier;
  levels: number[];
};

export type AdminWordSummary = {
  id: string;
  term: string;
  // See Word.usSpelling.
  usSpelling: string | null;
  translation: string;
  romanization: string | null;
  exampleSentence: string | null;
  explanation: string | null;
  explanationJa: string | null;
  position: number;
  imageKey: string | null;
  // The pronunciation recordings' URLs (see wordAudio in lib/images.ts).
  audio: WordAudio | null;
  // Their bunny.net keys, shown to admins so a file can be found.
  audioKeys: { female: string | null; male: string | null };
  // The same for each example sentence that has a recording.
  exampleAudioKeys: { id: string; en: string; female: string | null; male: string | null }[];
  // How many times learners have listened to the word: each recording,
  // and the browser's read-through (see app/api/listens).
  listens: { female: number; male: number; speech: number };
  active: boolean;
  category: WordCategoryOption | null;
  wordType: WordType | null;
  secondaryWordType: WordType | null;
  path: "vocab" | "grammar";
  forms: WordFormSummary[];
  examples: WordExampleSummary[];
  alternateAnswers: WordAlternateAnswerSummary[];
};

// One entry per day, split by the four things that feed the course-home
// activity chart: vocab words learned, grammar points learned, distinct
// words reviewed (scheduled review queue), and daily challenge attempts
// completed that day.
export type DailyActivityCount = {
  date: string;
  vocab: number;
  grammar: number;
  review: number;
  challenge: number;
  // Hand-built lessons finished (see lib/lessons.ts).
  lesson: number;
};

// Today's daily-challenge attempt count for a course, and the fixed cap —
// see sendDailyChallengeMessage in lib/actions/daily-challenge.ts.
export type DailyChallengeStatus = {
  attemptsToday: number;
  maxAttemptsPerDay: number;
  // True for admins, who have no daily cap (maxAttemptsPerDay is then
  // always one more than they've done).
  unlimited: boolean;
};

// `donguriConfig` is submitted as raw JSON text from a textarea — validated
// here (must parse, or be empty to clear it) and parsed to a JS value by the
// action before writing to the `Json` column.
export const UpdateProfileFormSchema = z.object({
  donguriConfig: z
    .string()
    .trim()
    .max(10000, { error: "Keep it under 10,000 characters." })
    .optional()
    .refine(
      (value) => {
        if (!value) return true;
        try {
          JSON.parse(value);
          return true;
        } catch {
          return false;
        }
      },
      { error: "Must be valid JSON." },
    ),
});

export type UpdateProfileFormState =
  | {
      errors?: { donguriConfig?: string[] };
      message?: string;
      success?: boolean;
    }
  | undefined;

// Another learner's profile page — see getPublicProfile in lib/dal.ts.
export type PublicProfile = {
  id: string;
  username: string;
  xp: number;
  // XP earned in the trailing 7 days, as the leaderboard counts it.
  weeklyXp: number;
  lastActiveAt: Date | null;
  memberSince: Date;
  wordsLearnt: number;
  // Their last 7 days across all courses, and their best current streak —
  // for the profile page's activity chart.
  dailyActivity: DailyActivityCount[];
  currentStreak: number;
  longestStreak: number;
  activeToday: boolean;
  outfit: Outfit;
  // Only ever true when `isSelf` — nobody else can load a hidden profile.
  hidden: boolean;
  isSelf: boolean;
  followers: number;
  following: number;
  recentFollowers?: Outfit[];
  recentFollowing?: Outfit[];
  // The viewer follows them / they follow the viewer — for the Follow /
  // Follow back / Following button.
  viewerFollows: boolean;
  followsViewer: boolean;
};

// Follows are one-way, Instagram-style: following someone needs no
// acceptance (see the Friendship model — `userId` follows `friendId`).
export type FollowCounts = {
  followers: number;
  following: number;
  // The Donguris of the latest few on each side, for the counts' little
  // avatar stacks — absent where only the numbers are needed.
  recentFollowers?: Outfit[];
  recentFollowing?: Outfit[];
};

// One person in a followers / following list.
export type FollowUser = {
  id: string;
  // Their handle; null for the few who never picked one.
  username: string | null;
  outfit: Outfit;
  level: number;
  profileHref: string | null;
  // Whether the viewer follows them — Following, or Follow / Follow back.
  viewerFollows: boolean;
  // Whether they follow the viewer — makes the button "Follow back".
  followsViewer: boolean;
};

export type FollowLists = { followers: FollowUser[]; following: FollowUser[] };

export type LeaderboardEntry = {
  id: string;
  name: string;
  // Total XP, all time.
  xp: number;
  // XP earned in the trailing 7 days — what the leaderboard ranks by.
  weeklyXp: number;
  outfit: Outfit;
  isSelf: boolean;
  // Their profile page, or null when they've hidden it (from everyone but
  // themselves) or never picked a username.
  profileHref: string | null;
};
