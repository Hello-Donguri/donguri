import * as z from "zod";
import type { LessonDraft } from "@/lib/lesson-types";

// The server's check on what the lesson builder saves (see saveLesson in
// lib/actions/lesson-admin.ts) — the shapes in lib/lesson-types.ts, with
// lengths capped so a lesson stays a sensible size. Empty text is allowed
// (a draft in progress); the learner's page skips what's empty.

const text = (max: number) => z.string().max(max).transform((value) => value.trim());
const id = z.string().min(1).max(64);

const Heading = z.object({ id, type: z.literal("heading"), target: text(200), source: text(200) });
const Text = z.object({ id, type: z.literal("text"), target: text(5000), source: text(5000) });
const TranslationItem = z.object({ id, target: text(200), source: text(200) });
const Translations = z.object({
  id,
  type: z.literal("translations"),
  title: text(200),
  items: z.array(TranslationItem).max(100),
});
const Audio = z.object({
  id,
  type: z.literal("audio"),
  label: text(200),
  // Only this lesson system's own recordings (see buildLessonAudioKey).
  audioKey: z
    .string()
    .regex(/^lessons\/audio\/[0-9a-f-]+\.[a-z0-9]+$/)
    .nullable(),
  transcript: text(2000),
});
const Question = z.discriminatedUnion("kind", [
  z.object({
    id,
    kind: z.literal("choice"),
    prompt: text(500),
    // Lessons saved before it existed have none.
    source: text(500).default(""),
    options: z.array(text(200)).min(2).max(6),
  }),
  z.object({
    id,
    kind: z.literal("typed"),
    prompt: text(500),
    source: text(500).default(""),
    answers: z.array(text(200)).min(1).max(10),
  }),
]);
const Test = z.object({ id, type: z.literal("test"), title: text(200), questions: z.array(Question).max(30) });
const PracticeSet = z.object({ id, title: text(200), questions: z.array(Question).max(50) });
// A review card: a question, with the word it's kept as once saved.
export const ReviewCardSchema = z.union([
  Question.options[0].extend({ wordId: z.uuid().nullish() }),
  Question.options[1].extend({ wordId: z.uuid().nullish() }),
]);

export const LessonDraftSchema = z.object({
  title: text(200).pipe(z.string().min(1, { error: "Give the lesson a title." })),
  titleSource: text(200).default(""),
  xpReward: z.number().int().min(0).max(1000),
  requireAllCorrect: z.boolean().default(false),
  published: z.boolean(),
  blocks: z.array(z.discriminatedUnion("type", [Heading, Text, Translations, Audio, Test])).max(200),
  practice: z.array(PracticeSet).max(20).default([]),
  reviewCards: z.array(ReviewCardSchema).max(50).default([]),
}) satisfies z.ZodType<LessonDraft, unknown>;
