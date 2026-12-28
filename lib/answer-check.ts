// Checking a typed (or tapped) quiz answer — shared by the server actions
// that record answers (lib/actions/vocab.ts) and the review session, which
// grades in the browser so the result shows the moment Check is pressed
// (see AnswerSpec and gradeAnswer at the end). Pure string logic: no
// database, nothing server-only.

import { isLatinTypeable } from "@/lib/language";
import { inputAnswers } from "@/lib/grammar-marks";
import { spellingVariants } from "@/lib/spelling";
import type { QuizDirection } from "@/lib/definitions";

// How loosely a typed answer is read. Vocab answers are lenient: slashes
// separate alternatives ("they / them") and a bracketed note is optional
// ("you (plural)"). Grammar keeps both — they're part of the pattern
// ("You / We / They + are + adjective/noun"), so "noun" mustn't count.
export type AnswerLeniency = { vocab: boolean };

// The separate readings packed into one stored answer: a comma-separated
// list ("こんにちは, もしもし") or, for vocab, slash-separated alternatives.
// Any one of them on its own is a correct answer.
function answerReadings(stored: string, { vocab }: AnswerLeniency): string[] {
  return stored
    .split(vocab ? /[,/]/ : ",")
    .map((segment) => segment.trim())
    .filter((segment) => segment !== "");
}

// A bracketed note on a reading — "(plural)", or full-width "（に）".
const READING_NOTE = /\s*[(（][^()（）]*[)）]/g;

type TypedAnswerMatch = {
  correct: boolean;
  // The reading in full when the learner left its bracketed note off
  // ("you" for "you (plural)") — still correct, but worth showing them.
  fullAnswer: string | null;
};

