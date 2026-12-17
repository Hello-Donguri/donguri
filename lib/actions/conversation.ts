"use server";

import OpenAI from "openai";
import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { bumpStreak, hasDailyChallengeCap, requireMember } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { startOfUTCDay } from "@/lib/srs";
import { scheduleWeeklyCrownCheck } from "@/lib/weekly-crown";
import {
  jyutpingDictionary,
  standardiseGlosses,
  standardiseJyutping,
} from "@/lib/jyutping-standard";
import { firstNameOf } from "@/lib/daily-challenge-opener";
import {
  containsVocab,
  friendsPromptRule,
  glossesPromptField,
  glossesPromptRule,
  knownWordsPromptRule,
  levelProfile,
  NATURAL_CHAT_RULE,
  parseGlosses,
  type WordGloss,
} from "@/lib/daily-challenge";
import {
  applyConversationToReviews,
  asChallengeTarget,
  averageScores,
  conversationLanguage,
  conversationXp,
  describeTarget,
  factsPromptLine,
  focusPromptLine,
  planConversation,
  recentScores,
  rememberFacts,
  REMEMBER_FACTS,
  toConversationView,
} from "@/lib/conversation";
import {
  HELP_STEPS,
  CONVERSATION_LENGTH,
  MIN_TURNS_TO_FINISH,
  SCORE_KEYS,
  targetStatuses,
  type ConversationHelp,
  type ConversationPlan,
  type ConversationReport,
  type ConversationTarget,
  type ConversationTurn,
  type ConversationView,
  type HelpOption,
  type ReportCorrection,
  type ScoreKey,
  type TurnCheck,
} from "@/lib/conversation-types";

// Server actions for the daily challenge's conversation (version 2, on
// trial — see lib/conversation.ts). The server holds the whole chat, so
// the client only ever sends the learner's new message: the plan, the
// history and every score stay out of its hands.

const MAX_MESSAGE_LENGTH = 500;
const REASONING_EFFORT = (process.env.OPENAI_CHAT_REASONING_EFFORT ?? "low") as
  | "minimal"
  | "low"
  | "medium"
  | "high";

type Failure = {
  ok: false;
  reason:
    | "not_enrolled"
    | "nothing_learnt"
    | "finished"
    | "too_short"
    | "too_long"
    | "error";
  error?: string;
};

