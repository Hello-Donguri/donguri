"use client";

import { useOptimistic, useRef, useState, useTransition } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { restartDeck, toggleDeckActivation } from "@/lib/actions/vocab";
import { devResetDeck } from "@/lib/actions/dev";
import { useDevMode } from "@/components/dashboard/dev-mode-context";
import { DeckPreview } from "@/components/vocab/deck-preview";
import { Button } from "@/components/ui/button";
import { useTranslations } from "@/components/i18n/locale-provider";
import type { LanguageDeckSummary } from "@/lib/definitions";
import { Check, ExternalLink, Link2, Plus, RotateCcw, Search, X } from "lucide-react";
import { DeckExplore } from "@/components/vocab/deck-explore";
import { DeckMine, myDecks } from "@/components/vocab/deck-mine";

type DeckListProps = {
  slug: string;
  decks: LanguageDeckSummary[];
  activeDeckIds: string[];
  targetLanguage: string;
};

type TabKey = "explore" | "mine";

const slideVariants = {
  enter: (direction: number) => ({ x: direction > 0 ? 24 : -24, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (direction: number) => ({ x: direction > 0 ? -24 : 24, opacity: 0 }),
};

// Every word in the deck has been learnt.
export function isComplete(deck: LanguageDeckSummary) {
  return deck.totalWords > 0 && deck.learntWords === deck.totalWords;
}

// The deck library's two tabs: Explore (every deck, by level, to find new
// ones — see DeckExplore) and My decks (the learner's own, with their
// progress — see DeckMine). Active decks feed the Learn and Test pools;
// more than one can be active.
export function DeckList({ slug, decks, activeDeckIds, targetLanguage }: DeckListProps) {
  const t = useTranslations();
  const [query, setQuery] = useState("");
  const [activeTab, setActiveTab] = useState<TabKey>("explore");
  const [direction, setDirection] = useState(0);
  const [previewDeck, setPreviewDeck] = useState<LanguageDeckSummary | null>(null);
  const previewRef = useRef<HTMLDialogElement>(null);
  const activeSet = new Set(activeDeckIds);

  function switchTo(tab: TabKey) {
    if (tab === activeTab) return;
    setDirection(tab === "mine" ? 1 : -1);
    setActiveTab(tab);
  }

  const openPreview = (deck: LanguageDeckSummary) => {
    setPreviewDeck(deck);
    previewRef.current?.showModal();
  };

  const tabs: { key: TabKey; label: string; count?: number }[] = [
    { key: "explore", label: t("deck_list.tab_explore", "Explore") },
    { key: "mine", label: t("deck_list.tab_mine", "My decks"), count: myDecks(decks, activeSet).length },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-1">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => switchTo(tab.key)}
            className={`relative rounded-full px-5 py-2 text-base font-medium transition-colors ${
              activeTab === tab.key ? "text-sumi" : "text-sumi-soft hover:text-sumi"
            }`}
          >
            {activeTab === tab.key && (
              <motion.span
                layoutId="deck-list-tab-pill"
                className="absolute inset-0 rounded-full bg-neutral-soft"
                transition={{ type: "spring", stiffness: 400, damping: 32 }}
              />
            )}
            <span className="relative">
              {tab.label}
              {tab.count !== undefined && <span className="opacity-70"> · {tab.count}</span>}
            </span>
          </button>
        ))}
      </div>

      {activeTab === "explore" ? (
        <div className="relative">
          <label htmlFor="deck-search" className="sr-only">
            {t("deck_list.search_label", "Search decks")}
          </label>
          <Search
            className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-sumi-soft"
            aria-hidden="true"
          />
          <input
            id="deck-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("deck_list.search_placeholder", "Search decks…")}
            className="h-12 w-full rounded-2xl border border-card-border bg-washi pl-12 pr-5 text-sumi outline-none transition placeholder:text-sumi-soft/60 focus:border-matcha/50 focus:ring-2 focus:ring-matcha-soft"
          />
        </div>
      ) : (
        <div className="border-t border-card-border" />
      )}

      <AnimatePresence mode="wait" initial={false} custom={direction}>
        <motion.div
          key={activeTab}
          custom={direction}
          variants={slideVariants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ duration: 0.2, ease: "easeInOut" }}
        >
          {activeTab === "explore" ? (
            <DeckExplore
              slug={slug}
              decks={decks}
              activeSet={activeSet}
              query={query}
              targetLanguage={targetLanguage}
              onOpen={openPreview}
            />
          ) : (
            <DeckMine
              decks={decks}
              activeSet={activeSet}
              query=""
              onOpen={openPreview}
              onExplore={() => switchTo("explore")}
            />
          )}
        </motion.div>
      </AnimatePresence>

      <DeckPreviewModal
        dialogRef={previewRef}
        slug={slug}
        deck={previewDeck}
        isActive={previewDeck ? activeSet.has(previewDeck.id) : false}
      />
    </div>
  );
}

