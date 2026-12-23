import { hasGrammarMarks, plainTerm } from "@/lib/grammar-marks";

// A grammar pattern's term split into the chart the lesson draws (see
// PatternChart): "&&&I&&& + &&&am&&& + $$[形容詞]$$" → three slots joined
// by "+", each slot's alternatives ("&&&he&&& / &&&she&&& / $$[単数の人]$$")
// stacked. Marked like the example sentences:
//
//   &&&am&&&      "key" — what the pattern itself says: a solid green box
//   $$[形容詞]$$  "slot" — what the learner fills in: a dashed grey box
//   anything else "plain" — no box
//
// A whole slot can be wrapped at once ("$$noun / verb$$"). A term with no
// marks at all (written before them) falls back to guessing: words from
// PLACEHOLDER_WORDS are slots, the rest key parts.

export type PatternPartKind = "key" | "slot" | "plain";
export type PatternAlternative = { text: string; kind: PatternPartKind };
export type PatternSlot = { alternatives: PatternAlternative[] };
export type GrammarPattern = { slots: PatternSlot[]; ending: string };

// The words in an unmarked pattern that stand for something the learner
// fills in ("noun", "base verb", "X") rather than words they actually say.
const PLACEHOLDER_WORDS = new Set([
  "noun",
  "verb",
  "adjective",
  "adverb",
  "subject",
  "object",
  "number",
  "classifier",
  "base",
  "singular",
  "plural",
  "x",
  "y",
]);

// A whole slot wrapped in one pair of marks, with none inside.
const WHOLE_KEY = /^&&&((?:(?!&&&).)+)&&&$/;
const WHOLE_SLOT = /^\$\$([^$]+)\$\$$/;

function markedKind(text: string): PatternPartKind {
  if (/&&&[^&]+?&&&/.test(text)) return "key";
  if (/\$\$[^$]+?\$\$/.test(text)) return "slot";
  return "plain";
}

// Whether an unmarked alternative is nothing but placeholder words — "X 想"
// still has 想 to say, so it's a key part.
function guessedKind(text: string): PatternPartKind {
  let sawPlaceholder = false;
  const rest = text.toLowerCase().replace(/[a-z]+/g, (word) => {
    if (!PLACEHOLDER_WORDS.has(word)) return word;
    sawPlaceholder = true;
    return "";
  });
  return sawPlaceholder && rest.replace(/[\s-]/g, "") === "" ? "slot" : "key";
}

// Only for patterns built with " + " — anything else ("X 係 Y") stays as
// plain text. A trailing "...?" (question patterns) comes back as `ending`
// to show after the last slot.
export function parsePattern(term: string): GrammarPattern | null {
  if (!term.includes(" + ")) return null;

  let body = term.trim();
  let ending = "";
  if (body.endsWith("?")) {
    ending = "?";
    body = body.slice(0, -1);
  }
  body = body.replace(/\.{3}$/, "").trim();
  const marked = hasGrammarMarks(body);

  const slots = body.split(/\s+\+\s+/).map((raw): PatternSlot => {
    const slot = raw.trim();
    const wholeKey = slot.match(WHOLE_KEY);
    const wholeSlot = slot.match(WHOLE_SLOT);
    const whole = wholeKey ?? wholeSlot;
    const parts = (whole ? whole[1] : slot).split(/\s*\/\s*/).filter(Boolean);
    return {
      alternatives: parts.map((part) => ({
        text: plainTerm(part).trim(),
        kind: wholeKey ? "key" : wholeSlot ? "slot" : marked ? markedKind(part) : guessedKind(part),
      })),
    };
  });

  return slots.length > 1 ? { slots, ending } : null;
}
