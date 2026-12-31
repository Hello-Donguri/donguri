import { HUES } from "@/components/ui/hue";

// The decks' levels (1–9, TOEIC 100–900 on English courses) in three
// bands, each with its hue and how many bars its difficulty meter fills —
// the deck library's Explore tab (see DeckExplore) and the home page's
// decks section (see DecksShowcase) both group by these.
export const DECK_BANDS = [
  { key: "beginner", min: 1, max: 3, hue: HUES.jadeGreen, bars: 1 },
  { key: "intermediate", min: 4, max: 6, hue: HUES.goldenOchre, bars: 2 },
  { key: "advanced", min: 7, max: 9, hue: HUES.raspberry, bars: 3 },
] as const;

export type DeckBand = (typeof DECK_BANDS)[number];
export type DeckBandKey = DeckBand["key"];

// A deck is listed under each band its levels reach.
export function inBand(levels: number[], band: DeckBand): boolean {
  return levels.some((n) => n >= band.min && n <= band.max);
}