// Optimistic, so the button flips the moment it's clicked — the action plus
// the course page's re-render take a few seconds against the remote DB, and
// with no feedback in the meantime (and the hovered button still reading
// "Remove from my word list") it looked like the click did nothing. Falls
// back to the server's answer once the action settles, so a failed toggle
// reverts on its own.
function ToggleDeckButton({
  slug,
  deck,
  isActive,
}: {
  slug: string;
  deck: LanguageDeckSummary;
  isActive: boolean;
}) {
  const t = useTranslations();
  const [pending, startTransition] = useTransition();
  const [optimisticActive, setOptimisticActive] = useOptimistic(isActive);

  function handleClick() {
    const next = !optimisticActive;

    startTransition(async () => {
      setOptimisticActive(next);
      try {
        await toggleDeckActivation(slug, deck.id, next);
      } catch (error) {
        console.error("Failed to update word list:", error);
      }
    });
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={pending}
      aria-label={
        optimisticActive
          ? t(
              "deck_list.remove_from_word_list",
              "Remove {{title}} from my word list",
              { title: deck.title },
            )
          : t(
              "deck_list.add_deck_to_word_list",
              "Add {{title}} to my word list",
              { title: deck.title },
            )
      }
      className={`group inline-flex min-h-9 items-center justify-center gap-2 rounded-xl border px-4 py-1.5 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ai disabled:cursor-wait ${
        optimisticActive
          ? `border-ai/40 bg-ai-soft text-ai-dark ${
              pending
                ? ""
                : "hover:border-shu/40 hover:bg-shu/10 hover:text-shu-dark focus-visible:border-shu/40 focus-visible:bg-shu/10 focus-visible:text-shu-dark"
            }`
          : "border-matcha bg-matcha text-washi hover:bg-matcha-dark disabled:hover:bg-matcha"
      }`}
    >
      {optimisticActive ? (
        // Swaps to the remove label on hover/focus so it's clear what
        // clicking an already-added deck will do — but not mid-request,
        // or a just-added deck would immediately read "Remove".
        <>
          <Check
            className={`h-4 w-4 ${pending ? "" : "group-hover:hidden group-focus-visible:hidden"}`}
            aria-hidden="true"
          />
          {!pending && (
            <X
              className="hidden h-4 w-4 group-hover:block group-focus-visible:block"
              aria-hidden="true"
            />
          )}
          <span
            className={pending ? "" : "group-hover:hidden group-focus-visible:hidden"}
          >
            {t("deck_list.added_to_word_list", "Added to my word list")}
          </span>
          {!pending && (
            <span className="hidden group-hover:inline group-focus-visible:inline">
              {t("deck_list.remove_short", "Remove from my word list")}
            </span>
          )}
        </>
      ) : (
        <>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t("deck_list.add_to_word_list", "Add to my word list")}
        </>
      )}
    </button>
  );
}

// Two-click confirm, same as ResetProgressButton — restarting wipes the
// deck's word progress, so a stray click shouldn't do it.
function RestartDeckButton({
  slug,
  deck,
}: {
  slug: string;
  deck: LanguageDeckSummary;
}) {
  const t = useTranslations();
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);

  function handleClick() {
    if (!confirming) {
      setConfirming(true);
      return;
    }

    startTransition(async () => {
      await restartDeck(slug, deck.id);
      setConfirming(false);
    });
  }

  return (
    <Button
      size="sm"
      variant="outline"
      tone={confirming ? "danger" : "neutral"}
      disabled={pending}
      onClick={handleClick}
      onBlur={() => setConfirming(false)}
      aria-label={t("deck_list.restart_aria", "Restart {{title}}", {
        title: deck.title,
      })}
      className={
        confirming
          ? "border-shu bg-shu/5"
          : "hover:border-shu/40 hover:text-shu-dark"
      }
    >
      <RotateCcw className="h-4 w-4" aria-hidden="true" />
      {pending
        ? t("deck_list.restarting", "Restarting…")
        : confirming
          ? t("deck_list.restart_confirm", "Click again to restart")
          : t("deck_list.restart", "Restart deck")}
    </Button>
  );
}

