"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { DeckList, isComplete } from "@/components/vocab/deck-list";
import { WordImage } from "@/components/ui/word-image";
import { useTranslations } from "@/components/i18n/locale-provider";
import type { LanguageDeckSummary } from "@/lib/definitions";
import { getContrastTextClass } from "@/lib/utils";
import { deckLevelLabel } from "@/lib/options";
import { ArrowRight, Layers, X } from "lucide-react";
import { HUES, hueVars } from "@/components/ui/hue";
import { PANEL_CLASS, SectionHeading } from "@/components/ui/page-heading";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

// Lets other parts of the page (e.g. the Learn card once the active decks
// run dry) open the Find a deck dialog without lifting its state up.
const OPEN_EVENT = "find-deck:open";

// How long the closing fade takes — matches .find-deck-dialog[data-closing]
// in globals.css.
const CLOSE_MS = 150;

export function openFindDeck() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

export function BrowseDecksTrigger({
  className,
  style,
  children,
}: {
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={openFindDeck}
      className={className}
      style={style}
    >
      {children}
    </button>
  );
}

type FindDeckModalProps = {
  slug: string;
  decks: LanguageDeckSummary[];
  activeDeckIds: string[];
  targetLanguage: string;
};

export function FindDeckModal({
  slug,
  decks,
  activeDeckIds,
  targetLanguage,
}: FindDeckModalProps) {
  const t = useTranslations();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const activeSet = new Set(activeDeckIds);
  // Finished decks live in the modal's "Completed" tab instead.
  const activeDecks = decks.filter(
    (deck) => activeSet.has(deck.id) && !isComplete(deck),
  );

  // The native <dialog> gives us focus trapping and Escape handling. Its
  // fade in and out are CSS animations (.find-deck-dialog in globals.css),
  // not script-driven, so it can never be left shown but invisible.
  const openDialog = () => {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    delete dialog.dataset.closing;
    dialog.showModal();
  };

  const closeDialog = async () => {
    const dialog = dialogRef.current;
    if (!dialog?.open) return;
    dialog.dataset.closing = "";
    await new Promise((resolve) => setTimeout(resolve, CLOSE_MS));
    dialog.close();
    delete dialog.dataset.closing;
  };

  const onOpenEvent = useEffectEvent(openDialog);

  useEffect(() => {
    const open = () => onOpenEvent();
    window.addEventListener(OPEN_EVENT, open);
    return () => window.removeEventListener(OPEN_EVENT, open);
  }, []);

  const closeOnBackdropClick = (event: React.MouseEvent<HTMLDialogElement>) => {
    const rect = dialogRef.current?.getBoundingClientRect();
    if (!rect) return;
    const inDialog =
      rect.top <= event.clientY &&
      event.clientY <= rect.top + rect.height &&
      rect.left <= event.clientX &&
      event.clientX <= rect.left + rect.width;
    if (!inDialog) {
      closeDialog();
    }
  };

  return (
    <>
      <section
        data-tour="decks"
        className={`flex flex-col gap-4 p-4 sm:p-5 ${PANEL_CLASS}`}
      >
        <SectionHeading icon={Layers} hue={HUES.jadeGreen} className="w-full">
          {t("find_deck.your_learning_decks", "Your learning decks")}
        </SectionHeading>

        <LevelFinder decks={decks} targetLanguage={targetLanguage} onOpen={openDialog} />

        <div className="flex w-full flex-1 flex-col gap-3">
          <Text variant="title" as="h3" className="font-nunito font-black">
            {t("find_deck.active_heading", "Active decks")}
          </Text>
          {activeDecks.length > 0 ? (
            <div className="flex w-full flex-col gap-4">
              {activeDecks.map((deck) => (
                <DeckCard key={deck.id} deck={deck} />
              ))}
            </div>
          ) : (
            <div className="flex min-h-28 items-center justify-center rounded-3xl border-2 border-dashed border-card-border bg-washi px-6 text-center">
              <Text variant="small" className="max-w-xs">
                {t(
                  "find_deck.no_active",
                  "No decks active yet — explore the difficulty levels to pick one.",
                )}
              </Text>
            </div>
          )}
        </div>
      </section>

      <dialog
        ref={dialogRef}
        onClick={closeOnBackdropClick}
        onCancel={(event) => {
          // Escape: run the exit animation instead of closing instantly.
          event.preventDefault();
          closeDialog();
        }}
        className="find-deck-dialog m-auto h-[85vh] w-[calc(100%_-_2rem)] max-w-2xl rounded-3xl border border-card-border bg-washi p-0 shadow-2xl backdrop:bg-sumi/40 backdrop:backdrop-blur-[2px]"
      >
        {/* Fixed height, not max-height, so switching between the Explore
            and Browse tabs doesn't resize the dialog around a shorter list. */}
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between px-6 pb-2 pt-6">
            <Text variant="h1" as="h2" className="font-bold">
              {t("find_deck.library_title", "Deck library")}
            </Text>
            <button
              type="button"
              onClick={closeDialog}
              aria-label={t("common.close", "Close")}
              className="flex h-9 w-9 items-center justify-center rounded-full text-sumi-soft transition hover:bg-sumi/5 hover:text-sumi"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto overflow-x-hidden px-6 pb-6 pt-2">
            <DeckList
              slug={slug}
              decks={decks}
              activeDeckIds={activeDeckIds}
              targetLanguage={targetLanguage}
            />
          </div>
        </div>
      </dialog>
    </>
  );
}

