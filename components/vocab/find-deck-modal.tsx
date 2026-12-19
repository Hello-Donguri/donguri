"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { DeckList, isComplete } from "@/components/vocab/deck-list";
import { WordImage } from "@/components/ui/word-image";
import { useTranslations } from "@/components/i18n/locale-provider";
import type { LanguageDeckSummary } from "@/lib/definitions";
import { getContrastTextClass } from "@/lib/utils";
import { ArrowRight, X } from "lucide-react";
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
        className="flex flex-col gap-4 rounded-3xl border border-card-border bg-washi-soft p-4 sm:p-5"
      >
        <div className="flex w-full items-center justify-between gap-3">
          <Text variant="section">
            {t("find_deck.your_active_decks", "Your active decks")}
          </Text>
          <button
            type="button"
            onClick={openDialog}
            className="group flex shrink-0 items-center gap-2 rounded-full bg-ai-soft px-3 py-2 text-sm font-semibold text-ai-dark shadow-sm transition hover:bg-ai/20"
          >
            {t("find_deck.browse", "Browse decks")}
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-ai/15 transition-transform group-hover:translate-x-0.5">
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </button>
        </div>

        <div className="flex w-full flex-1 flex-col gap-4">
          {activeDecks.length > 0 ? (
            <div className="flex w-full flex-col gap-4">
              {activeDecks.map((deck) => (
                <DeckCard key={deck.id} deck={deck} />
              ))}
            </div>
          ) : (
            <div className="flex min-h-28 items-center justify-center rounded-2xl border border-dashed border-card-border bg-washi px-6 text-center shadow-sm">
              <Text variant="small" className="max-w-xs">
                {t(
                  "find_deck.no_active",
                  "No decks active yet — browse decks to activate one.",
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
      className={`group/card relative flex w-full flex-col gap-4 overflow-hidden rounded-2xl border p-5 text-left shadow-sm transition duration-300 hover:-translate-y-0.5 hover:shadow-md ${
        hasBg ? "border-transparent" : "border-card-border bg-washi"
      }`}
      style={deck.bgColor ? { backgroundColor: deck.bgColor } : undefined}
    >
      <div className="flex items-start gap-3.5">
        <div className="shrink-0">
          <div className="h-20 w-20 overflow-hidden rounded-xl border border-white/20 bg-neutral-soft shadow-sm">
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
          className={`mt-2 h-2 w-full overflow-hidden rounded-full border ${trackClass}`}
        >
          <div
            className="h-full rounded-full bg-ai transition-[width]"
            style={{ width: `${learntPercent}%` }}
          />
        </div>
      </div>

    </div>
  );
}
