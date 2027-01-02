import "server-only";

import { prisma } from "@/lib/prisma";
import { plainTerm } from "@/lib/grammar-marks";
import { situationsFor } from "@/lib/conversation-situations";
import {
  addDays,
  dailyChallengeXp,
  MAX_STAGE,
  nextReviewAtForStage,
  nextStageAfterAnswer,
  startOfUTCDay,
} from "@/lib/srs";
import { parseCourseLevel } from "@/lib/definitions";
import { canSeeTestDecks, isReleasedDeck } from "@/lib/deck-visibility";
import {
  ANIMALS,
  CANTONESE_QUOTE_RULE,
  FRENCH_QUOTE_RULE,
  HE_NAMES,
  JAPANESE_FEEDBACK_RULE,
  SHE_NAMES,
  challengeLanguage,
  fixedOpeners,
  hashSeed,
  levelProfile,
  mulberry32,
  type ChallengeTarget,
} from "@/lib/daily-challenge";
import {
  SCORE_KEYS,
  type ConversationPlan,
  type ConversationTarget,
  type ConversationTurn,
  type ConversationView,
  type ConversationReport,
  type LearnerFactView,
  type SavedSentenceView,
  type ScoreKey,
  type Scores,
  type TargetReason,
  type TargetStatus,
} from "@/lib/conversation-types";

// The daily challenge's longer conversation (version 2, on trial — see the
// version tabs on the daily challenge page). Instead of one target that
// ends the chat the moment it's used, each day's chat is planned around a
// topic with a few learnt words that belong to it, picked from how well the
// learner knows each one; Charles uses a word himself before asking for it,
// remembers small things from earlier chats, and the learner decides when
// to wrap up. Using a word well (or not) feeds back into its review
// schedule.

const MAX_KNOWN_WORDS = 120;
// Whether Charles remembers small things from earlier chats and brings
// them up. Off: every conversation starts fresh. The facts table and the
// "What Charles remembers" card stay in place for if it's turned back on.
export const REMEMBER_FACTS = false;
const MAX_FACTS_IN_PROMPT = 8;
const MAX_FACTS_KEPT = 30;
// How far back a word's review answers count towards "tricky".
const REVIEW_WINDOW_DAYS = 60;

// Where the chat leans for each reason for learning (see LEARNING_REASONS).
const SETTINGS: Record<string, string> = {
  friends: "catching up and making plans with friends",
  travel: "travel — trips they've taken or would like to take",
  work: "their job and working week",
  study: "their studies and classes",
  living_abroad: "everyday life in a new country",
  culture: "films, music, food and culture they enjoy",
  family: "their family and time at home",
};

export const SCORE_FIELD: Record<ScoreKey, string> = {
  grammar: "grammarScore",
  naturalness: "naturalnessScore",
  relevance: "relevanceScore",
  complexity: "complexityScore",
};

type CandidateWord = {
  id: string;
  path: string;
  term: string;
  translation: string;
  romanization: string | null;
  explanation: string | null;
  forms: string[];
  example: string | null;
  categoryId: string | null;
  categoryName: string | null;
  linked: string[];
  weight: number;
  reason: TargetReason;
  stage: number;
  introducedAt: Date;
};

// Weighted pick without replacement — heavier words come up more often,
// but not always, so the same few don't fill every day.
function weightedSample<T extends { weight: number }>(items: T[], count: number, random: () => number): T[] {
  const pool = [...items];
  const picked: T[] = [];
  while (picked.length < count && pool.length > 0) {
    const total = pool.reduce((sum, item) => sum + item.weight, 0);
    let roll = random() * total;
    let index = pool.findIndex((item) => (roll -= item.weight) <= 0);
    if (index < 0) index = pool.length - 1;
    picked.push(pool.splice(index, 1)[0]);
  }
  return picked;
}

function average(values: number[]): number {
  return values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;
}

// The learner's recent challenge scores, averaged — their weakest is
// today's focus, and the whole set is the "before" for the report's trend.
async function recentScores(userId: string, courseId: string): Promise<Scores | null> {
  const attempts = await prisma.dailyChallengeAttempt.findMany({
    where: { userId, courseId, skipped: false, grammarScore: { not: null } },
    orderBy: { createdAt: "desc" },
    take: 10,
    select: { grammarScore: true, naturalnessScore: true, relevanceScore: true, complexityScore: true },
  });
  if (attempts.length === 0) return null;
  return {
    grammar: average(attempts.map((a) => a.grammarScore ?? 0)),
    naturalness: average(attempts.map((a) => a.naturalnessScore ?? 0)),
    relevance: average(attempts.map((a) => a.relevanceScore ?? 0)),
    complexity: average(attempts.map((a) => a.complexityScore ?? 0)),
  };
}