// English contractions written out in full, so "She isn't" matches "She is
// not" (and "I'm" matches "I am") either way round. Irregular ones first,
// before the general "-n't". Only pronoun + 's is expanded — "Tom's" could
// be possessive — and 'd is left alone, being either "had" or "would".
const CONTRACTIONS: [RegExp, string][] = [
  [/\bcan't\b/g, "can not"],
  [/\bcannot\b/g, "can not"],
  [/\bwon't\b/g, "will not"],
  [/\bshan't\b/g, "shall not"],
  [/\b([a-z]+)n't\b/g, "$1 not"],
  [/\bi'm\b/g, "i am"],
  [/\b(you|we|they)'re\b/g, "$1 are"],
  [/\b(he|she|it|that|what|where|who|there|here)'s\b/g, "$1 is"],
  [/\b(i|you|we|they)'ve\b/g, "$1 have"],
  [/\b(i|you|he|she|it|we|they)'ll\b/g, "$1 will"],
];

// Lower-cased and trimmed, with the spacing around slashes and between
// words evened out — so "he/she/it" and "He / she / it" compare equal —
// curly apostrophes (as phone keyboards type them) made straight,
// contractions written out in full (see CONTRACTIONS), and an English
// verb's leading "to" dropped, so "eat" and "to eat" are the same answer
// whichever one the word stores.
export function normaliseAnswer(text: string): string {
  let normalised = text
    .trim()
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\s*\/\s*/g, "/")
    .replace(/\s+/g, " ")
    .replace(/^to (?=\S)/, "");
  for (const [pattern, expansion] of CONTRACTIONS) {
    normalised = normalised.replace(pattern, expansion);
  }
  return normalised;
}

// Whether `guess` (already normalised) is one reading, as-is or — for
// vocab — with its bracketed note taken off.
function matchReading(guess: string, readings: string[], leniency: AnswerLeniency): TypedAnswerMatch {
  if (readings.some((reading) => normaliseAnswer(reading) === guess)) {
    return { correct: true, fullAnswer: null };
  }

  if (leniency.vocab) {
    const noteless = readings.find((reading) => {
      const bare = reading.replace(READING_NOTE, "").trim();
      return bare !== "" && bare !== reading && normaliseAnswer(bare) === guess;
    });
    if (noteless) return { correct: true, fullAnswer: noteless };
  }

  return { correct: false, fullAnswer: null };
}

// Case-insensitive match against any one reading of the stored answer (see
// answerReadings), ignoring spacing around slashes, then — for vocab —
// against each reading with its bracketed note taken off. A vocab answer
// typed as several alternatives at once ("he/she/it" for "he / she / it",
// or just "she/he") is right when every part is. Shared by every
// typed-answer check.
export function matchTypedAnswer(typed: string, stored: string, leniency: AnswerLeniency): TypedAnswerMatch {
  const guess = normaliseAnswer(typed);
  const readings = answerReadings(stored, leniency);

  const single = matchReading(guess, readings, leniency);
  if (single.correct || !leniency.vocab || !guess.includes("/")) return single;

  const parts = guess.split("/");
  const allAccepted =
    parts.length > 1 &&
    parts.every((part) => part !== "" && matchReading(part.trim(), readings, leniency).correct);
  return { correct: allAccepted, fullAnswer: null };
}

// Every reading of the answer, when there's more than one — so a learner
// who typed "they" for "they / them" is told "them" would have been fine
// too. Empty for a single-reading answer.
export function alternativeReadings(stored: string, leniency: AnswerLeniency): string[] {
  const readings = answerReadings(stored, leniency);
  return readings.length > 1 ? readings : [];
}

// Jyutping typed with its syllables run together ("gam1go3sing1") split
// at each tone number ("gam1 go3 sing1"), so it compares equal to the
// stored, spaced reading. Only where the tone number is followed by
// another syllable — a lone "4" or "kei4" is left as it is.
export function spaceJyutpingSyllables(typed: string): string {
  return typed.replace(/([1-6])(?=[a-z])/gi, "$1 ");
}

// Jyutping with its tone digits taken out ("nei5 hou2" → "nei hou"), for
// telling a tone slip apart from a wrong word.
function withoutTones(jyutping: string): string {
  return jyutping.toLowerCase().replace(/[1-6]/g, "").replace(/\s+/g, " ").trim();
}

// Whether a wrong romanized answer has every syllable right and only the
// tones wrong (or missing) — see RETRY_XP.
function isToneMiss(typed: string, stored: string, leniency: AnswerLeniency): boolean {
  const guess = withoutTones(typed);
  return (
    guess !== "" &&
    answerReadings(stored, leniency).some((reading) => withoutTones(reading) === guess)
  );
}

// The fewest single-letter fixes — add, remove, change, or swap two
// neighbours — that turn one string into the other ("freind" → "friend"
// is 1). Optimal string alignment distance, which handles missing or extra
// letters, unlike comparing letter by letter.
function spellingDistance(a: string, b: string): number {
  const rows = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
      }
    }
  }
  return rows[a.length][b.length];
}

// Accents taken off ("élève" → "eleve", "cœur" → "coeur"), for telling a
// missing or wrong accent apart from a real misspelling.
function withoutAccents(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae");
}

// The accepted reading a wrong Latin-script answer was nearly spelt as, or
// null. "Nearly" means the same first letter and 1 slip for a 4-7 letter
// answer, up to 2 from 8 letters ("recieve", "beautful", "accomodation").
// Answers under 4 letters never count — one change there is usually a
// different word (cat / cut). A word whose only slip is its accents
// ("eleve" for "élève", "a" for "à") is a near miss at any length. Checked
// against each reading with its bracketed note off, since that's the part
// people type.
function nearMissReading(typed: string, stored: string, leniency: AnswerLeniency): string | null {
  const guess = normaliseAnswer(typed);
  if (!guess) return null;
  const guessWords = guess.split(" ");

  // A near miss is one misspelt word: same number of words, every word
  // but one exactly right, and that one close enough. So "She is nto"
  // counts for "She is not", but a different phrasing never does — that's
  // grammar, not spelling.
  for (const reading of answerReadings(stored, leniency)) {
    const answer = reading.replace(READING_NOTE, "").trim();
    const targetWords = normaliseAnswer(answer).split(" ");
    if (targetWords.length !== guessWords.length) continue;

    const differing = targetWords.flatMap((word, index) =>
      word === guessWords[index] ? [] : [[guessWords[index], word] as const],
    );
    if (differing.length === 0) continue;
    const accentOnly = differing.filter(([guessWord, word]) => withoutAccents(guessWord) === withoutAccents(word));
    const misspelt = differing.filter((pair) => !accentOnly.includes(pair));
    if (misspelt.length === 0) return answer;
    if (misspelt.length === 1 && isNearMissWord(...misspelt[0])) return answer;
  }
  return null;
}

// One word nearly spelt right: the same first letter, and 1 slip for a
// 4-7 letter word, up to 2 from 8 letters, not counting accents. Words
// under 4 letters never count (cat / cut).
function isNearMissWord(guess: string, target: string): boolean {
  [guess, target] = [withoutAccents(guess), withoutAccents(target)];
  if (target.length < 4 || guess[0] !== target[0]) return false;
  const distance = spellingDistance(guess, target);
  return distance > 0 && distance <= (target.length >= 8 ? 2 : 1);
}

// The accepted Jyutping reading a wrong romanized answer was nearly spelt
// as, or null: the same syllables bar one, and that one a single letter off
// — an extra, missing, changed or swapped letter ("gaam1" for "gam1"),
// whatever its tone. Tones are judged separately (see isToneMiss), so
// they're ignored here; the retry shows the right tones either way.
function jyutpingSpellingMiss(typed: string, stored: string, leniency: AnswerLeniency): string | null {
  const guess = withoutTones(typed).split(" ").filter(Boolean);
  if (guess.length === 0) return null;

  for (const reading of answerReadings(stored, leniency)) {
    const target = withoutTones(reading).split(" ").filter(Boolean);
    if (target.length !== guess.length) continue;

    const differing = target.flatMap((syllable, index) =>
      syllable === guess[index] ? [] : [[guess[index], syllable] as const],
    );
    if (differing.length === 1 && spellingDistance(...differing[0]) === 1) return reading;
  }
  return null;
}

// A typed answer that's nearly right isn't marked wrong straight away:
// the learner is shown the right answer and types it again. "tone" is a
// Cantonese answer with only its tones wrong; "spelling" is a small
// spelling slip — in an English or French answer (see nearMissReading), or one letter
// in one syllable of a Jyutping answer (see jyutpingSpellingMiss). Getting it on
// that second go counts as correct, for half the usual XP. "synonym" is
// one of the word's alternate answers (see synonymFor) — close, but not
// the word we're after — so the learner is asked for another word, with
// nothing recorded and no XP lost. "form" is the same for another form of
// the word ("going" when it's "went" — see otherFormFor). Those two can be
// tried as often as needed, and the full XP is earned on getting it.
// "variant" is the same for a grammar blank typed as one of the pattern's
// alternate answers that's another way of writing it ("when's" for "When
// is"); an alternate that's a different word ("as" for "because") is a
// "synonym".
//
// An empty answer is the learner pressing Skip (Check needs something
// typed): it's simply marked wrong, with no retry of any kind.
export type RetryReason = "tone" | "spelling" | "synonym" | "form" | "variant";
export const RETRY_XP = 0.5;

// Whether a wrong typed answer gets a second go, and why. Latin-script
// answers in the English and French courses (French or English typed in
// the French course), never Japanese being typed back.
export function retryFor(
  typed: string,
  stored: string,
  leniency: AnswerLeniency,
  targetLanguage: string,
  romanized: boolean,
): { reason: RetryReason; answer: string } | null {
  if (romanized && targetLanguage === "yue") {
    if (isToneMiss(typed, stored, leniency)) {
      return { reason: "tone", answer: stored.split(",")[0].trim() };
    }
    const answer = jyutpingSpellingMiss(typed, stored, leniency);
    if (answer) return { reason: "spelling", answer };
  }
  if ((targetLanguage === "en" || targetLanguage === "fr") && isLatinTypeable(stored)) {
    const answer = nearMissReading(typed, stored, leniency);
    if (answer) return { reason: "spelling", answer };
  }
  return null;
}

// A wrong typed answer that's one of the word's alternate answers (see
// WordAlternateAnswer) — it isn't accepted, but the learner is told
// they're nearly there and asked for another word. Comes back as a
// "synonym" retry with what they typed, so the note can show it; checked
// every time, so typing it again just asks again.
export function synonymFor(
  typed: string,
  alternates: { value: string }[],
  leniency: AnswerLeniency,
): { reason: RetryReason; answer: string } | null {
  if (alternates.length === 0) return null;
  const stored = alternates.map((alt) => alt.value).join(",");
  return matchTypedAnswer(typed, stored, leniency).correct
    ? { reason: "synonym", answer: typed.trim() }
    : null;
}

// A wrong typed answer that's another form of the same word — "going" or
// "goes" when the blank wants "went", or the term itself — comes back as a
// "form" retry with what they typed, like a synonym. `others` are the
// word's forms (and term) other than the one being asked for.
export function otherFormFor(
  typed: string,
  others: string[],
): { reason: RetryReason; answer: string } | null {
  const guess = normaliseAnswer(typed);
  if (!guess) return null;
  return others.some((value) => normaliseAnswer(value) === guess)
    ? { reason: "form", answer: typed.trim() }
    : null;
}


// ---------------------------------------------------------------------------
// What an answer is checked against, worked out once from the word on the
// server — by the action recording the answer, and by getReviewQueue,
// which sends it with each question so the review can grade in the
// browser and show the result straight away (the action still grades it
// again as it records it, from the same spec, so the two always agree).
//
// - "readings": a typed term, translation or romanization — any reading of
//   `accepted` counts (see matchTypedAnswer); near misses get a retry.
// - "exact": a form typed into a cloze ("went") — one of `variants`.
// - "blanks": a grammar example's "&&&" blanks, each typed in its own box.
// - "choice": a tapped multiple-choice option, one of `accepted`.
export type AnswerSpec =
  | {
      mode: "readings";
      accepted: string;
      correctAnswer: string;
      // The stored answer its other readings are listed from ("they / them").
      alternativesFrom: string;
      leniency: AnswerLeniency;
      alternates: string[];
      // Other forms of the word that earn a "form" retry — null where they
      // don't apply (a translation being typed).
      otherForms: string[] | null;
      retryAgainst: string;
      targetLanguage: string;
      romanized: boolean;
    }
  | {
      mode: "exact";
      variants: string[];
      correctAnswer: string;
      alternates: string[];
      synonymLeniency: AnswerLeniency;
      otherForms: string[];
      retryAgainst: string;
      targetLanguage: string;
    }
  | {
      mode: "blanks";
      answers: string[];
      // The pattern's alternate answers: a box (or all of them together)
      // typed as one is a "variant" retry rather than wrong.
      alternates?: string[];
    }
  | { mode: "choice"; accepted: string[]; correctAnswer: string };

export type GradeResult = {
  correct: boolean;
  // A near miss, synonym or other form: nothing's recorded yet, and the
  // learner types it again (see RetryReason).
  retry: { reason: RetryReason; answer: string } | null;
  correctAnswer: string;
  alternatives: string[];
  fullAnswer: string | null;
  correctAnswers?: string[];
  blanksCorrect?: boolean[];
};

const retried = (retry: { reason: RetryReason; answer: string }): GradeResult => ({
  correct: false,
  retry,
  correctAnswer: retry.answer,
  alternatives: [],
  fullAnswer: null,
});

// Grades `typed` (each box's text, for "blanks") against the spec. An empty
// answer is the learner skipping: wrong, with no retry. `isRetry` is a
// second go after a near miss, which never gets another.
const APOSTROPHE = /['’‘＇]/;

export function gradeAnswer(spec: AnswerSpec, typed: string | string[], isRetry = false): GradeResult {
  if (spec.mode === "blanks") {
    const boxes = Array.isArray(typed) ? typed : [typed];
    const blanksCorrect = spec.answers.map(
      (answer, index) => normaliseAnswer(boxes[index] ?? "") === normaliseAnswer(answer),
    );
    const correct = blanksCorrect.length > 0 && blanksCorrect.every(Boolean);
    // An alternate answer — typed across the boxes, or in one wrong box —
    // gets another go. Not for a skip (every box empty).
    const typedBoxes = boxes.map((box) => box.trim()).filter(Boolean);
    if (!correct && typedBoxes.length > 0 && spec.alternates?.length) {
      const alternates = spec.alternates.map(normaliseAnswer);
      // Each candidate with the answer it stands in for: all the boxes
      // together, or one wrong box on its own.
      const candidates: [string, string][] = [
        [typedBoxes.join(" "), spec.answers.join(" ")],
        ...spec.answers.flatMap((answer, index): [string, string][] =>
          blanksCorrect[index] ? [] : [[(boxes[index] ?? "").trim(), answer]],
        ),
      ];
      const match = candidates.find(([candidate]) => candidate && alternates.includes(normaliseAnswer(candidate)));
      if (match) {
        // An apostrophe on either side ("when's" for "When is", "isn't",
        // ’ for ') makes it another way of writing the same thing; anything
        // else ("as" for "because") is another word.
        const reason = APOSTROPHE.test(match[0]) || APOSTROPHE.test(match[1]) ? "variant" : "synonym";
        return retried({ reason, answer: match[0] });
      }
    }
    return {
      correct,
      retry: null,
      correctAnswer: spec.answers.join(" … "),
      correctAnswers: spec.answers,
      blanksCorrect,
      alternatives: [],
      fullAnswer: null,
    };
  }

  const text = Array.isArray(typed) ? typed.join(" ") : typed;
  if (spec.mode === "choice") {
    return {
      correct: spec.accepted.includes(text),
      retry: null,
      correctAnswer: spec.correctAnswer,
      alternatives: [],
      fullAnswer: null,
    };
  }

  const skipped = text.trim() === "";
  const alternates = (leniency: AnswerLeniency, answer: string) =>
    synonymFor(answer, spec.alternates.map((value) => ({ value })), leniency);

  if (spec.mode === "exact") {
    const correct = spec.variants.some((variant) => normaliseAnswer(text) === normaliseAnswer(variant));
    const retry = correct || skipped
      ? null
      : (alternates(spec.synonymLeniency, text) ??
        otherFormFor(text, spec.otherForms) ??
        (isRetry ? null : retryFor(text, spec.retryAgainst, { vocab: false }, spec.targetLanguage, false)));
    if (retry) return retried(retry);
    return { correct, retry: null, correctAnswer: spec.correctAnswer, alternatives: [], fullAnswer: null };
  }

  // Jyutping may come in with no spaces between syllables — the tone
  // numbers already mark where each one ends.
  const answer = spec.romanized ? spaceJyutpingSyllables(text) : text;
  const { correct, fullAnswer } = matchTypedAnswer(answer, spec.accepted, spec.leniency);
  const retry = correct || skipped
    ? null
    : (alternates(spec.leniency, answer) ??
      (spec.otherForms ? otherFormFor(answer, spec.otherForms) : null) ??
      (isRetry
        ? null
        : retryFor(answer, spec.retryAgainst, spec.leniency, spec.targetLanguage, spec.romanized)));
  if (retry) return retried(retry);
  return {
    correct,
    retry: null,
    correctAnswer: spec.correctAnswer,
    alternatives: alternativeReadings(spec.alternativesFrom, spec.leniency),
    fullAnswer,
  };
}

// The word as the specs need it: as stored (UK spelling — the learner's
// own spelling is worked out here), with its alternate answers and forms.
export type SpecWord = {
  term: string;
  usSpelling: string | null;
  translation: string;
  romanization: string | null;
  path: string;
  alternateAnswers: { value: string }[];
  forms: { id: string; value: string }[];
  targetLanguage: string;
};

// A typed term or translation (a "type-answer" question). A term that
// isn't Latin script is typed as its romanization (Jyutping), and the
// characters count too; a term in either spelling, UK or US, counts, the
// learner's own shown.
export function typedAnswerSpec(word: SpecWord, direction: QuizDirection, useUs: boolean): AnswerSpec {
  const romanized =
    direction === "translation-to-term" &&
    !isLatinTypeable(word.term) &&
    word.path === "vocab" &&
    Boolean(word.romanization);
  const termVariants = spellingVariants(word.term, word, useUs);
  const stored =
    direction === "term-to-translation" ? word.translation : romanized ? word.romanization! : termVariants[0];
  const accepted = [
    stored,
    ...(romanized ? [word.term] : []),
    ...(direction === "translation-to-term" && !romanized ? termVariants.slice(1) : []),
  ].join(",");
  return {
    mode: "readings",
    accepted,
    // A comma list shows just its first reading; slash alternatives
    // ("they / them") are shown whole, since they're one answer.
    correctAnswer: stored.split(",")[0].trim(),
    alternativesFrom: stored,
    leniency: { vocab: word.path === "vocab" },
    alternates: word.alternateAnswers.map((alt) => alt.value),
    // Another form ("went" for "go") only when the term itself is typed.
    otherForms: direction === "translation-to-term" && !romanized ? word.forms.map((form) => form.value) : null,
    retryAgainst: accepted,
    targetLanguage: word.targetLanguage,
    romanized,
  };
}

// A cloze whose blank is the word's own term (no form matched).
export function termClozeSpec(word: SpecWord, useUs: boolean): AnswerSpec {
  const variants = spellingVariants(word.term, word, useUs);
  return {
    mode: "readings",
    accepted: variants.join(","),
    correctAnswer: variants[0],
    alternativesFrom: variants[0],
    leniency: { vocab: word.path === "vocab" },
    alternates: word.alternateAnswers.map((alt) => alt.value),
    otherForms: word.forms.map((form) => form.value),
    retryAgainst: variants[0],
    targetLanguage: word.targetLanguage,
    romanized: false,
  };
}

// A cloze whose blank is one of the word's forms — typed, or picked from
// options (a "form-choice"). Null if the form isn't the word's.
export function formClozeSpec(word: SpecWord, formId: string, useUs: boolean): AnswerSpec | null {
  const form = word.forms.find((entry) => entry.id === formId);
  if (!form) return null;
  const variants = spellingVariants(form.value, word, useUs);
  return {
    mode: "exact",
    variants,
    correctAnswer: variants[0],
    alternates: word.alternateAnswers.map((alt) => alt.value),
    synonymLeniency: { vocab: word.path === "vocab" },
    otherForms: [word.term, ...word.forms.filter((other) => other.id !== formId).map((other) => other.value)],
    retryAgainst: variants[0],
    targetLanguage: word.targetLanguage,
  };
}

// A grammar example's "&&&" blanks, from its sentence in the language
// being learnt.
export function markedClozeSpec(target: string, alternates: string[] = []): AnswerSpec {
  return { mode: "blanks", answers: inputAnswers(target), alternates };
}

// A multiple-choice question: the term's options are in the learner's
// spelling, but either spelling of it is still the word.
export function choiceSpec(word: SpecWord, direction: QuizDirection, useUs: boolean): AnswerSpec {
  if (direction === "translation-to-term") {
    const termVariants = spellingVariants(word.term, word, useUs);
    return { mode: "choice", accepted: termVariants, correctAnswer: termVariants[0] };
  }
  return { mode: "choice", accepted: [word.translation], correctAnswer: word.translation };
}
