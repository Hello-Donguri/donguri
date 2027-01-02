"use client";

import { useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { Check, Plus, X } from "lucide-react";
import { toggleDeckActivation } from "@/lib/actions/vocab";
import { WordImage } from "@/components/ui/word-image";
import { useTranslations } from "@/components/i18n/locale-provider";
import type { LanguageDeckSummary } from "@/lib/definitions";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { HUES, hueVars } from "@/components/ui/hue";
import { DECK_BANDS, inBand, type DeckBand } from "@/components/vocab/deck-bands";

// The deck library's Explore tab: pick a difficulty — beginner,
// intermediate or advanced — see its core decks (the main ones for it),
// then the extra decks to explore more. A search looks across them all.

// The three difficulty bands (see DECK_BANDS), shared with the home page.
const BANDS = DECK_BANDS;
type Band = DeckBand;

// A deck is listed under each band its levels reach. NO_LEVEL is for decks
// not sorted into a level yet: they have no chip (only a search finds
// them), but with no bands at all they're what the tab shows.
const NO_LEVEL = "none";
type LevelKey = Band["key"] | typeof NO_LEVEL;

// Tile colours for decks without their own background colour — the app's
// soft tints, taken in turn by the deck's position so neighbours differ.
const TILE_TINTS = ["bg-matcha-soft", "bg-kin/20", "bg-sakura-soft", "bg-ai-soft"] as const;

function tileTint(deck: LanguageDeckSummary): string | undefined {
  return deck.bgColor ? undefined : TILE_TINTS[deck.position % TILE_TINTS.length];
}

function inLevel(deck: LanguageDeckSummary, level: LevelKey): boolean {
  if (level === NO_LEVEL) return deck.levels.length === 0;
  return inBand(deck.levels, BANDS.find((entry) => entry.key === level)!);
}

// The band a deck's card takes its hue and difficulty bars from: the one
// its easiest level is in (none for decks not given a level yet).
function deckBand(deck: LanguageDeckSummary): Band | undefined {
  const first = deck.levels[0];
  return first === undefined ? undefined : BANDS.find((band) => first >= band.min && first <= band.max);
}

// Cards for decks without a level take a neutral blue.
const NO_BAND_HUE = HUES.oceanBlue;

// What a deck teaches, for the Vocabulary / Grammar / Lessons switch. A
// deck with both shows under either; Lessons is the decks with published
// lessons.
const KINDS = ["all", "vocab", "grammar", "lessons"] as const;
type Kind = (typeof KINDS)[number];

function hasKind(deck: LanguageDeckSummary, kind: Kind): boolean {
  if (kind === "vocab") return deck.vocabCount > 0;
  if (kind === "grammar") return deck.grammarCount > 0;
  if (kind === "lessons") return deck.lessonCount > 0;
  return true;
}

function isComplete(deck: LanguageDeckSummary) {
  return deck.totalWords > 0 && deck.learntWords === deck.totalWords;
}

export function DeckExplore({
  slug,
  decks,
  activeSet,
  query,
  targetLanguage,
  onOpen,
}: {
  slug: string;
  decks: LanguageDeckSummary[];
  activeSet: Set<string>;
  query: string;
  targetLanguage: string;
  onOpen: (deck: LanguageDeckSummary) => void;
}) {
  const t = useTranslations();

  // A single level, as on the deck cards ("TOEIC 300", "Level 3").
  const levelLabel = (level: number) =>
    targetLanguage === "en" ? `TOEIC ${level * 100}` : t("deck_explore.level_n", "Level {{n}}", { n: level });
  // A level's span ("TOEIC 100–300", "Level 1–3").
  const spanLabel = (from: number, to: number) =>
    from === to ? levelLabel(from) : `${levelLabel(from)}–${targetLanguage === "en" ? to * 100 : to}`;
  const bandLabel = (level: LevelKey) => {
    switch (level) {
      case "beginner":
        return t("deck_explore.band_beginner", "Beginner");
      case "intermediate":
        return t("deck_explore.band_intermediate", "Intermediate");
      case "advanced":
        return t("deck_explore.band_advanced", "Advanced");
      default:
        return t("deck_explore.level_other", "Other");
    }
  };

  // Only the bands that have decks, easiest first. Decks not given a level
  // yet have no chip — a search, or My decks, still finds them.
  const levels: LevelKey[] = BANDS.filter((band) => decks.some((deck) => inLevel(deck, band.key))).map(
    (band) => band.key,
  );
  // Start on the first level that still has an unfinished core deck.
  const startLevel =
    levels.find((level) =>
      decks.some((deck) => inLevel(deck, level) && deck.tier === "core" && !isComplete(deck)),
    ) ?? levels[0] ?? NO_LEVEL;
  const [chosen, setChosen] = useState<LevelKey | undefined>(startLevel);
  const level = chosen !== undefined && levels.includes(chosen) ? chosen : startLevel;

  const search = query.trim().toLowerCase();
  // One level unless searching, which looks across them all. With only one
  // level (e.g. nothing sorted yet) there are no chips to choose from.
  const showChips = levels.length > 1 && !search;
  const [kind, setKind] = useState<Kind>("all");
  // Only offered when the course has both kinds of deck to choose between.
  // Lessons only once some deck has them.
  const kinds = KINDS.filter((key) => key !== "lessons" || decks.some((deck) => deck.lessonCount > 0));
  const showKinds =
    kinds.length > 3 || (decks.some((deck) => deck.vocabCount > 0) && decks.some((deck) => deck.grammarCount > 0));
  const shown = decks.filter(
    (deck) =>
      hasKind(deck, kind) &&
      (search ? deck.title.toLowerCase().includes(search) : level !== undefined && inLevel(deck, level)),
  );
  const kindLabel = (key: Kind) =>
    key === "vocab"
      ? t("deck_explore.kind_vocab", "Vocabulary")
      : key === "grammar"
        ? t("deck_explore.kind_grammar", "Grammar")
        : key === "lessons"
          ? t("deck_explore.kind_lessons", "Lessons")
          : t("deck_explore.kind_all", "All decks");
  const core = shown.filter((deck) => deck.tier === "core");
  const extra = shown.filter((deck) => deck.tier === "extra");

  if (decks.length === 0) {
    return <Text variant="body" tone="muted">{t("deck_list.no_decks", "No decks yet — check back soon.")}</Text>;
  }

  return (
    <div className="flex flex-col gap-6">
      {showChips && (
        <div
          role="tablist"
          aria-label={t("deck_explore.levels", "Levels")}
          className="grid auto-cols-fr grid-flow-col gap-1.5 sm:gap-3"
        >
          {levels.map((key) => {
            const band = BANDS.find((entry) => entry.key === key);
            const selected = key === level;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setChosen(key)}
                style={hueVars(band?.hue ?? "#8a8580")}
                className={cn(
                  "flex min-w-0 flex-col items-start gap-1.5 rounded-2xl px-2 py-2.5 text-left transition sm:px-4",
                  selected
                    ? "sticker -rotate-1"
                    : "border-2 border-(--sticker-line) bg-(--sticker-wash) text-sumi hover:-translate-y-0.5",
                )}
              >
                {/* Its difficulty: one bar lit for beginner, up to three. */}
                {band && (
                  <span aria-hidden className="flex items-end gap-0.5">
                    {[0, 1, 2].map((bar) => (
                      <span
                        key={bar}
                        style={{ height: `${6 + bar * 4}px` }}
                        className={cn(
                          "w-1.5 rounded-sm",
                          bar < band.bars
                            ? selected
                              ? "bg-white"
                              : "bg-(--sticker)"
                            : selected
                              ? "bg-white/35"
                              : "bg-(--sticker-line)",
                        )}
                      />
                    ))}
                  </span>
                )}
                <span className="max-w-full font-nunito text-xs leading-tight font-black sm:text-base">
                  {bandLabel(key)}
                </span>
                {band && (
                  <span
                    className={cn(
                      "text-[11px] leading-tight font-semibold sm:text-xs",
                      selected ? "text-white/85" : "text-sumi-soft",
                    )}
                  >
                    {spanLabel(band.min, band.max)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {showKinds && (
        <div
          role="radiogroup"
          aria-label={t("deck_explore.kinds", "Deck type")}
          style={hueVars(HUES.lavender)}
          className="-mt-2 flex w-full gap-1 self-start rounded-full border-2 border-(--sticker-line) bg-(--sticker-wash) p-1 sm:w-auto"
        >
          {kinds.map((key) => {
            const selected = key === kind;
            return (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setKind(key)}
                className={cn(
                  "min-w-0 flex-1 cursor-pointer rounded-full px-2 py-1.5 font-nunito text-sm font-extrabold whitespace-nowrap transition sm:flex-none sm:px-4",
                  selected
                    ? "sticker shadow-[1px_2px_0_0_var(--sticker-ink)]"
                    : "border-2 border-transparent text-(--sticker-ink) hover:bg-(--sticker-band)",
                )}
              >
                {kindLabel(key)}
              </button>
            );
          })}
        </div>
      )}

      <div className="border-t border-card-border" />

      {search && shown.length === 0 && (
        <Text variant="body" tone="muted">{t("deck_list.no_matches", "No decks match “{{query}}”.", { query })}</Text>
      )}

      {(core.length > 0 || (!search && extra.length === 0)) && (
        <section>
          <Text variant="h2" as="h3">
            {search
              ? t("deck_explore.core_heading", "Essential learning")
              : showChips
                ? t("deck_explore.core_heading_level", "{{level}} — Essential learning", { level: bandLabel(level) })
                : t("deck_explore.core_heading", "Essential learning")}
          </Text>
          <Text variant="small" className="mt-1">
            {showChips
              ? t("deck_explore.core_subtitle_level", "Core decks for this level.")
              : t("deck_explore.core_subtitle", "Core decks to build on.")}
          </Text>
          {core.length === 0 ? (
            <Text variant="small" className="mt-3 rounded-2xl border border-dashed border-card-border p-4">
              {kind === "all"
                ? t("deck_explore.no_core", "No core decks at this level yet.")
                : t("deck_explore.no_core_kind", "No {{kind}} decks at this level yet.", {
                    kind: kindLabel(kind).toLowerCase(),
                  })}
            </Text>
          ) : (
            deckGrid(core)
          )}
        </section>
      )}

      {extra.length > 0 && (
        <section>
          <Text variant="h2" as="h3">{t("deck_explore.extra_heading", "Explore more")}</Text>
          <Text variant="small" className="mt-1">
            {t("deck_explore.extra_subtitle", "Optional decks to expand your vocabulary.")}
          </Text>
          {deckGrid(extra)}
        </section>
      )}
    </div>
  );

  // A plain function, not a component, so the cards keep their state when
  // the page re-renders.
  function deckGrid(list: LanguageDeckSummary[]) {
    return (
      <ul className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
        {list.map((deck) => (
          <li key={deck.id}>
            <LibraryDeckCard
              slug={slug}
              deck={deck}
              isActive={activeSet.has(deck.id)}
              levels={levelsText(deck)}
              band={deckBand(deck)}
              onOpen={() => onOpen(deck)}
            />
          </li>
        ))}
      </ul>
    );
  }

  // One level, or the span a deck's levels cover ("TOEIC 100–300").
  function levelsText(deck: LanguageDeckSummary): string | null {
    const { levels } = deck;
    if (levels.length === 0) return null;
    return spanLabel(levels[0], levels[levels.length - 1]);
  }
}

// The deck's cover on its own colour (or a soft tint), or its first letter.
export function DeckTile({ deck, className, imageClassName }: { deck: LanguageDeckSummary; className: string; imageClassName: string }) {
  return (
    <div
      className={cn("flex shrink-0 items-center justify-center overflow-hidden", tileTint(deck), className)}
      style={deck.bgColor ? { backgroundColor: deck.bgColor } : undefined}
    >
      {deck.coverImage ? (
        <WordImage src={deck.coverImage} alt="" className={imageClassName} />
      ) : (
        <span className="font-nunito text-4xl font-bold text-sumi/70">{deck.title.charAt(0)}</span>
      )}
    </div>
  );
}

// One deck in the library: its picture on its tint, what kind of deck it is
// and its levels, what's in it, how far through it the learner is (once
// they've started), and the one thing to do next — add it to the word list,
// or get learning.
function LibraryDeckCard({
  slug,
  deck,
  isActive,
  levels,
  band,
  onOpen,
}: {
  slug: string;
  deck: LanguageDeckSummary;
  isActive: boolean;
  levels: string | null;
  band: Band | undefined;
  onOpen: () => void;
}) {
  const t = useTranslations();
  const [pending, startTransition] = useTransition();
  const [active, setActive] = useOptimistic(isActive);
  const complete = isComplete(deck);
  const percent = deck.totalWords > 0 ? Math.round((deck.learntWords / deck.totalWords) * 100) : 0;

  const kind =
    deck.tier === "extra" ? t("deck_card.optional_deck", "Optional deck") : t("deck_card.core_deck", "Core deck");
  const contents = [
    deck.vocabCount > 0 &&
      (deck.grammarCount > 0
        ? t("deck_card.words", "{{n}} words", { n: deck.vocabCount })
        : t("deck_card.vocab_words", "{{n}} vocabulary words", { n: deck.vocabCount })),
    deck.grammarCount > 0 && t("deck_card.grammar_points", "{{n}} grammar points", { n: deck.grammarCount }),
    deck.lessonCount > 0 &&
      (deck.lessonCount === 1
        ? t("deck_card.lesson_one", "1 lesson")
        : t("deck_card.lessons", "{{n}} lessons", { n: deck.lessonCount })),
  ].filter(Boolean);

  const add = () =>
    startTransition(async () => {
      setActive(true);
      try {
        await toggleDeckActivation(slug, deck.id, true);
      } catch (error) {
        console.error("Failed to update word list:", error);
      }
    });

  const remove = () =>
    startTransition(async () => {
      setActive(false);
      try {
        await toggleDeckActivation(slug, deck.id, false);
      } catch (error) {
        console.error("Failed to update word list:", error);
      }
    });

  return (
    // A sticker card in its band's hue. On a phone, a compact row — a small
    // cover beside the title — so a level's decks show several to a screen.
    <article
      style={hueVars(band?.hue ?? NO_BAND_HUE)}
      className="group/card flex h-full flex-col rounded-4xl border-2 border-(--sticker-line) bg-raised p-3 shadow-[3px_4px_0_0_var(--sticker-line)] transition hover:-translate-y-0.5 hover:shadow-[4px_6px_0_0_var(--sticker-line)] max-sm:rounded-3xl"
    >
      <button type="button" onClick={onOpen} className="cursor-pointer text-left max-sm:flex max-sm:items-center max-sm:gap-3">
        {/* The cover, stuck on its tint at a tilt; it straightens on hover. */}
        <span
          className="flex h-36 w-full shrink-0 items-center justify-center rounded-3xl bg-(--sticker-band) max-sm:h-16 max-sm:w-16 max-sm:rounded-2xl"
          style={deck.bgColor ? { backgroundColor: deck.bgColor } : undefined}
        >
          <span className="flex h-26 w-26 -rotate-3 items-center justify-center overflow-hidden rounded-2xl border-2 border-(--sticker-line-strong) bg-white shadow-[2px_3px_0_0_var(--sticker-line-strong)] transition-transform duration-300 group-hover/card:rotate-0 group-hover/card:scale-105 max-sm:h-12 max-sm:w-12 max-sm:rounded-xl max-sm:border-[1.5px] max-sm:shadow-[1px_2px_0_0_var(--sticker-line-strong)]">
            {deck.coverImage ? (
              <WordImage src={deck.coverImage} alt="" className="h-full w-full object-contain" />
            ) : (
              <span className="font-nunito text-4xl font-black text-(--sticker-ink) max-sm:text-xl">{deck.title.charAt(0)}</span>
            )}
          </span>
        </span>
        <span className="block min-w-0 px-1 max-sm:flex-1 max-sm:px-0">
          <span className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 max-sm:mt-0">
            {levels && (
              <span className="sticker inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-nunito text-xs font-extrabold max-sm:px-2 max-sm:text-[11px]">
                {band && (
                  <span aria-hidden className="flex items-end gap-0.5">
                    {[0, 1, 2].map((bar) => (
                      <span
                        key={bar}
                        style={{ height: `${5 + bar * 3}px` }}
                        className={cn("w-1 rounded-sm", bar < band.bars ? "bg-white" : "bg-white/35")}
                      />
                    ))}
                  </span>
                )}
                {levels}
              </span>
            )}
            <span className="text-xs font-bold uppercase tracking-wide text-(--sticker-ink) max-sm:text-[11px]">{kind}</span>
          </span>
          <span className="mt-1.5 block font-nunito text-xl font-black leading-snug text-sumi group-hover/card:underline max-sm:mt-1 max-sm:text-base">
            {deck.title}
          </span>
        </span>
      </button>
      {contents.length > 0 && <Text variant="small" className="mt-0.5 px-1 max-sm:px-0">{contents.join(" · ")}</Text>}

      {deck.learntWords > 0 ? (
        <>
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            aria-label={t("deck_list.words_learnt_aria", "{{title}} words learnt", { title: deck.title })}
            className="mx-1 mt-3 h-3 overflow-hidden rounded-full border-2 border-(--sticker-line) bg-(--sticker-wash) max-sm:mx-0"
          >
            <div className="h-full rounded-full bg-(--sticker) transition-[width]" style={{ width: `${percent}%` }} />
          </div>
          <Text variant="small" className="mt-1.5 px-1 font-semibold text-(--sticker-ink) max-sm:px-0">
            {t("deck_card.percent_complete", "{{n}}% complete", { n: percent })}
          </Text>
        </>
      ) : (
        deck.subheading && <Text variant="small" className="mt-1 px-1 max-sm:px-0">{deck.subheading}</Text>
      )}

      <div className="mt-auto pt-4 max-sm:pt-2.5">
        {complete ? (
          <button
            type="button"
            onClick={onOpen}
            className={buttonVariants({ variant: "secondary", fullWidth: true })}
          >
            <Check className="h-4 w-4 text-(--sticker)" aria-hidden="true" />
            {t("deck_list.completed", "Completed")}
          </button>
        ) : active ? (
          // Learning is the main thing, full width; taking the deck off
          // the word list is a quiet text button under it.
          <div className="flex flex-col items-center gap-1">
            <Link
              href={`/dashboard/courses/${slug}/learn`}
              className={buttonVariants({ fullWidth: true })}
            >
              {deck.learntWords > 0
                ? t("deck_card.continue_learning", "Continue learning")
                : t("deck_card.start_learning", "Start learning")}
            </Link>
            <button
              type="button"
              onClick={remove}
              disabled={pending}
              aria-label={t("deck_list.remove_from_word_list", "Remove {{title}} from my word list", {
                title: deck.title,
              })}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-semibold text-sumi-soft transition hover:bg-shu/10 hover:text-shu-dark disabled:cursor-wait"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              {t("deck_list.remove_short", "Remove from my word list")}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={add}
            disabled={pending}
            aria-label={t("deck_list.add_deck_to_word_list", "Add {{title}} to my word list", { title: deck.title })}
            className={cn(buttonVariants({ variant: "secondary", fullWidth: true }), "disabled:cursor-wait")}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t("deck_card.add_to_word_list", "Add to word list")}
          </button>
        )}
      </div>
    </article>
  );
}
