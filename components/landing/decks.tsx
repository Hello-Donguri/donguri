import type { TFunction } from "@/lib/i18n/translate";
import { getShowcaseDecks } from "@/lib/dal";
import { DECK_BANDS, inBand } from "@/components/vocab/deck-bands";
import {
  DecksShowcase,
  type DeckLevelKey,
  type ShowcaseDeck,
} from "@/components/landing/decks-showcase";

// The English course's vocabulary decks, straight from the database
// (cached, see getShowcaseDecks), grouped as the deck library groups them:
// a deck is listed under each of the three bands its levels reach (see
// DECK_BANDS), so the home page shows exactly what a learner finds.
export async function Decks({ t }: { t: TFunction }) {
  const rows = await getShowcaseDecks("en-for-ja");
  const decks = Object.fromEntries(
    DECK_BANDS.map((band) => [
      band.key,
      rows
        .filter((deck) => inBand(deck.levels, band))
        .map(
          (deck): ShowcaseDeck => ({
            id: deck.id,
            title: deck.title,
            tags: deck.tags,
            words: deck.words,
            cover: deck.cover,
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
        // The deck library's names for the bands, and their TOEIC
        // stretch: a deck level is 100 points.
        levels: {
          beginner: {
            name: t("deck_explore.band_beginner", "Beginner"),
            toeic: "TOEIC 100–300",
            cefr: "CEFR Pre-A1–A2",
          },
          intermediate: {
            name: t("deck_explore.band_intermediate", "Intermediate"),
            toeic: "TOEIC 400–600",
            cefr: "CEFR A2–B1",
          },
          advanced: {
            name: t("deck_explore.band_advanced", "Advanced"),
            toeic: "TOEIC 700–900",
            cefr: "CEFR B1–C1",
          },
        },
        vocabulary: t("course_home.vocabulary", "Vocabulary"),
        wordsLabel: t("home.decks.words", "{{count}} words and patterns"),
      }}
    />
  );
}