function weakest(scores: Scores | null): ScoreKey | null {
  if (!scores) return null;
  const [key, value] = SCORE_KEYS.map((k) => [k, scores[k]] as const).sort((a, b) => a[1] - b[1])[0];
  return value < 7.5 ? key : null;
}

// Plans the learner's conversation for `challengeDate`: null when they
// haven't learnt anything in this course yet. Seeded per learner, course
// and day, so the preview and the chat agree.
export async function planConversation(
  userId: string,
  courseId: string,
  challengeDate: Date,
  // Admins can have more than one conversation a day: each later one is
  // planned afresh.
  round = 0,
): Promise<ConversationPlan | null> {
  const since = addDays(new Date(), -REVIEW_WINDOW_DAYS);
  const [learnt, profile, course, enrollment, reviews, scores, facts] = await Promise.all([
    prisma.word.findMany({
      where: {
        active: true,
        languageDeck: { courseId, active: true },
        // Learnt: answered at least once (its post-learn test, or a
        // review), not just seen in learn.
        progress: { some: { userId, skipped: false, lastSeenAt: { not: null } } },
      },
      select: {
        id: true,
        path: true,
        term: true,
        translation: true,
        romanization: true,
        explanation: true,
        categoryId: true,
        category: { select: { name: true } },
        forms: { select: { value: true }, orderBy: { position: "asc" } },
        examples: { select: { en: true, ja: true }, orderBy: { position: "asc" }, take: 1 },
        links: { select: { linkedWordId: true } },
        linkedFrom: { select: { wordId: true } },
        progress: {
          where: { userId },
          select: {
            introducedAt: true,
            stage: true,
            correctCount: true,
            incorrectCount: true,
            nextReviewAt: true,
            flaggedAt: true,
          },
        },
        languageDeck: { select: { isTest: true, isUpcoming: true, levels: true } },
      },
      orderBy: { id: "asc" },
    }),
    prisma.profile.findUnique({ where: { id: userId }, select: { role: true, learningReason: true } }),
    prisma.course.findUniqueOrThrow({ where: { id: courseId }, select: { targetLanguage: true } }),
    prisma.courseEnrollment.findUnique({
      where: { userId_courseId: { userId, courseId } },
      select: { level: true },
    }),
    prisma.reviewEvent.groupBy({
      by: ["wordId", "correct"],
      where: { userId, createdAt: { gte: since }, word: { languageDeck: { courseId } } },
      _count: { _all: true },
    }),
    recentScores(userId, courseId),
    REMEMBER_FACTS
      ? prisma.learnerFact.findMany({
          where: { userId, courseId },
          orderBy: { createdAt: "desc" },
          take: MAX_FACTS_IN_PROMPT,
          select: { fact: true },
        })
      : [],
  ]);

  const showTestDecks = canSeeTestDecks(profile);
  const words = learnt.filter((word) => showTestDecks || isReleasedDeck(word.languageDeck));
  if (words.length === 0) return null;

  const wrong = new Map<string, number>();
  const answered = new Map<string, number>();
  for (const row of reviews) {
    answered.set(row.wordId, (answered.get(row.wordId) ?? 0) + row._count._all);
    if (!row.correct) wrong.set(row.wordId, (wrong.get(row.wordId) ?? 0) + row._count._all);
  }

  const now = Date.now();
  const freshSince = addDays(startOfUTCDay(challengeDate), -1);
  const englishIsTarget = course.targetLanguage === "en";
  const learntIds = new Set(words.map((word) => word.id));

  // How much each word needs practice today, and the main reason why.
  const candidates: CandidateWord[] = words.map((word) => {
    const progress = word.progress[0];
    const due = progress.nextReviewAt !== null && progress.nextReviewAt.getTime() <= now;
    const reviewAnswers = answered.get(word.id) ?? 0;
    const answers = progress.correctCount + progress.incorrectCount + reviewAnswers;
    const misses = progress.incorrectCount + (wrong.get(word.id) ?? 0);
    const wrongRate = answers >= 3 ? misses / answers : 0;
    const fresh = progress.introducedAt >= freshSince;
    const nearlyMastered = progress.stage >= 6 && progress.stage < MAX_STAGE;

    let weight = 1;
    if (progress.flaggedAt) weight += 3;
    if (due) weight += 3;
    weight += wrongRate * 6;
    if (fresh) weight += 2;
    if (nearlyMastered) weight += 1;

    const reason: TargetReason = progress.flaggedAt
      ? "flagged"
      : due
        ? "due"
        : wrongRate >= 0.34
          ? "tricky"
          : fresh
            ? "new"
            : nearlyMastered
              ? "nearly_mastered"
              : "practice";

    const example = word.examples[0];
    return {
      id: word.id,
      path: word.path,
      term: plainTerm(word.term),
      translation: word.translation,
      romanization: word.romanization,
      explanation: word.explanation,
      forms: word.forms.map((form) => form.value),
      example: example ? (englishIsTarget ? example.en : example.ja) : null,
      categoryId: word.categoryId,
      categoryName: word.category?.name ?? null,
      linked: [...word.links.map((link) => link.linkedWordId), ...word.linkedFrom.map((link) => link.wordId)].filter(
        (id) => learntIds.has(id),
      ),
      weight,
      reason,
      stage: progress.stage,
      introducedAt: progress.introducedAt,
    };
  });

  const vocab = candidates.filter((word) => word.path !== "grammar");
  const grammar = candidates.filter((word) => word.path === "grammar");
  const level = parseCourseLevel(enrollment?.level);
  const mastered = candidates.filter((word) => word.stage >= 7).length;

  // How much to ask for, from what they know rather than total XP: more
  // words for higher levels and bigger vocabularies, and grammar once
  // they're past the start.
  let count = level === "advanced" ? 4 : level === "intermediate" ? 3 : 2;
  if (vocab.length >= 40 || mastered >= 15) count += 1;
  count = Math.min(count, 4, candidates.length);
  const withGrammar =
    grammar.length > 0 && count >= 2 && (level !== "beginner" || vocab.length >= 30 || mastered >= 10 || vocab.length === 0);
  const vocabCount = Math.min(withGrammar ? count - 1 : count, vocab.length);

  const seed = `${userId}:${courseId}:${challengeDate.toISOString().slice(0, 10)}:conversation${round > 0 ? `:${round}` : ""}`;
  const random = mulberry32(hashSeed(seed));

  // A topic first: the word category whose learnt words most need
  // practice, with at least two of them, so the words share a subject.
  const byCategory = new Map<string, CandidateWord[]>();
  for (const word of vocab) {
    if (!word.categoryId) continue;
    byCategory.set(word.categoryId, [...(byCategory.get(word.categoryId) ?? []), word]);
  }
  const topics = [...byCategory.values()]
    .filter((group) => group.length >= 2)
    .map((group) => ({
      group,
      weight: group
        .map((word) => word.weight)
        .sort((a, b) => b - a)
        .slice(0, 4)
        .reduce((sum, weight) => sum + weight, 0),
    }));
  const topic = vocabCount >= 2 ? weightedSample(topics, 1, random)[0] : undefined;

  let chosen: CandidateWord[] = topic ? weightedSample(topic.group, vocabCount, random) : [];
  // Not enough on the topic: a word's linked partner ("a"/"an") next, then
  // whatever needs practice most.
  for (const word of [...chosen]) {
    if (chosen.length >= vocabCount) break;
    const partner = vocab.find((other) => word.linked.includes(other.id) && !chosen.includes(other));
    if (partner) chosen.push(partner);
  }
  if (chosen.length < vocabCount) {
    const rest = vocab.filter((word) => !chosen.includes(word));
    const first = weightedSample(rest, 1, random);
    chosen.push(...first);
    for (const word of first) {
      const partner = rest.find((other) => word.linked.includes(other.id) && !chosen.includes(other));
      if (partner && chosen.length < vocabCount) chosen.push(partner);
    }
    chosen.push(...weightedSample(rest.filter((word) => !chosen.includes(word)), vocabCount - chosen.length, random));
  }
  chosen = chosen.slice(0, vocabCount);
  if (withGrammar) chosen.push(...weightedSample(grammar, 1, random));

  const targets: ConversationTarget[] = chosen.map((word) => ({
    wordId: word.id,
    kind: word.path === "grammar" ? "grammar" : "vocab",
    term: plainTerm(word.term),
    translation: word.translation,
    romanization: word.romanization,
    explanation: word.explanation,
    forms: word.forms,
    example: word.example,
    reason: word.reason,
  }));

  // The highest level among the decks they've learnt from, to pitch at.
  const topLevel = Math.max(0, ...words.flatMap((word) => word.languageDeck.levels));
  const pitch = topLevel === 0 ? null : englishIsTarget ? `TOEIC ${topLevel * 100}` : `level ${topLevel} of 9`;

  const knownWords = [...candidates]
    .sort((a, b) => b.introducedAt.getTime() - a.introducedAt.getTime())
    .slice(0, MAX_KNOWN_WORDS)
    .map((word) => {
      const reading = word.romanization ? ` (${word.romanization})` : "";
      return word.path === "grammar"
        ? `pattern ${plainTerm(word.term)}${reading} — ${word.translation}`
        : `${plainTerm(word.term)}${reading} — "${word.translation}"`;
    });

  const pickFrom = <T,>(items: readonly T[]): T => items[Math.floor(random() * items.length)];
  const heAnimal = pickFrom(ANIMALS);
  const openers = fixedOpeners(course.targetLanguage);
  const opener = pickFrom(openers);
  const topicName = topic?.group[0].categoryName ?? null;

  return {
    targetLanguage: course.targetLanguage,
    level,
    topic: topicName,
    situation: pickFrom(situationsFor(topicName)),
    setting: profile?.learningReason ? (SETTINGS[profile.learningReason] ?? null) : null,
    pitch,
    targets,
    focus: weakest(scores),
    facts: facts.map((row) => row.fact),
    friends: [
      { name: pickFrom(HE_NAMES), animal: heAnimal, pronoun: "he" },
      { name: pickFrom(SHE_NAMES), animal: pickFrom(ANIMALS.filter((animal) => animal !== heAnimal)), pronoun: "she" },
    ],
    knownWords,
    fallbackOpener: { text: opener.text, romanization: opener.romanization, translation: opener.translation },
  };
}

