"use client";

import { useState } from "react";
import { Check, ChevronRight } from "lucide-react";
import { DeckTile } from "@/components/vocab/deck-explore";
import { useTranslations } from "@/components/i18n/locale-provider";
import type { LanguageDeckSummary } from "@/lib/definitions";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { Text } from "@/components/ui/text";

// The deck library's "My decks" tab: the decks in the learner's word list,
// and any they've finished — core ones, then the extras they've
// added, then the finished ones — each with how far through it they are. Filtered to all, in
// progress or completed. A deck opens its preview, where it can be taken
// out of the word list or restarted.

type Filter = "all" | "in_progress" | "completed";

function isComplete(deck: LanguageDeckSummary) {
  return deck.totalWords > 0 && deck.learntWords === deck.totalWords;
}

export function DeckMine({
  decks,
  activeSet,
  query,
  onOpen,
  onExplore,
}: {
  decks: LanguageDeckSummary[];
  activeSet: Set<string>;
  query: string;
  onOpen: (deck: LanguageDeckSummary) => void;
  onExplore: () => void;
}) {
  const t = useTranslations();
  const [filter, setFilter] = useState<Filter>("all");

  const mine = myDecks(decks, activeSet);
  const completed = mine.filter(isComplete);
  const inProgress = mine.filter((deck) => !isComplete(deck));
  const filters: { key: Filter; label: string; count: number }[] = [
    { key: "all", label: t("deck_mine.filter_all", "All"), count: mine.length },
    { key: "in_progress", label: t("deck_mine.filter_in_progress", "In progress"), count: inProgress.length },
    { key: "completed", label: t("deck_mine.filter_completed", "Completed"), count: completed.length },
  ];

  const search = query.trim().toLowerCase();
  const shown = (filter === "completed" ? completed : filter === "in_progress" ? inProgress : mine).filter(
    (deck) => !search || deck.title.toLowerCase().includes(search),
  );
  // Finished decks get their own heading at the end, whatever their tier.
  const core = shown.filter((deck) => deck.tier === "core" && !isComplete(deck));
  const extra = shown.filter((deck) => deck.tier === "extra" && !isComplete(deck));
  const done = shown.filter(isComplete);

  if (mine.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-card-border px-6 py-10 text-center">
        <Text variant="small" className="max-w-xs">
          {t("deck_mine.empty", "You haven't added any decks yet. Find one to start with in Explore.")}
        </Text>
        <button
          type="button"
          onClick={onExplore}
          className={buttonVariants({ size: "sm" })}
        >
          {t("deck_mine.go_explore", "Explore decks")}
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label={t("deck_mine.filters", "Show")}>
        {filters.map((option) => (
          <button
            key={option.key}
            type="button"
            role="tab"
            aria-selected={filter === option.key}
            onClick={() => setFilter(option.key)}
            className={cn(
              "rounded-full border px-4 py-2 text-sm font-semibold transition",
              filter === option.key
                ? "border-matcha bg-matcha text-washi shadow-sm"
                : "border-card-border bg-washi text-sumi hover:bg-sumi/5",
            )}
          >
            {option.label}
            <span className="opacity-70"> · {option.count}</span>
          </button>
        ))}
      </div>

      {shown.length === 0 && (
        <Text variant="small">
          {search
            ? t("deck_list.no_matches", "No decks match “{{query}}”.", { query })
            : filter === "completed"
              ? t("deck_mine.none_completed", "No finished decks yet — learn every word in a deck to complete it.")
              : t("deck_mine.none_in_progress", "Nothing in progress — every deck you've added is finished.")}
        </Text>
      )}

      {core.length > 0 && (
        <section>
          <Text variant="h2" as="h3">{t("deck_explore.core_heading", "Essential learning")}</Text>
          <Text variant="small" className="mt-1">
            {t("deck_mine.core_subtitle", "Core decks you're working through.")}
          </Text>
          <ul className="mt-3 flex flex-col gap-3">
            {core.map((deck) => (
              <li key={deck.id}>
                <MyDeckRow deck={deck} onOpen={() => onOpen(deck)} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {core.length > 0 && extra.length > 0 && <div className="border-t border-card-border" />}

      {extra.length > 0 && (
        <section>
          <Text variant="h2" as="h3">{t("deck_mine.extra_heading", "My extra decks")}</Text>
          <Text variant="small" className="mt-1">{t("deck_mine.extra_subtitle", "Optional decks you've added.")}</Text>
          <ul className="mt-3 flex flex-col gap-3">
            {extra.map((deck) => (
              <li key={deck.id}>
                <MyDeckRow deck={deck} onOpen={() => onOpen(deck)} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {done.length > 0 && (core.length > 0 || extra.length > 0) && <div className="border-t border-card-border" />}

      {done.length > 0 && (
        <section>
          <Text variant="h2" as="h3">{t("deck_mine.completed_heading", "Completed")}</Text>
          <Text variant="small" className="mt-1">
            {t("deck_mine.completed_subtitle", "Decks you've finished. Open one to restart it.")}
          </Text>
          <ul className="mt-3 flex flex-col gap-3">
            {done.map((deck) => (
              <li key={deck.id}>
                <MyDeckRow deck={deck} onOpen={() => onOpen(deck)} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

// The learner's decks: the ones in their word list, plus any they've
// finished. Taking a deck out of the word list takes it out of here too,
// even part-way through — its progress is kept, and adding it back from
// Explore picks up where they left off.
export function myDecks(decks: LanguageDeckSummary[], activeSet: Set<string>): LanguageDeckSummary[] {
  return decks.filter((deck) => activeSet.has(deck.id) || isComplete(deck));
}

function MyDeckRow({ deck, onOpen }: { deck: LanguageDeckSummary; onOpen: () => void }) {
  const t = useTranslations();
  const complete = isComplete(deck);
  const percent = deck.totalWords > 0 ? Math.round((deck.learntWords / deck.totalWords) * 100) : 0;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex w-full items-center gap-4 rounded-2xl border border-card-border bg-washi p-3 text-left transition hover:-translate-y-0.5 hover:border-sumi/20 hover:shadow-sm"
    >
      <DeckTile deck={deck} className="h-16 w-16 rounded-xl" imageClassName="h-full w-full object-cover" />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-3">
          <span className="min-w-0">
            <span className="block truncate font-nunito text-lg font-bold text-sumi">{deck.title}</span>
            <span className="block text-sm text-sumi-soft">
              {t("deck_mine.words_learnt", "{{learnt}} / {{total}} words", {
                learnt: deck.learntWords,
                total: deck.totalWords,
              })}
            </span>
          </span>
          {complete ? (
            <span className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-matcha-dark">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-matcha-soft">
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              {t("deck_list.completed", "Completed")}
            </span>
          ) : (
            <span className="shrink-0 text-sm font-semibold tabular-nums text-sumi">{percent}%</span>
          )}
        </span>
        <span
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-label={t("deck_list.words_learnt_aria", "{{title}} words learnt", { title: deck.title })}
          className="mt-2 block h-1.5 w-full overflow-hidden rounded-full bg-sumi/10"
        >
          <span className="block h-full rounded-full bg-matcha transition-[width]" style={{ width: `${percent}%` }} />
        </span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-sumi-soft transition group-hover:translate-x-0.5" aria-hidden="true" />
    </button>
  );
}