function model() {
  return process.env.OPENAI_MODEL ?? "gpt-6.1-terra";
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function score(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(10, Math.max(0, Math.round(value)))
    : 5;
}

async function askJson(
  messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[],
  timeoutMs = 45_000,
) {
  const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const response = await openai.chat.completions.create(
    {
      model: model(),
      response_format: { type: "json_object" },
      reasoning_effort: REASONING_EFFORT,
      messages,
    },
    { signal: AbortSignal.timeout(timeoutMs), maxRetries: 1 },
  );
  const content = response.choices[0]?.message.content;
  return content ? (JSON.parse(content) as Record<string, unknown>) : null;
}

async function enrolment(courseSlug: string) {
  const user = await requireMember();
  const enrollment = await prisma.courseEnrollment.findFirst({
    where: {
      userId: user.id,
      unenrolledAt: null,
      course: { slug: courseSlug, active: true },
    },
    select: { courseId: true },
  });
  return enrollment ? { user, courseId: enrollment.courseId } : null;
}

async function todaysConversation(userId: string, courseId: string) {
  return prisma.challengeConversation.findUnique({
    where: {
      userId_courseId_challengeDate: {
        userId,
        courseId,
        challengeDate: startOfUTCDay(new Date()),
      },
    },
  });
}

function revalidate(courseSlug: string, layout = false) {
  revalidatePath(`/dashboard/courses/${courseSlug}/daily-challenge`);
  if (layout) {
    revalidatePath(`/dashboard/courses/${courseSlug}`);
    revalidatePath("/dashboard", "layout");
  }
}

// Course words back to the readings the course teaches (Cantonese only).
async function standardise<
  T extends {
    text: string;
    romanization: string | null;
    glosses?: WordGloss[] | null;
  },
>(plan: ConversationPlan, message: T): Promise<T> {
  if (plan.targetLanguage !== "yue" || !message.romanization) return message;
  const dictionary = await jyutpingDictionary();
  return {
    ...message,
    romanization: standardiseJyutping(
      message.text,
      message.romanization,
      dictionary,
    ),
    glosses:
      message.glosses === undefined
        ? undefined
        : standardiseGlosses(message.glosses ?? null, dictionary),
  };
}

// ---------------------------------------------------------------------------
// Starting: plan today's chat and write Charles's opener.

// The opener deliberately knows nothing of today's words: given the list,
// the model crams them into one odd question ("Is your mum's English
// easy?"). It opens the day's topic like a friend would — a small thing
// that just happened to Charles, then an easy question about the learner's
// own life — and his later replies steer towards the words from the thread.
function openerPrompt(
  plan: ConversationPlan,
  firstName: string | null,
): string {
  const language = conversationLanguage(plan);
  const level = levelProfile(plan.level);
  const situation = plan.situation ?? null;
  const known =
    plan.level === "beginner" && plan.knownWords.length > 0
      ? `- The user is a beginner. Keep the message (and an answer to it) within very basic words plus these ones they've learnt recently: ${plan.knownWords.slice(0, 60).join("; ")}. Never mention or quiz them on this list.\n`
      : "";
  return `You write the very first text message that Charles Duck, a friendly ${language.target}-speaking duck, sends to a friend — ${language.learner} who is ${level.learner} learning ${language.target} — to start a casual chat.

${factsPromptLine(plan)}${REMEMBER_FACTS && plan.facts.length > 0 ? "If one of the things you know about them fits, you may follow up on it instead of sharing news.\n" : "This is a brand-new conversation, as if you haven't chatted before today.\n"}Today's chat is about ${plan.topic ? `"${plan.topic}"` : "everyday life"}${plan.setting ? `, leaning towards ${plan.setting} when it fits` : ""}.
${situation ? `Something that just happened to you, to open with: ${situation}.` : "Open with a small, everyday thing that just happened to you that fits the topic."}

How a friend opens a chat:
- ${firstName ? `A casual greeting with their first name, "${firstName}", once (keep it exactly as written in the translation too). ` : "A casual greeting. "}Then share that small thing in one short sentence, in your own words — a little feeling or detail makes it real. Then ask ONE easy question about the user's own life that follows on from it.
- At most 3 short sentences in all${plan.level === "beginner" ? ", about 20 words" : ""}.
- The question must be one a real friend would text, and easy to answer from their own life: what they did, eat, like, have, or plan ("What did you have for lunch?", "Do you cook much?", "Any plans this weekend?").
- Never ask a yes/no question about how something is in the abstract ("Is your English easy?", "Is your house big?", "Is food good?"), never ask about a language or about learning, and never ask two questions.
- It must make sense on its own and connect: the question follows from what you shared.
- ${level.openerStyle || "Only very common, everyday words a total beginner knows. No idioms, slang or hard grammar."}
${language.writing ? `${language.writing}\n` : ""}${NATURAL_CHAT_RULE}
${known}
Examples of the shape (in English, for the idea only — write yours in ${language.target}, at the user's level, about your own situation):
- Good: "Hi Sam! I tried to cook noodles and they were so salty 😅 Do you cook much?"
- Good: "Hey Sam! My bus was really late this morning. How do you get to work?"
- Good: "Hi Sam! I just bought new shoes and I love them. What do you like to wear at the weekend?"
- Bad: "Hi Sam! Is your mum's English easy?" (an odd quiz question with nothing to react to)
- Bad: "Hi Sam! Do you like food? What food is good?" (vague, and two questions)

Return only a JSON object:
{
${language.replyFields}
	${glossesPromptField(plan.targetLanguage)}
}
${glossesPromptRule(plan.targetLanguage)}`;
}

async function writeOpener(
  plan: ConversationPlan,
  firstName: string | null,
): Promise<ConversationTurn> {
  const at = new Date().toISOString();
  const fallback: ConversationTurn = {
    role: "ai",
    text: plan.fallbackOpener.text,
    romanization: plan.fallbackOpener.romanization,
    translation: plan.fallbackOpener.translation,
    glosses: null,
    at,
  };
  if (!process.env.OPENAI_API_KEY) return fallback;
  try {
    const parsed = await askJson(
      [{ role: "system", content: openerPrompt(plan, firstName) }],
      25_000,
    );
    const opener = text(parsed?.text);
    const translation = text(parsed?.translation);
    const hasRomanization = conversationLanguage(plan).hasRomanization;
    const romanization = hasRomanization ? text(parsed?.romanization) : null;
    if (!opener || !translation || (hasRomanization && !romanization))
      return fallback;
    return standardise(plan, {
      role: "ai" as const,
      text: opener,
      romanization,
      translation,
      glosses: parseGlosses(parsed?.words, hasRomanization),
      at,
    });
  } catch (error) {
    console.error("Conversation opener failed:", error);
    return fallback;
  }
}

// `again`: admins only (no daily limit) — sets today's finished
// conversation aside and starts a new one. Its XP and attempt are kept.
export async function startConversation(
  courseSlug: string,
  again = false,
): Promise<{ ok: true; conversation: ConversationView } | Failure> {
  const enrolled = await enrolment(courseSlug);
  if (!enrolled) return { ok: false, reason: "not_enrolled" };
  const { user, courseId } = enrolled;

  const today = startOfUTCDay(new Date());
  const existing = await todaysConversation(user.id, courseId);
  if (
    existing &&
    again &&
    existing.status === "finished" &&
    !hasDailyChallengeCap(user)
  ) {
    await prisma.challengeConversation.delete({ where: { id: existing.id } });
  } else if (existing) {
    return { ok: true, conversation: toConversationView(existing) };
  }

  const round = await prisma.dailyChallengeAttempt.count({
    where: { userId: user.id, courseId, challengeDate: today, version: 2 },
  });
  const plan = await planConversation(user.id, courseId, today, round);
  if (!plan) return { ok: false, reason: "nothing_learnt" };

  const opener = await writeOpener(plan, firstNameOf(user.full_name));
  try {
    const row = await prisma.challengeConversation.create({
      data: {
        userId: user.id,
        courseId,
        challengeDate: today,
        plan: plan as unknown as Prisma.InputJsonValue,
        turns: [opener] as unknown as Prisma.InputJsonValue,
      },
    });
    revalidate(courseSlug);
    return { ok: true, conversation: toConversationView(row) };
  } catch (error) {
    // Started twice at once (two tabs): use the one that got there first.
    const row = await todaysConversation(user.id, courseId);
    if (row) return { ok: true, conversation: toConversationView(row) };
    console.error("Conversation start failed:", error);
    return { ok: false, reason: "error" };
  }
}

// ---------------------------------------------------------------------------
// Chatting.

function replyPrompt(
  plan: ConversationPlan,
  turns: ConversationTurn[],
  matched: ConversationTarget[],
  // Grammar patterns with one of their forms in the latest message ("her"
  // for "his / her + noun") — likely, but not certainly, used.
  maybeGrammar: ConversationTarget[] = [],
): string {
  const language = conversationLanguage(plan);
  const level = levelProfile(plan.level);
  const challenge = asChallengeTarget(plan);
  const statuses = targetStatuses(plan, turns);
  const charlesTexts = turns
    .filter((turn) => turn.role === "ai")
    .map((turn) => turn.text);
  const userTurns = turns.filter((turn) => turn.role === "user").length + 1;

  const lines = plan.targets.map((target, index) => {
    const status = statuses[index];
    const usedByCharles = charlesTexts.some((said) =>
      containsVocab(said, { ...target, wordId: target.wordId }),
    );
    const state = status.used
      ? "ALREADY USED by them ✓ — don't steer to it again"
      : usedByCharles
        ? "still to use — you've already shown it once, so now ask something whose natural answer uses it"
        : "still to use";
    return `  ${index + 1}. ${describeTarget(target)} — ${state}`;
  });
  const allUsed = statuses.every((status) => status.used);
  const last = userTurns >= CONVERSATION_LENGTH;
  const left = CONVERSATION_LENGTH - userTurns;
  const stillToUse = statuses.filter((status) => !status.used).length;
  // Where this reply sits in the quick five-message chat.
  const pacing = last
    ? `This was their LAST message: your reply ends the chat, and it must feel like a real friend signing off, not a cut-off. First react properly to what they just said. Then give a light, natural reason to go that fits your day or the chat (dinner's ready, you're off to meet a friend, your bus is here), and close warmly with something specific from this chat ("Good luck with the E30 this weekend!", "Enjoy the ramen!"). No question at the end, and don't steer to any word. E.g. "Ha, a 1989 car is a real classic! Oh, my bus is here — I have to go. Good luck fixing it this weekend! 🚗"`
    : left === 1
      ? `They have ONE message left after this, so the chat is starting to wind down — the way a friend's texting does when they're about to head off. ${stillToUse > 0 ? "Ask the question that gives the most natural opening for a still-to-use item, staying on the thread if you can." : "Ask one last easy question on the thread."} You may hint lightly that you'll have to go soon, if it fits ("Before I head off — …"), but don't say goodbye yet.`
      : `This chat is short: ${CONVERSATION_LENGTH} messages from them in all, and this reply answers their message ${userTurns}. ${stillToUse > 0 ? `${stillToUse} item${stillToUse > 1 ? "s are" : " is"} still to use in ${left} more message${left > 1 ? "s" : ""}, so don't wait long for openings — move towards one within a message or two.` : ""}`;

  return `${language.intro} You two are just texting, the way friends do. You are not a teacher and this is not a lesson.

Today you're chatting about ${plan.topic ? `"${plan.topic}"` : "everyday life"}${plan.setting ? `, leaning towards ${plan.setting} when it fits` : ""}. Wander off the topic if the chat does — that's fine.
${factsPromptLine(plan)}
Words the user is practising today. Your quiet aim is for them to use these in their own replies — one at a time, whenever the chat makes room. They don't all have to come up, and never force one:
${lines.join("\n")}

How to chat — keeping the conversation flowing comes first; today's words come second:
- ${pacing}
- Follow the thread. Every reply picks up something specific from what they just said — a detail, a name, a feeling — and reacts to it the way a friend would ("An E30? That's a classic!"), then asks ONE simple follow-up about that same thing. Never jump to an unrelated subject or drop in an unrelated piece of news.
- Short answers ("Not really haha", "Yes") are normal in texting: don't move on — be curious about them ("Haha, why not? Is it more of a comfy car?").
- Never ask anything you've already asked, or that they've already answered, earlier in this chat — reread the chat first. If a word needs a question you've already used, find a different angle or leave it.
- Sometimes share a little about yourself that connects to what they said, so it feels two-way — but always about the thread you're on.
- When a thread has run its course (a couple of messages, or they've little more to say), move on with a link from what was just said ("Speaking of trips…", "That reminds me…"), never a cold switch.
- ${level.chatStyle}${plan.pitch ? ` Their course decks are around ${plan.pitch}; pitch your language around there.` : ""}
${language.writing ? `${language.writing}\n` : ""}- ${
    allUsed
      ? "They've used every word for today. Stop steering: just keep chatting naturally like a friend."
      : `Today's words: look for openings in the thread you're on. When a still-to-use item fits what you're talking about, ask a follow-up whose natural answer uses it (they mention their car → "What's it like? Is it fast?"). You may use an item yourself first, but only if it fits the thread naturally — never invent a sentence just to show a word. If none fits the current thread, don't force one: keep the thread going, and steer towards a topic where one fits only when the thread winds down. Never use an item they've already used.`
  }
- If their message had a mistake, repeat the right form back naturally in your reply, the way a friend would ("Oh, you went to Osaka? Nice!"). Never point the mistake out in "text" — that's what "note" is for.
- If their message is only a word or two, warmly ask for a little more.
- If they say goodbye, say a warm goodbye back.
${NATURAL_CHAT_RULE}
${friendsPromptRule(challenge) ? `${friendsPromptRule(challenge)}\n` : ""}${knownWordsPromptRule(challenge) ? `${knownWordsPromptRule(challenge)}\n` : ""}- Never break character, and never mention practice, scores, target words or learning in "text".

Return only a JSON object with exactly these fields, in this order:
{
	"assessment": "Private, never shown: what you last asked, and whether their latest message answers it",
	"respondedToYou": true,
	"plan": "Private, never shown: the thread you're on and the detail you'll pick up from their message; then whether a still-to-use item fits this thread (and how) or should wait",
${language.replyFields}
	${glossesPromptField(plan.targetLanguage)},
	"uses": [{"target": 1, "correct": true}],
	"verdict": "great",
	"note": "One short point about their latest message (see Notes)",${language.hasJa ? `\n\t"noteJa": "The same note in Japanese",` : ""}
	"better": "How a native speaker would text their latest message, or null",${language.hasRomanization ? `\n\t"betterRomanization": "better in Jyutping with tone numbers, or null",` : ""}
	"betterTranslation": "What better means, in the user's own language (${language.feedbackIn}), or null",
	"grammarScore": 0,
	"naturalnessScore": 0,
	"relevanceScore": 0,
	"complexityScore": 0
}
${glossesPromptRule(plan.targetLanguage)}

"uses": every item from the numbered list that the user's LATEST message uses or attempts — "target" is its number in the list. Judge the latest message only. Any use counts, however short (for "his / her + noun", "her phone" or just "her car" counts).${matched.length > 0 ? ` Their latest message DOES contain ${matched.map((target) => `${plan.targets.indexOf(target) + 1} ("${target.term}")`).join(", ")}, so include ${matched.length > 1 ? "those" : "that"}.` : ""}${maybeGrammar.length > 0 ? ` Their latest message contains a form of ${maybeGrammar.map((target) => `${plan.targets.indexOf(target) + 1} ("${target.term}"; forms: ${target.forms.join(", ")})`).join(" and ")} — check carefully whether it's used as that pattern, and include it if so.` : ""} "correct" is whether it's used correctly and naturally there. An empty list if none.${language.reading}

"respondedToYou": whether their latest message actually answers what you last asked or said. A correct sentence that ignores your question is false — e.g. you asked "Will you eat it with a friend?" and they wrote "Maybe I like to eat": it doesn't say who with. Short answers that do answer ("Yes, with my sister") are true. If they ask you something back after answering, that's fine.

"verdict": "great" — answers you, natural and correct, nothing worth changing; "good" — clear and on topic, with something small to polish or a way to say more; "fix" — a real mistake, hard to understand, or it doesn't answer what you asked (respondedToYou false). Answering you matters as much as grammar: a perfect sentence that misses your question is never "great" or "good". A reply of only a few words ("Not really haha") is at most "good", and its note suggests one detail they could add (e.g. why not). ${language.texting}

Notes: "note" is one warm, short point, never two joined with "and". For "great", a specific compliment. For "good", one way to sound more natural or say a bit more. For "fix", the single most important correction: what to write instead and why. If it doesn't answer you, that IS the point: gently remind them what you asked and how they could answer it (e.g. "I asked who you'll eat it with — you could say who, like your sister or a friend."), rather than a small grammar tweak. Compare it with exactly what they wrote — never tell them to add something already there.
${focusPromptLine(plan)}${language.notes}

"better": keep their meaning and don't add new ideas; fix mistakes, word choice and word order. Exception: if it doesn't answer you, "better" is a short, natural answer to what you asked, kept as close to their words as possible (e.g. "Maybe! I'd like to eat it with my sister."). null when the verdict is "great".

The four scores (0-10, private, for the latest message as a whole, be strict):
- grammarScore: correctness only.
- naturalnessScore: would a native speaker text it this way?
- relevanceScore: how well it answers what you last said; 4 or lower if respondedToYou is false.
- complexityScore: how developed it is — 4-6 one short basic sentence, 7-8 a sentence with a detail, 9-10 linked ideas (because, but, so).`;
}

