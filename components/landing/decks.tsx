import type { TFunction } from "@/lib/i18n/translate";
import { deckCoverImagePath } from "@/lib/images";
import {
  DecksShowcase,
  type DeckLevelKey,
  type ShowcaseDeck,
} from "@/components/landing/decks-showcase";

// The real decks of the English course (en-for-ja), as they stand — titles,
// tags, word counts and covers copied from the database, so the landing
// page shows exactly what a learner finds, without a query per visit.
// Grouped into the showcase's four levels by stage.
const DECKS: Record<
  DeckLevelKey,
  { title: string; tags: string[]; words: number; coverImageKey: string }[]
> = {
  beginner: [
    {
      title: "Stage 1 Vocabulary",
      tags: ["TOEIC 0–300", "CEFR Pre-A1", "入門"],
      words: 139,
      coverImageKey: "decks/082cf2aa-e86a-4e71-a6db-0ecc8f9fe584.webp",
    },
    {
      title: "Stage 2 Vocabulary",
      tags: ["TOEIC 200–400", "CEFR A1", "初級"],
      words: 231,
      coverImageKey: "decks/386d36b7-3b3d-40de-985f-24280ace5cc0.svg",
    },
    {
      title: "Stage 3 Vocabulary",
      tags: ["TOEIC 300–500", "CEFR A1–A2", "初級＋"],
      words: 330,
      coverImageKey: "decks/985ab84e-c3d9-4a72-9e00-d06f456fbf1c.svg",
    },
  ],
  intermediate: [
    {
      title: "Stage 4 Vocabulary",
      tags: ["TOEIC 400–600", "CEFR A2", "初中級"],
      words: 341,
      coverImageKey: "decks/32701297-6461-4544-85ce-5af902090d2e.svg",
    },
    {
      title: "Stage 5 Vocabulary",
      tags: ["TOEIC 450–650", "CEFR A2–B1", "初中級＋"],
      words: 303,
      coverImageKey: "decks/697b8b6e-a627-4571-b748-00102b28e56e.svg",
    },
    {
      title: "Stage 6 Vocabulary",
      tags: ["TOEIC 500–700", "CEFR B1", "中級"],
      words: 317,
      coverImageKey: "decks/d7a4b92d-aeb6-47fe-8726-36d944e75b77.svg",
    },
  ],
  advanced: [
    {
      title: "Stage 7 Vocabulary",
      tags: ["TOEIC 550–750", "CEFR B1", "中級＋"],
      words: 265,
      coverImageKey: "decks/6eb190b6-5e60-4b1b-9169-785999e34768.svg",
    },
    {
      title: "Stage 8 Vocabulary",
      tags: ["TOEIC 600–800", "CEFR B1–B2", "中上級"],
      words: 270,
      coverImageKey: "decks/3c45a091-29e4-4939-accf-d1259f8950c8.svg",
    },
  ],
  expert: [
    {
      title: "Stage 9 Vocabulary",
      tags: ["TOEIC 700–900", "CEFR B2", "中上級＋"],
      words: 262,
      coverImageKey: "decks/4853769e-612d-4350-81e6-608a7fe77837.svg",
    },
    {
      title: "Stage 10 Vocabulary",
      tags: ["TOEIC 800+", "CEFR B2–C1", "上級"],
      words: 271,
      coverImageKey: "decks/746b089b-b996-43dd-98af-46dccd2b9a53.svg",
    },
  ],
};

// The landing page's decks section — translated here on the server and
// handed to the interactive level picker as plain strings, with each real
// deck's cover resolved to its image URL.
export function Decks({ t }: { t: TFunction }) {
  const decks = Object.fromEntries(
    Object.entries(DECKS).map(([level, list]) => [
      level,
      list.map(
        (deck): ShowcaseDeck => ({
          id: deck.title,
          title: deck.title,
          tags: deck.tags,
          words: deck.words,
          cover: deckCoverImagePath(deck),
        }),
      ),
    ]),
  ) as Record<DeckLevelKey, ShowcaseDeck[]>;

  return (
    <DecksShowcase
      decks={decks}
      labels={{
        eyebrow: t("home.decks.eyebrow", "Topics"),
        heading: t("home.decks.heading", "Pick a topic. Pick your level."),
        body: t(
          "home.decks.body",
          "Every deck is matched to TOEIC scores and CEFR levels, making it easy to target your learning and track your progress.",
        ),
        scale: t("home.decks.scale", "TOEIC score"),
        levels: {
          beginner: {
            name: t("home.decks.beginner", "Beginner"),
            toeic: "TOEIC 0–500",
            cefr: "CEFR Pre-A1–A2",
          },
          intermediate: {
            name: t("home.decks.intermediate", "Intermediate"),
            toeic: "TOEIC 400–700",
            cefr: "CEFR A2–B1",
          },
          advanced: {
            name: t("home.decks.advanced", "Advanced"),
            toeic: "TOEIC 550–800",
            cefr: "CEFR B1–B2",
          },
          expert: {
            name: t("home.decks.expert", "Expert"),
            toeic: "TOEIC 700+",
            cefr: "CEFR B2–C1",
          },
        },
        vocabulary: t("course_home.vocabulary", "Vocabulary"),
        wordsLabel: t("home.decks.words", "{{count}} words and patterns"),
      }}
    />
  );
}