// Dev mode only: wipes the admin's own progress on this one deck (learnt
// words and review history — see devResetDeck), whether or not it's
// finished, so it can be learnt and tested again from the start.
function DevResetDeckButton({ slug, deck }: { slug: string; deck: LanguageDeckSummary }) {
  const { enabled } = useDevMode();
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);

  if (!enabled) return null;

  function handleClick() {
    if (!confirming) {
      setConfirming(true);
      return;
    }
    startTransition(async () => {
      await devResetDeck(slug, deck.id);
      setConfirming(false);
    });
  }

  return (
    <Button
      size="sm"
      variant="outline"
      tone={confirming ? "danger" : "neutral"}
      disabled={pending}
      onClick={handleClick}
      onBlur={() => setConfirming(false)}
      className={`border-dashed border-kin ${confirming ? "bg-shu/5" : "hover:bg-kin/10"}`}
    >
      <RotateCcw className="h-4 w-4" aria-hidden="true" />
      {pending ? "Resetting…" : confirming ? "Click again to reset" : "Reset deck (debug)"}
    </Button>
  );
}

// One shared dialog for every card — opened with the chosen deck rather than
// navigating away. May be nested inside FindDeckModal's own <dialog>, so
// clicks are stopped here before they bubble into that dialog's
// backdrop-click check and close it too.
function DeckPreviewModal({
  dialogRef,
  slug,
  deck,
  isActive,
}: {
  dialogRef: React.RefObject<HTMLDialogElement | null>;
  slug: string;
  deck: LanguageDeckSummary | null;
  isActive: boolean;
}) {
  const t = useTranslations();
  const [copied, setCopied] = useState(false);
  const publicPath = deck ? `/courses/${slug}/decks/${deck.id}` : "";

  const handleClick = (event: React.MouseEvent<HTMLDialogElement>) => {
    event.stopPropagation();
    if (event.target === dialogRef.current) {
      dialogRef.current?.close();
    }
  };

  const copyLink = async () => {
    if (!navigator.clipboard) return;
    await navigator.clipboard.writeText(
      `${window.location.origin}${publicPath}`,
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <dialog
      ref={dialogRef}
      onClick={handleClick}
      aria-label={deck?.title}
      className="m-auto max-h-[85vh] w-[calc(100%_-_2rem)] max-w-2xl rounded-3xl border border-card-border bg-washi p-0 shadow-2xl backdrop:bg-sumi/40 backdrop:backdrop-blur-[2px]"
    >
      <div className="flex max-h-[85vh] flex-col">
        <div className="flex items-center justify-end border-b border-card-border bg-washi-soft px-4 py-3">
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label={t("common.close", "Close")}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-sumi/5 text-sumi-soft transition hover:bg-sumi/10 hover:text-sumi"
          >
            ✕
          </button>
        </div>
        <div className="overflow-x-hidden overflow-y-auto p-4 sm:p-6">
          {deck && <DeckPreview deck={deck} t={t} showProgress />}
        </div>
        {deck && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-card-border bg-washi-soft px-6 py-4">
            <Button size="sm" variant="outline" onClick={copyLink}>
              <Link2 className="h-4 w-4" aria-hidden="true" />
              {copied
                ? t("share_button.copied", "Copied to clipboard!")
                : t("deck_list.copy_link", "Copy link")}
            </Button>
            <Button
              size="sm"
              variant="outline"
              href={publicPath}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              {t("deck_list.open_page", "Open deck page")}
            </Button>
            <DevResetDeckButton key={`reset-${deck.id}`} slug={slug} deck={deck} />
            {/* Keyed by deck, so its optimistic state starts fresh for each. */}
            {isComplete(deck) ? (
              <RestartDeckButton key={deck.id} slug={slug} deck={deck} />
            ) : (
              <ToggleDeckButton key={deck.id} slug={slug} deck={deck} isActive={isActive} />
            )}
          </div>
        )}
      </div>
    </dialog>
  );
}