// Where to change difficulty: a panel that reads as a level picker —
// steps rising from easy to hard, the course's range ("TOEIC 100–900"),
// and a big button into the deck library's Explore tab, which is sorted
// by level. Feedback was that a plain "Browse decks" didn't say this.
function LevelFinder({
  decks,
  targetLanguage,
  onOpen,
}: {
  decks: LanguageDeckSummary[];
  targetLanguage: string;
  onOpen: () => void;
}) {
  const t = useTranslations();
  const levels = decks.flatMap((deck) => deck.levels);
  const lowest = levels.length > 0 ? Math.min(...levels) : null;
  const highest = levels.length > 0 ? Math.max(...levels) : null;
  const range =
    lowest === null || highest === null
      ? null
      : lowest === highest
        ? deckLevelLabel(lowest, targetLanguage)
        : `${deckLevelLabel(lowest, targetLanguage)}–${targetLanguage === "en" ? highest * 100 : highest}`;
  // The steps, coloured easy to hard.
  const steps = [HUES.jadeGreen, HUES.oceanBlue, HUES.goldenOchre, HUES.tangerine, HUES.raspberry];

  return (
    <div
      style={hueVars(HUES.jadeGreen)}
      className="flex flex-col gap-3.5 rounded-3xl border-2 border-(--sticker-line) bg-(--sticker-wash) p-4"
    >
      <div className="flex items-end gap-3">
        <div className="min-w-0 flex-1">
          <Text variant="title" as="h3" className="font-nunito font-black text-(--sticker-ink) dark:text-(--sticker)">
            {targetLanguage === "en"
              ? t("find_deck.level_title_en", "Find decks for your English level")
              : t("find_deck.level_title", "Find decks for your level")}
          </Text>
          <Text variant="small" className="mt-0.5">
            {t("find_deck.level_range_start", "Beginner through to advanced")}
            {range && ` · ${range}`}
          </Text>
        </div>
        {/* Easy to hard, like a difficulty meter. */}
        <span aria-hidden className="flex shrink-0 items-end gap-1">
          {steps.map((hue, index) => (
            <span
              key={hue}
              style={{ ...hueVars(hue), height: `${10 + index * 6}px` }}
              className="sticker w-2.5 rounded-sm"
            />
          ))}
        </span>
      </div>
      <button
        type="button"
        onClick={onOpen}
        className="sticker group flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-4 py-3 font-nunito text-base font-black transition hover:-translate-y-0.5"
      >
        {t("find_deck.explore_levels", "Explore difficulty levels")}
        <ArrowRight aria-hidden className="h-4 w-4 transition-transform group-hover:translate-x-0.5" strokeWidth={2.5} />
      </button>
    </div>
  );
}

