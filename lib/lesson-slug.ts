// A word's lesson URL segment, from its term: "water" → "water", "ice
// cream" → "ice-cream", "Is + he / she / it + adjective/noun...?" →
// "is-he-she-it-adjective-noun". Letters in any script are kept, so a
// Cantonese term keeps its characters. Empty when the term has no letters
// or digits at all — those pages use the word's id instead.
export function termSlug(term: string): string {
  return term
    .normalize("NFKC")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
}

// Gives each word (in course order) a unique slug: the first word with a
// given slug gets it plain, later ones "-2", "-3", ... — e.g. the same word
// taught again in a later stage. Words with no usable slug keep their id.
export function assignLessonSlugs(words: { id: string; term: string }[]): Map<string, string> {
  const slugs = new Map<string, string>();
  const taken = new Set<string>();

  for (const word of words) {
    const base = termSlug(word.term);
    if (!base) {
      slugs.set(word.id, word.id);
      continue;
    }
    let slug = base;
    for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
    taken.add(slug);
    slugs.set(word.id, slug);
  }

  return slugs;
}