// The plan in the shape the original challenge's shared prompt rules take
// (friendsPromptRule, knownWordsPromptRule).
export function asChallengeTarget(plan: ConversationPlan): ChallengeTarget {
  return {
    targetLanguage: plan.targetLanguage,
    level: plan.level,
    vocab: null,
    grammar: null,
    fallbackOpener: { ...plan.fallbackOpener, glosses: null },
    friends: plan.friends,
    knownWords: plan.knownWords,
  };
}

// How Charles writes and how his notes are written, per course language.
export function conversationLanguage(plan: ConversationPlan) {
  const level = levelProfile(plan.level);
  const base = challengeLanguage(plan.targetLanguage);
  if (plan.targetLanguage === "fr") {
    return {
      ...base,
      intro: `You are Charles Duck, the user's kind French-speaking friend. The user is an English speaker learning French — ${level.learner}.`,
      writing: `- Write natural, everyday French as friends really text it, using "tu", with correct accents.
- If the user writes in English, gently keep chatting in French.`,
      replyFields: `	"text": "Your casual chat reply, in French",
	"translation": "A natural English translation of your reply",`,
      notes: `Write every note in ENGLISH (the user is an English speaker), in ${level.feedbackStyle}. ${FRENCH_QUOTE_RULE}`,
      hasJa: false,
      texting: "Ignore capital letters and punctuation. A missing accent is a small mistake.",
      reading: "",
    };
  }
  if (plan.targetLanguage === "yue") {
    return {
      ...base,
      intro: `You are Charles Duck, the user's kind Cantonese-speaking friend. The user is an English speaker learning Cantonese — ${level.learner}.`,
      writing: `- Write natural, colloquial Hong Kong Cantonese as people text it, in traditional characters (係, 唔, 嘅, 咗, 喺, 佢, 乜嘢 — never Mandarin forms like 是, 不, 的, 了, 在, 他, 什麼).
- In Jyutping, use everyday Hong Kong spoken readings (生日 is saang1 jat6).
- The user may write in characters, in Jyutping (with or without tone numbers) or a mix — all equally fine. Read their Jyutping as the Cantonese it spells. A WRONG tone number is a small mistake worth a note.
- If the user writes in English, gently keep chatting in Cantonese.`,
      replyFields: `	"text": "Your casual chat reply, in Cantonese characters",
	"romanization": "Your reply in Jyutping with tone numbers, one syllable per character, keeping the punctuation",
	"translation": "A natural English translation of your reply",`,
      notes: `Write every note in ENGLISH, never Cantonese (the user can't read Cantonese explanations yet), in ${level.feedbackStyle}. ${CANTONESE_QUOTE_RULE}`,
      hasJa: false,
      texting: "Ignore punctuation, and never count writing Jyutping instead of characters, or leaving out tone numbers, as a mistake.",
      reading: " They may have written in Jyutping: read it syllable by syllable as the Cantonese it spells.",
    };
  }
  return {
    ...base,
    intro: `You are Charles Duck, the user's kind English-speaking friend. The user is a Japanese speaker learning English — ${level.learner}.`,
    writing: "",
    replyFields: `	"text": "Your casual chat reply in English",
	"translation": "A natural Japanese translation of your reply",`,
    notes: `Write every note in ${level.feedbackStyle}, and give each one a Japanese twin in its "...Ja" field. ${JAPANESE_FEEDBACK_RULE}`,
    hasJa: true,
    texting: "Ignore capital letters and missing end punctuation.",
    reading: "",
  };
}