// The target a "uses" entry means: by its number in the prompt's list, or
// failing that by its term, compared loosely ("his/her + noun" is
// "his / her + noun").
function findTarget(
  plan: ConversationPlan,
  number: unknown,
  term: unknown,
): ConversationTarget | undefined {
  const index =
    typeof number === "number"
      ? number
      : typeof number === "string"
        ? Number(number)
        : NaN;
  if (Number.isInteger(index) && plan.targets[index - 1])
    return plan.targets[index - 1];
  if (typeof term !== "string") return undefined;
  const loose = (value: string) =>
    value.toLowerCase().replace(/[\s"'“”‘’]/g, "");
  return plan.targets.find((target) => loose(target.term) === loose(term));
}

function parseCheck(
  plan: ConversationPlan,
  parsed: Record<string, unknown>,
  matched: ConversationTarget[],
): TurnCheck {
  const respondedToYou = parsed.respondedToYou !== false;
  // Not answering Charles is a real miss, however correct the sentence.
  const languageVerdict =
    parsed.verdict === "great" || parsed.verdict === "fix"
      ? parsed.verdict
      : "good";
  const verdict = respondedToYou ? languageVerdict : "fix";
  const claimed = Array.isArray(parsed.uses)
    ? parsed.uses.flatMap((use) => {
        if (!use || typeof use !== "object") return [];
        const {
          target: number,
          term,
          correct,
        } = use as { target?: unknown; term?: unknown; correct?: unknown };
        const target = findTarget(plan, number, term);
        return target ? [{ target, correct: correct !== false }] : [];
      })
    : [];
  // Words are decided by matching their text, whatever the model says;
  // grammar needs its judgement.
  const uses = [
    ...matched.map((target) => ({
      wordId: target.wordId,
      correct:
        claimed.find((claim) => claim.target.wordId === target.wordId)
          ?.correct ?? languageVerdict !== "fix",
    })),
    ...claimed
      .filter(
        (claim) =>
          claim.target.kind === "grammar" && !matched.includes(claim.target),
      )
      .map((claim) => ({
        wordId: claim.target.wordId,
        correct: claim.correct,
      })),
  ];
  const better = verdict === "great" ? null : text(parsed.better);
  return {
    verdict,
    note: text(parsed.note) ?? "",
    noteJa: text(parsed.noteJa),
    better,
    betterRomanization: better ? text(parsed.betterRomanization) : null,
    betterTranslation: better ? text(parsed.betterTranslation) : null,
    uses,
    respondedToYou,
    scores: {
      grammar: score(parsed.grammarScore),
      naturalness: score(parsed.naturalnessScore),
      relevance: respondedToYou
        ? score(parsed.relevanceScore)
        : Math.min(4, score(parsed.relevanceScore)),
      complexity: score(parsed.complexityScore),
    },
  };
}

// The Cantonese chat's notes must be English; the model sometimes drifts.
function mostlyChinese(value: string): boolean {
  const han = value.match(/\p{Script=Han}/gu)?.length ?? 0;
  const latin = value.match(/[a-z]/gi)?.length ?? 0;
  return han > 0 && han * 2 > latin;
}

export async function sendConversationMessage(
  courseSlug: string,
  message: string,
  help = 0,
): Promise<{ ok: true; turns: ConversationTurn[] } | Failure> {
  const trimmed = message.trim();
  if (!trimmed)
    return {
      ok: false,
      reason: "error",
      error: "Please write a message first.",
    };
  if (trimmed.length > MAX_MESSAGE_LENGTH) {
    return {
      ok: false,
      reason: "error",
      error: `Please keep your message under ${MAX_MESSAGE_LENGTH} characters.`,
    };
  }

  const enrolled = await enrolment(courseSlug);
  if (!enrolled) return { ok: false, reason: "not_enrolled" };
  const row = await todaysConversation(enrolled.user.id, enrolled.courseId);
  if (!row)
    return { ok: false, reason: "error", error: "Start today's chat first." };
  const conversation = toConversationView(row);
  if (conversation.status === "finished")
    return { ok: false, reason: "finished" };
  const { plan, turns } = conversation;
  if (
    turns.filter((turn) => turn.role === "user").length >= CONVERSATION_LENGTH
  )
    return { ok: false, reason: "too_long" };
  if (!process.env.OPENAI_API_KEY) {
    return {
      ok: false,
      reason: "error",
      error:
        "OpenAI is not configured. Add OPENAI_API_KEY to your environment.",
    };
  }

  const matched = plan.targets.filter(
    (target) =>
      target.kind === "vocab" && containsVocab(trimmed, { ...target }),
  );
  const maybeGrammar = plan.targets.filter(
    (target) =>
      target.kind === "grammar" &&
      target.forms.length > 0 &&
      containsVocab(trimmed, { ...target }),
  );

  let parsed: Record<string, unknown> | null;
  try {
    const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
      {
        role: "system",
        content: replyPrompt(plan, turns, matched, maybeGrammar),
      },
      ...turns.slice(-20).map((turn) => ({
        role: turn.role === "ai" ? ("assistant" as const) : ("user" as const),
        content: turn.text,
      })),
      { role: "user", content: trimmed },
    ];
    parsed = await askJson(messages);
    if (
      plan.targetLanguage === "yue" &&
      parsed &&
      mostlyChinese(String(parsed.note ?? ""))
    ) {
      const retried = await askJson([
        ...messages,
        { role: "assistant", content: JSON.stringify(parsed) },
        {
          role: "system",
          content: `Your "note" was written in Cantonese. Rewrite the whole JSON object with "note" in simple ENGLISH, keeping everything else.`,
        },
      ]).catch(() => null);
      if (retried && text(retried.text)) parsed = retried;
    }
  } catch (error) {
    console.error("Conversation reply failed:", error);
    return {
      ok: false,
      reason: "error",
      error: "Charles Duck could not reply right now. Please try again.",
    };
  }

  const reply = text(parsed?.text);
  const translation = text(parsed?.translation);
  if (!parsed || !reply || !translation) {
    return {
      ok: false,
      reason: "error",
      error: "Charles Duck sent an invalid reply. Please try again.",
    };
  }

  const now = new Date().toISOString();
  const check = parseCheck(plan, parsed, matched);
  const hasRomanization = conversationLanguage(plan).hasRomanization;
  const userTurn: ConversationTurn = {
    role: "user",
    text: trimmed,
    at: now,
    check,
    help: Math.max(0, Math.min(help, HELP_STEPS)),
  };
  let aiTurn: ConversationTurn = {
    role: "ai",
    text: reply,
    romanization: hasRomanization ? text(parsed.romanization) : null,
    translation,
    glosses: parseGlosses(parsed.words, hasRomanization),
    at: now,
  };
  aiTurn = await standardise(plan, {
    ...aiTurn,
    romanization: aiTurn.romanization ?? null,
  });
  if (
    check.better &&
    check.betterRomanization &&
    plan.targetLanguage === "yue"
  ) {
    const dictionary = await jyutpingDictionary();
    check.betterRomanization = standardiseJyutping(
      check.better,
      check.betterRomanization,
      dictionary,
    );
  }

  const added = [userTurn, aiTurn];
  await prisma.challengeConversation.update({
    where: { id: row.id },
    data: {
      turns: [...turns, ...added] as unknown as Prisma.InputJsonValue,
      updatedAt: new Date(),
    },
  });

  revalidate(courseSlug);
  return { ok: true, turns: added };
}

// ---------------------------------------------------------------------------
// Help, one step at a time.

const HELP_KINDS: ConversationHelp["kind"][] = [
  "nudge",
  "starter",
  "choices",
  "example",
];

export async function getConversationHelp(
  courseSlug: string,
  step: number,
  draft: string,
): Promise<{ ok: true; help: ConversationHelp } | Failure> {
  const enrolled = await enrolment(courseSlug);
  if (!enrolled) return { ok: false, reason: "not_enrolled" };
  const row = await todaysConversation(enrolled.user.id, enrolled.courseId);
  if (!row || row.status === "finished")
    return { ok: false, reason: "finished" };
  if (!process.env.OPENAI_API_KEY)
    return { ok: false, reason: "error", error: "OpenAI is not configured." };

  const { plan, turns } = toConversationView(row);
  const safeStep = Math.max(1, Math.min(HELP_STEPS, Math.round(step)));
  const kind = HELP_KINDS[safeStep - 1];
  const language = conversationLanguage(plan);
  const statuses = targetStatuses(plan, turns);
  const stillToUse = plan.targets.filter((_, index) => !statuses[index].used);
  const chat = turns
    .slice(-6)
    .map(
      (turn) => `${turn.role === "ai" ? "Charles" : "Learner"}: ${turn.text}`,
    )
    .join("\n");
  const learnerLanguage = language.feedbackIn;
  const option = `{"text": "in ${language.target}"${language.hasRomanization ? ', "romanization": "Jyutping with tone numbers"' : ""}, "translation": "in ${learnerLanguage}"}`;

  const ask: Record<ConversationHelp["kind"], string> = {
    nudge: `Give ONE short nudge, written in ${learnerLanguage}, about what they could say back — an idea, not the words. E.g. "Tell him what you had for lunch, and whether you liked it." No ${language.target} words at all. Return {"text": "the nudge", "options": []}.`,
    starter: `Give the START of a natural reply in ${language.target} — just the first few words, ending in "…", for them to finish. Return {"text": "one short line in ${learnerLanguage} saying how to finish it", "options": [${option}]}.`,
    choices: `Give 3 short, different complete replies in ${language.target} that would each answer Charles naturally, using words they know.${stillToUse[0] ? ` If it fits, one of them uses "${stillToUse[0].term}".` : ""} Return {"text": null, "options": [${option}, …]}.`,
    example: `Give ONE natural, complete example reply in ${language.target}, the kind a friend would text.${stillToUse[0] ? ` Work in "${stillToUse[0].term}" if it fits naturally.` : ""} Return {"text": null, "options": [${option}]}.`,
  };

  const prompt = `${language.learner.charAt(0).toUpperCase()}${language.learner.slice(1)}, ${levelProfile(plan.level).learner} learning ${language.target}, is texting their friend Charles and is stuck on what to reply.

The chat so far:
${chat}
${draft.trim() ? `\nWhat they've typed so far: "${draft.slice(0, MAX_MESSAGE_LENGTH)}"` : ""}

Words they know (newest first): ${plan.knownWords.slice(0, 60).join("; ")}

${ask[kind]}
Keep everything simple enough for them. Return only the JSON object.`;

  try {
    const parsed = await askJson([{ role: "system", content: prompt }], 20_000);
    const options: HelpOption[] = Array.isArray(parsed?.options)
      ? parsed.options.flatMap((entry) => {
          if (!entry || typeof entry !== "object") return [];
          const value = entry as Record<string, unknown>;
          const optionText = text(value.text);
          return optionText
            ? [
                {
                  text: optionText,
                  romanization: text(value.romanization),
                  translation: text(value.translation) ?? "",
                },
              ]
            : [];
        })
      : [];
    const helpText = text(parsed?.text);
    if (!helpText && options.length === 0)
      return { ok: false, reason: "error" };

    await prisma.challengeConversation.update({
      where: { id: row.id },
      data: { helpUsed: { increment: 1 } },
    });
    return {
      ok: true,
      help: {
        step: safeStep,
        kind,
        text: helpText,
        options: options.slice(0, 3),
      },
    };
  } catch (error) {
    console.error("Conversation help failed:", error);
    return { ok: false, reason: "error" };
  }
}

// ---------------------------------------------------------------------------
// Wrapping up: Charles signs off, and the report card is written.

function reportPrompt(
  plan: ConversationPlan,
  turns: ConversationTurn[],
): string {
  const language = conversationLanguage(plan);
  const statuses = targetStatuses(plan, turns);
  const transcript = turns
    .map((turn) => {
      if (turn.role === "ai") return `Charles: ${turn.text}`;
      const check = turn.check;
      return `Learner: ${turn.text}${check ? `  [check: ${check.verdict}${check.better ? `; better: "${check.better}"` : ""}]` : ""}`;
    })
    .join("\n");

  return `${language.intro} The two of you have just been texting, and the user is wrapping up. You'll write your goodbye message and a short, encouraging report on how they did.

The chat:
${transcript}

Today's words and whether they used them:
${plan.targets.map((target, index) => `  - "${target.term}" (${target.translation}): ${statuses[index].used ? (statuses[index].correct ? "used well" : "used, with a mistake") : "not used"}`).join("\n")}
${focusPromptLine(plan)}
Return only a JSON object:
{
	"signoff": "Your warm goodbye text in ${language.target} — short, like a friend ending a chat, maybe looking forward to next time",${language.hasRomanization ? `\n\t"signoffRomanization": "Jyutping with tone numbers",` : ""}
	"signoffTranslation": "The goodbye in ${language.feedbackIn}",
	"overall": "2-3 short, warm sentences on how the chat went: what they did well and how natural their replies were. No corrections here",${language.hasJa ? `\n\t"overallJa": "The same in Japanese",` : ""}
	"targets": [{"term": "each of today's words exactly as listed", "note": "one short line: how they used it, or for one they didn't use, a simple example of how they could have"${language.hasJa ? `, "noteJa": "The same in Japanese"` : ""}}],
	"corrections": [{"said": "their exact words, quoted from the chat", "better": "the natural way to say it in ${language.target}"${language.hasRomanization ? `, "betterRomanization": "Jyutping"` : ""}, "betterTranslation": "what better means, in ${language.feedbackIn}", "why": "one short reason"${language.hasJa ? `, "whyJa": "The same in Japanese"` : ""}}],
	"focusKey": "grammar | naturalness | relevance | complexity — the one area to work on next time",
	"focus": "One sentence: the one thing to try next time, specific to this chat"${language.hasJa ? `,\n\t"focusJa": "The same in Japanese"` : ""}${
    REMEMBER_FACTS
      ? `,
	"facts": ["Short facts about the user from this chat"]`
      : ""
  }
}

"corrections": up to 3, the most useful first, each a different point, only from the user's own messages. An empty list if nothing needs correcting.
${
  REMEMBER_FACTS
    ? `"facts": up to 3 short facts the user told you about themselves, in English, third person ("Has a sister called Mai", "Is going to Osaka next month"). Only harmless everyday things — hobbies, food, pets, family members, plans, work or study in general. Never health, religion, politics, money, relationships, addresses, contact details or anything they might not want remembered. Leave out anything you already knew${plan.facts.length > 0 ? `: ${plan.facts.join("; ")}` : ""}. An empty list if there's nothing.
`
    : ""
}${language.notes}`;
}

export async function finishConversation(
  courseSlug: string,
): Promise<{ ok: true; conversation: ConversationView } | Failure> {
  const enrolled = await enrolment(courseSlug);
  if (!enrolled) return { ok: false, reason: "not_enrolled" };
  const { user, courseId } = enrolled;
  const row = await todaysConversation(user.id, courseId);
  if (!row) return { ok: false, reason: "error" };
  const conversation = toConversationView(row);
  if (conversation.status === "finished") return { ok: true, conversation };
  const { plan, turns } = conversation;
  if (
    turns.filter((turn) => turn.role === "user" && turn.check).length <
    MIN_TURNS_TO_FINISH
  ) {
    return { ok: false, reason: "too_short" };
  }
  if (!process.env.OPENAI_API_KEY)
    return { ok: false, reason: "error", error: "OpenAI is not configured." };

  let parsed: Record<string, unknown> | null;
  try {
    parsed = await askJson(
      [{ role: "system", content: reportPrompt(plan, turns) }],
      60_000,
    );
  } catch (error) {
    console.error("Conversation report failed:", error);
    return {
      ok: false,
      reason: "error",
      error:
        "Charles Duck couldn't write your report just now. Please try again.",
    };
  }
  if (!parsed) return { ok: false, reason: "error" };

  const statuses = targetStatuses(plan, turns);
  const scores = averageScores(turns);
  const [previousScores] = await Promise.all([recentScores(user.id, courseId)]);
  const xpEarned = conversationXp({ scores, statuses, helpUsed: row.helpUsed });
  const hasRomanization = conversationLanguage(plan).hasRomanization;

  const noteFor = (term: string) => {
    const entry = Array.isArray(parsed?.targets)
      ? (parsed.targets as Record<string, unknown>[]).find(
          (t) => t && typeof t.term === "string" && t.term.trim() === term,
        )
      : undefined;
    return { note: text(entry?.note), noteJa: text(entry?.noteJa) };
  };
  const corrections: ReportCorrection[] = Array.isArray(parsed.corrections)
    ? parsed.corrections.slice(0, 3).flatMap((entry) => {
        if (!entry || typeof entry !== "object") return [];
        const value = entry as Record<string, unknown>;
        const said = text(value.said);
        const better = text(value.better);
        const why = text(value.why);
        return said && better && why
          ? [
              {
                said,
                better,
                betterRomanization: hasRomanization
                  ? text(value.betterRomanization)
                  : null,
                betterTranslation: text(value.betterTranslation),
                why,
                whyJa: text(value.whyJa),
              },
            ]
          : [];
      })
    : [];
  if (plan.targetLanguage === "yue") {
    const dictionary = await jyutpingDictionary();
    for (const correction of corrections) {
      if (correction.betterRomanization) {
        correction.betterRomanization = standardiseJyutping(
          correction.better,
          correction.betterRomanization,
          dictionary,
        );
      }
    }
  }
  const focusKey = SCORE_KEYS.includes(parsed.focusKey as ScoreKey)
    ? (parsed.focusKey as ScoreKey)
    : plan.focus;

  const report: ConversationReport = {
    xpEarned,
    overall: text(parsed.overall) ?? "",
    overallJa: text(parsed.overallJa),
    targets: plan.targets.map((target, index) => ({
      ...statuses[index],
      ...noteFor(target.term),
    })),
    corrections,
    focus: {
      key: focusKey,
      text: text(parsed.focus) ?? "",
      textJa: text(parsed.focusJa),
    },
    scores,
    previousScores,
    helpUsed: row.helpUsed,
  };

  // A full-length chat already ended with Charles's goodbye (see pacing in
  // replyPrompt); only one wrapped up early needs one from the report.
  const alreadySaidGoodbye =
    turns.filter((turn) => turn.role === "user").length >= CONVERSATION_LENGTH;
  const signoffText = alreadySaidGoodbye ? null : text(parsed.signoff);
  const signoff: ConversationTurn | null = signoffText
    ? await standardise(plan, {
        role: "ai" as const,
        text: signoffText,
        romanization: hasRomanization ? text(parsed.signoffRomanization) : null,
        translation: text(parsed.signoffTranslation),
        glosses: null,
        at: new Date().toISOString(),
      })
    : null;

  const today = startOfUTCDay(new Date());
  const userMessages = turns
    .filter((turn) => turn.role === "user")
    .map((turn) => turn.text);
  const finishedTurns = signoff ? [...turns, signoff] : turns;

  // Claim the conversation first, so a double click can't finish it twice.
  const claimed = await prisma.challengeConversation.updateMany({
    where: { id: row.id, status: "active" },
    data: { status: "finished", finishedAt: new Date() },
  });
  if (claimed.count === 0) {
    const latest = await todaysConversation(user.id, courseId);
    return latest
      ? { ok: true, conversation: toConversationView(latest) }
      : { ok: false, reason: "error" };
  }

  // Saved like any other challenge, so streaks, badges, the activity chart
  // and the end-of-day summary see it.
  const attempt = await prisma.dailyChallengeAttempt.create({
    data: {
      userId: user.id,
      courseId,
      challengeDate: today,
      version: 2,
      xpEarned,
      targetTerms: plan.targets.map((target) => target.term),
      message: userMessages.join("\n"),
      grammarScore: Math.round(scores.grammar),
      naturalnessScore: Math.round(scores.naturalness),
      relevanceScore: Math.round(scores.relevance),
      complexityScore: Math.round(scores.complexity),
      summary: {
        overall: report.overall,
        overallJa: report.overallJa,
        tips: corrections.map((correction) => correction.why),
        tipsJa: corrections.every((correction) => correction.whyJa)
          ? corrections.map((correction) => correction.whyJa)
          : [],
        betterVersion: corrections[0]?.better ?? userMessages.at(-1) ?? "",
        betterVersionRomanization: corrections[0]?.betterRomanization ?? null,
        betterVersionJa: null,
      },
    },
  });

  const updated = await prisma.challengeConversation.update({
    where: { id: row.id },
    data: {
      turns: finishedTurns as unknown as Prisma.InputJsonValue,
      report: report as unknown as Prisma.InputJsonValue,
      attemptId: attempt.id,
      updatedAt: new Date(),
    },
  });

  await Promise.all([
    bumpStreak(user.id, courseId, today),
    applyConversationToReviews(user.id, statuses),
    REMEMBER_FACTS &&
      rememberFacts(
        user.id,
        courseId,
        Array.isArray(parsed.facts)
          ? parsed.facts
              .filter((fact): fact is string => typeof fact === "string")
              .slice(0, 3)
          : [],
      ),
    prisma.$transaction([
      prisma.profile.update({
        where: { id: user.id },
        data: { xp: { increment: xpEarned } },
      }),
      prisma.xpEvent.create({ data: { userId: user.id, amount: xpEarned } }),
    ]),
  ]);
  scheduleWeeklyCrownCheck();
  revalidate(courseSlug, true);

  return { ok: true, conversation: toConversationView(updated) };
}

// ---------------------------------------------------------------------------
// Saved sentences and what Charles remembers.

export async function saveSentence(
  courseSlug: string,
  sentence: {
    text: string;
    romanization: string | null;
    translation: string | null;
    note: string | null;
  },
): Promise<{ ok: true; id: string } | { ok: false }> {
  const enrolled = await enrolment(courseSlug);
  const value = sentence.text.trim().slice(0, MAX_MESSAGE_LENGTH);
  if (!enrolled || !value) return { ok: false };
  const existing = await prisma.savedSentence.findFirst({
    where: {
      userId: enrolled.user.id,
      courseId: enrolled.courseId,
      text: value,
    },
    select: { id: true },
  });
  if (existing) return { ok: true, id: existing.id };
  const row = await prisma.savedSentence.create({
    data: {
      userId: enrolled.user.id,
      courseId: enrolled.courseId,
      text: value,
      romanization: sentence.romanization?.slice(0, MAX_MESSAGE_LENGTH) || null,
      translation: sentence.translation?.slice(0, MAX_MESSAGE_LENGTH) || null,
      note: sentence.note?.slice(0, MAX_MESSAGE_LENGTH) || null,
    },
    select: { id: true },
  });
  revalidate(courseSlug);
  return { ok: true, id: row.id };
}

export async function deleteSavedSentence(
  courseSlug: string,
  id: string,
): Promise<{ ok: boolean }> {
  const user = await requireMember();
  await prisma.savedSentence.deleteMany({ where: { id, userId: user.id } });
  revalidate(courseSlug);
  return { ok: true };
}

export async function forgetLearnerFact(
  courseSlug: string,
  id: string | null,
): Promise<{ ok: boolean }> {
  const enrolled = await enrolment(courseSlug);
  if (!enrolled) return { ok: false };
  await prisma.learnerFact.deleteMany({
    where: {
      userId: enrolled.user.id,
      courseId: enrolled.courseId,
      ...(id ? { id } : {}),
    },
  });
  revalidate(courseSlug);
  return { ok: true };
}
