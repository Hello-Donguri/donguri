// A lesson's content (see Lesson in prisma/schema.prisma): an ordered list
// of blocks, built in the admin lesson builder (LessonBuilder) and played
// by the learner's lesson page (LessonPlayer). Plain types with no
// dependencies, so both sides can import them; the server checks what's
// saved against lib/lesson-schema.ts.
//
// "target" is the language being learnt (English on en-for-ja) and
// "source" the learner's own (Japanese there).

export type LessonHeadingBlock = {
  id: string;
  type: "heading";
  target: string;
  // Optional, under the heading in the learner's language.
  source: string;
};

export type LessonTextBlock = {
  id: string;
  type: "text";
  target: string;
  source: string;
};

// One row of a translation list.
export type LessonTranslationItem = {
  id: string;
  target: string;
  source: string;
};

export type LessonTranslationsBlock = {
  id: string;
  type: "translations";
  title: string;
  items: LessonTranslationItem[];
};

// A recording made in the builder (or an uploaded file), kept apart from
// the words' pronunciation recordings (see buildLessonAudioKey).
export type LessonAudioBlock = {
  id: string;
  type: "audio";
  label: string;
  audioKey: string | null;
  // Shown under the player — what's said, if it helps.
  transcript: string;
};

// A question in a test block: pick one of `options` (the first is the
// right one, shuffled when shown), or type the answer (any of `answers`).
// `source` is the prompt in the learner's language, shown under it
// (optional — empty for none).
export type LessonQuestion =
  | { id: string; kind: "choice"; prompt: string; source: string; options: string[] }
  | { id: string; kind: "typed"; prompt: string; source: string; answers: string[] };

export type LessonTestBlock = {
  id: string;
  type: "test";
  title: string;
  questions: LessonQuestion[];
};

// A set of "Test yourself" questions: asked like a test's, with the
// answer shown straight after, but not scored — they don't count towards
// the lesson's score, or its "all answers right to finish". Kept apart
// from the blocks, in the lesson page's own tab.
export type LessonPracticeSet = {
  id: string;
  title: string;
  questions: LessonQuestion[];
};

// A question put into the learner's review queue when they finish the
// lesson, kept as a word in the course's hidden lesson-items deck
// (`wordId`, set on save) so it comes back on the usual schedule.
export type LessonReviewCard = LessonQuestion & { wordId?: string | null };

export type LessonBlock =
  | LessonHeadingBlock
  | LessonTextBlock
  | LessonTranslationsBlock
  | LessonAudioBlock
  | LessonTestBlock;

export type LessonBlockType = LessonBlock["type"];

export const LESSON_BLOCK_TYPES: LessonBlockType[] = ["heading", "text", "translations", "audio", "test"];

// What the builder edits and saves, besides the blocks.
export type LessonSettings = {
  title: string;
  // The title in the learner's language, shown in its place when the app
  // is in that language (see lessonTitleFor). Empty for none.
  titleSource: string;
  xpReward: number;
  // Every test question has to be answered right (wrong ones retried)
  // before the lesson can be finished and its XP earned.
  requireAllCorrect: boolean;
  published: boolean;
};

export type LessonDraft = LessonSettings & {
  blocks: LessonBlock[];
  practice: LessonPracticeSet[];
  reviewCards: LessonReviewCard[];
};

// A new, empty "Test yourself" set, for the builder.
export function emptyPracticeSet(): LessonPracticeSet {
  return { id: newBlockId(), title: "", questions: [emptyQuestion("choice")] };
}

export function newBlockId(): string {
  return crypto.randomUUID();
}

// An empty block of each type, for the builder's "Add" buttons.
export function emptyBlock(type: LessonBlockType): LessonBlock {
  const id = newBlockId();
  switch (type) {
    case "heading":
      return { id, type, target: "", source: "" };
    case "text":
      return { id, type, target: "", source: "" };
    case "translations":
      return { id, type, title: "", items: [{ id: newBlockId(), target: "", source: "" }] };
    case "audio":
      return { id, type, label: "", audioKey: null, transcript: "" };
    case "test":
      return { id, type, title: "", questions: [emptyQuestion("choice")] };
  }
}

// A blank question of either kind, for the builder.
export function emptyQuestion(kind: LessonQuestion["kind"]): LessonQuestion {
  return kind === "choice"
    ? { id: newBlockId(), kind, prompt: "", source: "", options: ["", ""] }
    : { id: newBlockId(), kind, prompt: "", source: "", answers: [""] };
}

// The answer to show once a question's been answered: the right option,
// or the first accepted typed answer.
export function rightAnswer(question: LessonQuestion): string {
  return question.kind === "choice" ? question.options[0] : (question.answers.find(Boolean) ?? "");
}

// A question worth asking: it has a prompt and something to answer.
// Others (a draft's half-written ones) are left out when it's played.
export function playableQuestion(question: LessonQuestion): boolean {
  if (!question.prompt) return false;
  return question.kind === "choice"
    ? question.options.filter(Boolean).length >= 2 && Boolean(question.options[0])
    : question.answers.some(Boolean);
}

// A typed answer, compared loosely: case, spacing and punctuation aside.
export function normaliseAnswer(answer: string): string {
  return answer
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^\p{L}\p{N}' ]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Whether `given` answers a question right — the player's check, and the
// server's when a lesson needs every answer right.
export function isRightAnswer(question: LessonQuestion, given: string): boolean {
  return question.kind === "choice"
    ? given === question.options[0]
    : question.answers.some((option) => option && normaliseAnswer(option) === normaliseAnswer(given));
}

// A lesson that opens with a title block repeating its own title: that
// block is dropped (so the title isn't shown twice) and its other-language
// line handed back, to go under the page's title instead.
export function splitLeadHeading(title: string, blocks: LessonBlock[]): { subtitle: string; blocks: LessonBlock[] } {
  const [first, ...rest] = blocks;
  if (first?.type === "heading" && first.target.trim().toLowerCase() === title.trim().toLowerCase()) {
    return { subtitle: first.source, blocks: rest };
  }
  return { subtitle: "", blocks };
}

// A lesson's title as the learner sees it: its title in their own language
// when the app is in that language and it has one, otherwise the title.
export function lessonTitleFor(
  lesson: { title: string; titleSource?: string | null },
  locale: string,
  sourceLanguage = "ja",
): string {
  return locale === sourceLanguage && lesson.titleSource ? lesson.titleSource : lesson.title;
}

// How many questions a lesson's tests ask, in all.
export function questionCount(blocks: LessonBlock[]): number {
  return blocks.reduce((sum, block) => sum + (block.type === "test" ? block.questions.length : 0), 0);
}