const FOCUS_PROMPT: Record<ScoreKey, string> = {
  grammar: "getting the grammar right — when they slip, your recast matters most",
  naturalness: "sounding natural — notes should show how a native speaker would say it",
  relevance: "answering what was actually asked",
  complexity: "saying a bit more — a reason, a detail, linking ideas with because, but or so",
};

export function focusPromptLine(plan: ConversationPlan): string {
  return plan.focus ? `- In their recent chats their weakest area has been ${FOCUS_PROMPT[plan.focus]}. Lean your notes towards it.\n` : "";
}

export function factsPromptLine(plan: ConversationPlan): string {
  if (!REMEMBER_FACTS || plan.facts.length === 0) return "";
  return `Things you know about the user from earlier chats (newest first). Follow up on one when it fits naturally ("How was …?"), but never list them and never say you remember or were told:
${plan.facts.map((fact) => `  - ${fact}`).join("\n")}
`;
}

export function describeTarget(target: ConversationTarget): string {
  const reading = target.romanization ? ` [Jyutping: ${target.romanization}]` : "";
  const explanation = target.explanation ? `; ${target.explanation}` : "";
  const forms = target.forms.length > 0 ? ` — any form counts: ${target.forms.join(", ")}` : "";
  const example = target.example ? ` — e.g. "${target.example}"` : "";
  return `${target.kind === "grammar" ? "grammar pattern" : "word"} "${target.term}"${reading} (${target.translation}${explanation})${forms}${example}`;
}

