import type { WordType } from "@/lib/options";

// Splitting a word's forms by the word type they belong to, for the lesson's
// Forms section: a word that's a noun and a verb ("date") shows its noun
// forms (Singular, Plural) and its verb forms (Base, 3rd person, Past…) on
// separate lines. Forms don't record a type, so it's worked out from each
// form's English label and the word's own types.

// The kinds of word that have forms, and the labels each uses.
export type FormKind = "noun" | "verb" | "adjective" | "adverb" | "pronoun" | "preposition";

const LABELS: Record<FormKind, string[]> = {
  noun: ["singular", "plural", "plural only"],
  verb: ["base", "3rd person", "past", "past participle", "-ing"],
  adjective: ["base", "comparative", "superlative"],
  adverb: ["base", "comparative", "superlative"],
  pronoun: ["subject", "object", "poss. adj.", "poss. pron.", "reflexive", "reflexive (plural)"],
  preposition: ["base"],
};

// Irregular verbs, uncountable nouns and proper nouns have the same forms
// as the rest.
function kindOf(type: WordType | null): FormKind | null {
  switch (type) {
    case "noun":
    case "uncountable_noun":
    case "proper_noun":
      return "noun";
    case "verb":
    case "irregular_verb":
      return "verb";
    case "adjective":
    case "adverb":
    case "pronoun":
    case "preposition":
      return type;
    default:
      return null;
  }
}

// The label as LABELS has it: "Base form" is "base", and a label naming its
// kind ("Verb past", "Noun plural") is that kind's.
function normalise(label: string): { label: string; kind: FormKind | null } {
  let text = label.trim().toLowerCase();
  let kind: FormKind | null = null;
  const prefixed = /^(noun|verb)\s+(.+)$/.exec(text);
  if (prefixed) {
    kind = prefixed[1] as FormKind;
    text = prefixed[2];
  }
  if (text === "base form") text = "base";
  return { label: text, kind };
}

export type FormGroup<T> = {
  // Null for forms that don't fit any of the word's types (or a word with
  // no types) — shown as they always were, without a heading.
  kind: FormKind | null;
  type: WordType | null;
  forms: T[];
};

// The word's forms in groups, in the order of its types (primary first),
// with anything that doesn't fit last; each group keeps the forms' own
// order. A label two of its types share ("Base" for an adjective that's
// also an adverb) goes to the first that doesn't have one yet, so a word
// listing Base/Comparative/Superlative twice gets a line for each.
export function groupFormsByType<T extends { labelEn: string }>(
  forms: T[],
  types: (WordType | null)[],
): FormGroup<T>[] {
  const typed = [...new Set(types)]
    .map((type) => ({ type, kind: kindOf(type) }))
    .filter((entry): entry is { type: WordType; kind: FormKind } => entry.kind !== null)
    // Two types of the same kind (a verb that's also an irregular verb)
    // share one line.
    .filter((entry, index, all) => all.findIndex((other) => other.kind === entry.kind) === index);

  const groups: FormGroup<T>[] = typed.map(({ type, kind }) => ({ type, kind, forms: [] }));
  const other: FormGroup<T> = { type: null, kind: null, forms: [] };
  const used = new Map<FormGroup<T>, Set<string>>(groups.map((group) => [group, new Set()]));

  for (const form of forms) {
    const { label, kind } = normalise(form.labelEn);
    const candidates = groups.filter(
      (group) => (kind === null || group.kind === kind) && LABELS[group.kind!].includes(label),
    );
    const group = candidates.find((candidate) => !used.get(candidate)!.has(label)) ?? candidates[0] ?? other;
    group.forms.push(form);
    used.get(group)?.add(label);
  }

  return [...groups, other].filter((group) => group.forms.length > 0);
}
