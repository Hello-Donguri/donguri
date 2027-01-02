// Fixed lists of choices shared by the forms and the server — with no
// dependencies, so client components can import them without pulling zod
// (which lib/definitions.ts, re-exporting these, needs for its schemas)
// into every page's JavaScript.

// What a learner can say they speak natively — the two courses' audiences,
// and everyone else. Kept in step with profiles_native_language_check
// (section 48 of supabase/schema.sql).
export const NATIVE_LANGUAGES = ["en", "ja", "other"] as const;
export type NativeLanguage = (typeof NATIVE_LANGUAGES)[number];

// Which spelling of a word a learner sees — the content is written in UK
// spelling, with a US one on the words where it differs (Word.usSpelling).
// Kept in step with profiles_spelling_preference_check (section 65 of
// supabase/schema.sql).
export const SPELLING_PREFERENCES = ["uk", "us"] as const;
export type SpellingPreference = (typeof SPELLING_PREFERENCES)[number];

// Why a learner is learning, picked from a dropdown on sign-up/onboarding
// and changeable on the profile page. Kept in step with
// profiles_learning_reason_check (section 54 of supabase/schema.sql).
export const LEARNING_REASONS = [
  "friends",
  "travel",
  "work",
  "study",
  "living_abroad",
  "culture",
  "family",
  "fun",
  "other",
] as const;
export type LearningReason = (typeof LEARNING_REASONS)[number];

// Where a learner thinks their English is, asked on sign-up/onboarding as a
// TOEIC (Listening & Reading) band with its CEFR level, using ETS's
// published TOEIC-to-CEFR cut scores — or "not sure". Kept in step with
// profiles_toeic_level_check (section 83 of supabase/schema.sql).
export const TOEIC_LEVELS = ["a1", "a2", "b1", "b2", "c1", "not_sure"] as const;
export type ToeicLevel = (typeof TOEIC_LEVELS)[number];

// The deck level (1–9, read as TOEIC 100–900 — see deckLevelLabel) where
// each band starts, so a new learner's first deck matches what they said
// on sign-up (see getDefaultDeck in lib/dal.ts). "Not sure" has none:
// they start on the course's first deck.
export const TOEIC_LEVEL_DECK_LEVEL: Record<Exclude<ToeicLevel, "not_sure">, number> = {
  a1: 1,
  a2: 3,
  b1: 6,
  b2: 8,
  c1: 9,
};

// When a learner would rather study, asked on sign-up/onboarding. Kept in
// step with profiles_study_time_check (section 83 of supabase/schema.sql).
export const STUDY_TIMES = ["morning", "lunchtime", "afternoon", "evening", "late_night", "varies"] as const;
export type StudyTime = (typeof STUDY_TIMES)[number];

// Where in Japan a learner lives — the 47 prefectures in the usual order
// (north to south, by JIS code), outside Japan, or other (rather not say,
// or none fits). Asked on sign-up and
// onboarding, for the prefecture leaderboards. Names in
// lib/prefectures.ts. Kept in step with profiles_prefecture_check
// (section 88 of supabase/schema.sql).
export const PREFECTURES = [
  "hokkaido", "aomori", "iwate", "miyagi", "akita", "yamagata", "fukushima",
  "ibaraki", "tochigi", "gunma", "saitama", "chiba", "tokyo", "kanagawa",
  "niigata", "toyama", "ishikawa", "fukui", "yamanashi", "nagano",
  "gifu", "shizuoka", "aichi", "mie",
  "shiga", "kyoto", "osaka", "hyogo", "nara", "wakayama",
  "tottori", "shimane", "okayama", "hiroshima", "yamaguchi",
  "tokushima", "kagawa", "ehime", "kochi",
  "fukuoka", "saga", "nagasaki", "kumamoto", "oita", "miyazaki", "kagoshima", "okinawa",
  "outside_japan",
  "other",
] as const;
export type Prefecture = (typeof PREFECTURES)[number];

export const WORD_TYPES = [
  "noun",
  "uncountable_noun",
  "proper_noun",
  "verb",
  "irregular_verb",
  "adjective",
  "adverb",
  "pronoun",
  "determiner",
  "preposition",
  "conjunction",
  "interjection",
  "phrase",
  "numeral",
  "particle",
] as const;

export type WordType = (typeof WORD_TYPES)[number];

// A deck's cover image — always an SVG, like a word's picture — is on
// every deck card learners see, so it's kept small: checked on the server
// and, as soon as one's picked, in the browser (see FileField's
// `maxBytes`).
export const MAX_DECK_COVER_BYTES = 70 * 1024;

// Where a deck sits in the deck library's Explore tab (see section 79 of
// supabase/schema.sql): a core deck for its level, or an extra one to
// explore more.
export const DECK_TIERS = ["core", "extra"] as const;
export type DeckTier = (typeof DECK_TIERS)[number];

// A deck's level, 1–9 (null: not sorted into one yet).
export const DECK_LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

// How a level reads: TOEIC 100–900 on English courses, "Level 1–9" on the
// others (TOEIC only measures English).
export function deckLevelLabel(level: number, targetLanguage: string): string {
  return targetLanguage === "en" ? `TOEIC ${level * 100}` : `Level ${level}`;
}