function DeckCard({ deck }: { deck: LanguageDeckSummary }) {
  const t = useTranslations();
  const hasVocab = deck.vocabCount > 0;
  const hasGrammar = deck.grammarCount > 0;
  const badgeLabel =
    hasVocab && hasGrammar
      ? t("course_home.mixed", "Mixed")
      : hasGrammar
        ? t("course_home.grammar", "Grammar")
        : t("course_home.vocabulary", "Vocabulary");
  const learntPercent =
    deck.totalWords > 0
      ? Math.round((deck.learntWords / deck.totalWords) * 100)
      : 0;

  const hasBg = Boolean(deck.bgColor);
  // A sticker in the deck's own colour: solid, with a darker rim and hard
  // offset shadow, like the chosen level on the home page's deck picker.
  // Decks without a colour get a green wash instead, like the dashboard's
  // other sticker cards.
  const sticker = hueVars(deck.bgColor ?? HUES.jadeGreen);
  const textClass = hasBg ? getContrastTextClass(deck.bgColor) : "text-sumi";
  const isLightText = textClass === "text-ink-on-dark";
  const trackClass = hasBg
    ? isLightText
      ? "border-white/20 bg-white/20"
      : "border-sumi/15 bg-sumi/10"
    : "border-sumi/15 bg-washi";
  const mutedTextClass = hasBg ? `${textClass} opacity-80` : "text-sumi-soft";
  const badgeStyle = deck.primaryColor
    ? { backgroundColor: deck.primaryColor }
    : undefined;
  const badgeClasses = deck.primaryColor
    ? getContrastTextClass(deck.primaryColor)
    : hasVocab && hasGrammar
      ? "bg-sakura-soft text-sakura-dark"
      : hasGrammar
        ? "bg-matcha-soft text-matcha-dark"
        : "bg-ai-soft text-ai-dark";

  return (
    <div
      className={cn(
        "group/card relative flex w-full flex-col gap-4 overflow-hidden rounded-3xl border-2 p-5 text-left transition duration-300 hover:-translate-y-1",
        hasBg
          ? "border-(--sticker-ink) bg-(--sticker) shadow-[3px_4px_0_0_var(--sticker-ink)]"
          : "border-(--sticker-line) bg-(--sticker-wash) shadow-[3px_4px_0_0_var(--sticker-line)] hover:border-(--sticker-line-strong) hover:shadow-[4px_6px_0_0_var(--sticker-line-strong)]",
      )}
      style={sticker}
    >
      <div className="flex items-start gap-3.5">
        <div className="shrink-0">
          <div className="h-20 w-20 -rotate-3 overflow-hidden rounded-2xl border-2 border-(--sticker-ink) bg-neutral-soft shadow-[2px_3px_0_0_var(--sticker-ink)] transition-transform group-hover/card:rotate-0">
            {deck.coverImage ? (
              <WordImage
                src={deck.coverImage}
                alt=""
                className="h-full w-full object-cover transition-transform duration-300 group-hover/card:scale-105"
              />
            ) : (
              <span
                className={`flex h-full w-full items-center justify-center font-nunito text-2xl font-bold ${badgeClasses}`}
                style={badgeStyle}
              >
                {deck.title.charAt(0)}
              </span>
            )}
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex w-full flex-wrap items-center gap-1.5">
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.1em] ${badgeClasses}`}
              style={badgeStyle}
            >
              {badgeLabel}
            </span>

            {deck.tags.map((tag) => (
              <span
                key={tag}
                className={`shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.06em] ${textClass} ${trackClass}`}
              >
                {tag}
              </span>
            ))}
          </div>

          <Text variant="h3" className={cn("mt-1.5 leading-snug", textClass)}>
            {deck.title}
          </Text>

          {deck.description && (
            <Text
              variant="small"
              className={cn("mt-1 line-clamp-2 leading-snug", mutedTextClass)}
            >
              {deck.description}
            </Text>
          )}
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between gap-3">
          <Text variant="caption" className={cn("font-semibold", mutedTextClass)}>
            {t("deck_list.words_learnt", "{{learnt}} / {{total}} words learnt", {
              learnt: deck.learntWords,
              total: deck.totalWords,
            })}
          </Text>
          <span className={`text-xs font-bold ${textClass}`}>
            {learntPercent}%
          </span>
        </div>
        <div
          className={`mt-2 h-2.5 w-full overflow-hidden rounded-full border ${trackClass}`}
        >
          <div
            className={cn(
              "h-full rounded-full transition-[width]",
              hasBg ? (isLightText ? "bg-white" : "bg-sumi") : "bg-(--sticker)",
            )}
            style={{ width: `${learntPercent}%` }}
          />
        </div>
      </div>

    </div>
  );
}