// XP for a finished conversation: how well it went overall (the original
// challenge's bands, doubled, as this is the whole day's chat), plus the
// words worked in, less a little for help. Never below 1.
export function conversationXp({
  scores,
  statuses,
  helpUsed,
}: {
  scores: Scores;
  statuses: TargetStatus[];
  helpUsed: number;
}): number {
  const base =
    dailyChallengeXp({
      grammarScore: Math.round(scores.grammar),
      naturalnessScore: Math.round(scores.naturalness),
      relevanceScore: Math.round(scores.relevance),
      complexityScore: Math.round(scores.complexity),
    }) * 2;
  // 2 XP for each of today's words used correctly, and 1 more for using
  // every one of them well.
  const usedWell = statuses.filter((status) => status.correct === true).length;
  const words = usedWell * 2 + (statuses.length > 0 && usedWell === statuses.length ? 1 : 0);
  return Math.max(1, base + words - Math.floor(helpUsed / 2));
}

export function averageScores(turns: ConversationTurn[]): Scores {
  const checks = turns.flatMap((turn) => (turn.check ? [turn.check.scores] : []));
  return {
    grammar: average(checks.map((s) => s.grammar)),
    naturalness: average(checks.map((s) => s.naturalness)),
    relevance: average(checks.map((s) => s.relevance)),
    complexity: average(checks.map((s) => s.complexity)),
  };
}

export { recentScores };

