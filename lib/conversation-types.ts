import type { WordGloss } from "@/lib/daily-challenge";

// The daily challenge's longer conversation (version 2, on trial alongside
// the original three-attempt challenge): one chat a day with Charles Duck
// around a topic, with a few learnt words to work in whenever they fit.
// Types only, so Client Components can share them; the planning and
// prompts live in lib/conversation.ts.

export const SCORE_KEYS = ["grammar", "naturalness", "relevance", "complexity"] as const;
export type ScoreKey = (typeof SCORE_KEYS)[number];
export type Scores = Record<ScoreKey, number>;

// Why a word was picked for today — shown on its chip, so the learner can
// see the chat is built from their own progress.
export type TargetReason = "flagged" | "due" | "tricky" | "new" | "nearly_mastered" | "practice";

export type ConversationTarget = {
  wordId: string;
  kind: "vocab" | "grammar";
  term: string;
  translation: string;
  romanization: string | null;
  explanation: string | null;
  // Inflected forms — any of them counts as using the word.
  forms: string[];
  // One of the word's example sentences, in the language being learnt, so
  // Charles can use the word the way the course teaches it.
  example: string | null;
  reason: TargetReason;
};

export type ConversationPlan = {
  targetLanguage: string;
  level: "beginner" | "intermediate" | "advanced";
  // A word category the targets share ("Food"), or null for a mixed day.
  topic: string | null;
  // Where the chat leans, from why they're learning (prompt only).
  setting: string | null;
  // Something small that just happened to Charles, to open the chat with
  // (prompt only; see lib/conversation-situations.ts). Missing on chats
  // planned before it was added.
  situation?: string | null;
  // The course level their decks are at ("TOEIC 300"), for pitching.
  pitch: string | null;
  targets: ConversationTarget[];
  // Their weakest score in recent challenges, worked on today.
  focus: ScoreKey | null;
  // What Charles remembers about them from earlier chats.
  facts: string[];
  friends: { name: string; animal: string; pronoun: "he" | "she" }[];
  knownWords: string[];
  // A fixed everyday question to open with if writing one fails.
  fallbackOpener: { text: string; romanization: string | null; translation: string };
};

// Charles's check on one of the learner's messages: a light verdict while
// chatting, with the detail a tap away. The four scores are kept for XP and
// the trend, but never shown mid-chat.
export type TurnCheck = {
  verdict: "great" | "good" | "fix";
  note: string;
  noteJa: string | null;
  // How a native speaker would text it (null when it's already great).
  better: string | null;
  betterRomanization: string | null;
  betterTranslation: string | null;
  // Targets this message used, and whether each was used well.
  uses: { wordId: string; correct: boolean }[];
  respondedToYou: boolean;
  scores: Scores;
};

export type ConversationTurn = {
  role: "ai" | "user";
  text: string;
  at: string;
  // Charles's messages: Jyutping, the learner's-language translation and
  // word-by-word meanings.
  romanization?: string | null;
  translation?: string | null;
  glosses?: WordGloss[] | null;
  // The learner's messages, once Charles has replied.
  check?: TurnCheck | null;
  // How many steps of help they asked for before sending it.
  help?: number;
};

export type TargetStatus = {
  wordId: string;
  used: boolean;
  // Null until used; then whether it was used well (any one good use counts).
  correct: boolean | null;
};

export type ReportCorrection = {
  said: string;
  better: string;
  betterRomanization: string | null;
  betterTranslation: string | null;
  why: string;
  whyJa: string | null;
};

export type ConversationReport = {
  xpEarned: number;
  overall: string;
  overallJa: string | null;
  targets: (TargetStatus & { note: string | null; noteJa: string | null })[];
  corrections: ReportCorrection[];
  focus: { key: ScoreKey | null; text: string; textJa: string | null };
  scores: Scores;
  // Their average from earlier challenges, for "up from …" (null if none).
  previousScores: Scores | null;
  helpUsed: number;
};

export type ConversationView = {
  id: string;
  plan: ConversationPlan;
  turns: ConversationTurn[];
  helpUsed: number;
  status: "active" | "finished";
  report: ConversationReport | null;
};

export type HelpOption = { text: string; romanization: string | null; translation: string };

// One step up the help ladder: a nudge in the learner's own language, then
// the start of a sentence, then a few replies to choose from, then a whole
// example reply.
export type ConversationHelp = {
  step: number;
  kind: "nudge" | "starter" | "choices" | "example";
  text: string | null;
  options: HelpOption[];
};

export type SavedSentenceView = {
  id: string;
  text: string;
  romanization: string | null;
  translation: string | null;
  note: string | null;
};

export type LearnerFactView = { id: string; fact: string };

export const HELP_STEPS = 4;
// Enough messages to call it a conversation before it can be wrapped up.
export const MIN_TURNS_TO_FINISH = 2;
// The chat is meant to be quick: Charles paces today's words across this
// many of the learner's messages, says goodbye in his reply to the last,
// and the report follows straight away.
export const CONVERSATION_LENGTH = 5;

// Which targets have been used so far, from the checks on the learner's
// messages.
export function targetStatuses(plan: ConversationPlan, turns: ConversationTurn[]): TargetStatus[] {
  return plan.targets.map((target) => {
    const uses = turns.flatMap((turn) => turn.check?.uses.filter((use) => use.wordId === target.wordId) ?? []);
    return {
      wordId: target.wordId,
      used: uses.length > 0,
      correct: uses.length === 0 ? null : uses.some((use) => use.correct),
    };
  });
}
