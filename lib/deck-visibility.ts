// Test decks (`LanguageDeck.isTest` — kept for trying things out, never
// going live) and upcoming decks (`isUpcoming` — going live, but not
// finished yet) are only for admins.
export function canSeeTestDecks(profile: { role: string } | null | undefined): boolean {
  return profile?.role === "admin";
}

// Whether learners can see a deck at all (alongside its own `active`).
export function isReleasedDeck(deck: { isTest: boolean; isUpcoming: boolean }): boolean {
  return !deck.isTest && !deck.isUpcoming;
}

// Spread into any learner-facing deck filter, alongside its own
// `active: true`: nothing extra for an admin, test and upcoming decks left
// out for everyone else.
export function testDeckFilter(
  profile: { role: string } | null | undefined,
): { isTest?: false; isUpcoming?: false } {
  return canSeeTestDecks(profile) ? {} : RELEASED_DECK;
}

// Only decks learners can see — for places no admin preview applies to
// (public pages, the default deck, the duplicate check).
export const RELEASED_DECK = { isTest: false, isUpcoming: false } as const;