// Using a target in conversation counts towards its reviews: used well
// while it's due, it moves up a stage like a correct review; used well
// otherwise, it just counts as a correct answer; used wrongly, it comes
// back for review straight away (without dropping a stage — a chat is
// harder than a quiz).
export async function applyConversationToReviews(userId: string, statuses: TargetStatus[]) {
  const now = new Date();
  await Promise.all(
    statuses
      .filter((status) => status.used)
      .map(async (status) => {
        const progress = await prisma.userWordProgress.findUnique({
          where: { userId_wordId: { userId, wordId: status.wordId } },
          select: { stage: true, nextReviewAt: true, correctCount: true, incorrectCount: true },
        });
        if (!progress) return;
        if (status.correct) {
          const due = progress.nextReviewAt !== null && progress.nextReviewAt <= now;
          const stage = due ? nextStageAfterAnswer(progress.stage, true) : progress.stage;
          const mastered = due && stage >= MAX_STAGE;
          await prisma.userWordProgress.update({
            where: { userId_wordId: { userId, wordId: status.wordId } },
            data: {
              correctCount: progress.correctCount + 1,
              lastSeenAt: now,
              ...(due ? { stage, nextReviewAt: mastered ? null : nextReviewAtForStage(stage), ...(mastered ? { status: "known" } : {}) } : {}),
            },
          });
        } else {
          await prisma.userWordProgress.update({
            where: { userId_wordId: { userId, wordId: status.wordId } },
            data: {
              incorrectCount: progress.incorrectCount + 1,
              lastSeenAt: now,
              ...(progress.nextReviewAt !== null ? { nextReviewAt: now } : {}),
            },
          });
        }
      }),
  );
}

// New facts from a finished chat, without repeats, keeping only the latest
// MAX_FACTS_KEPT.
export async function rememberFacts(userId: string, courseId: string, facts: string[]) {
  const existing = await prisma.learnerFact.findMany({ where: { userId, courseId }, select: { fact: true } });
  const known = new Set(existing.map((row) => row.fact.toLowerCase()));
  const fresh = [...new Set(facts.map((fact) => fact.trim()).filter((fact) => fact && fact.length <= 200))].filter(
    (fact) => !known.has(fact.toLowerCase()),
  );
  if (fresh.length > 0) {
    await prisma.learnerFact.createMany({ data: fresh.map((fact) => ({ userId, courseId, fact })) });
  }
  const stale = await prisma.learnerFact.findMany({
    where: { userId, courseId },
    orderBy: { createdAt: "desc" },
    skip: MAX_FACTS_KEPT,
    select: { id: true },
  });
  if (stale.length > 0) await prisma.learnerFact.deleteMany({ where: { id: { in: stale.map((row) => row.id) } } });
}

export function toConversationView(row: {
  id: string;
  plan: unknown;
  turns: unknown;
  helpUsed: number;
  status: string;
  report: unknown;
}): ConversationView {
  return {
    id: row.id,
    plan: row.plan as ConversationPlan,
    turns: (Array.isArray(row.turns) ? row.turns : []) as ConversationTurn[],
    helpUsed: row.helpUsed,
    status: row.status === "finished" ? "finished" : "active",
    report: (row.report ?? null) as ConversationReport | null,
  };
}

// Everything the conversation page needs: today's chat if it's started
// (or finished), otherwise a preview of today's plan; plus what Charles
// remembers and the sentences they've saved.
export async function getConversationPage(userId: string, courseId: string): Promise<{
  conversation: ConversationView | null;
  preview: ConversationPlan | null;
  facts: LearnerFactView[];
  saved: SavedSentenceView[];
}> {
  const today = startOfUTCDay(new Date());
  const [row, facts, saved] = await Promise.all([
    prisma.challengeConversation.findUnique({
      where: { userId_courseId_challengeDate: { userId, courseId, challengeDate: today } },
    }),
    REMEMBER_FACTS
      ? prisma.learnerFact.findMany({
          where: { userId, courseId },
          orderBy: { createdAt: "desc" },
          select: { id: true, fact: true },
        })
      : [],
    prisma.savedSentence.findMany({
      where: { userId, courseId },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, text: true, romanization: true, translation: true, note: true },
    }),
  ]);
  const conversation = row ? toConversationView(row) : null;
  const preview = conversation ? null : await planConversation(userId, courseId, today);
  return { conversation, preview, facts, saved };
}
