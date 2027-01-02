"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { EyeOff, Loader2, Search, X } from "lucide-react";
import { searchCourseWords, type AdminWordSearchResult } from "@/lib/actions/admin-word-search";
import { useTranslations } from "@/components/i18n/locale-provider";
import { cn } from "@/lib/utils";
import { HUES, hueVars } from "@/components/ui/hue";
import { Text } from "@/components/ui/text";

// How long typing has to pause before searching.
const DEBOUNCE_MS = 250;

// The admin course page's word search: finds words in any of the course's
// decks by term, translation or US spelling as you type (see
// searchCourseWords), each linking to its card on its deck's admin page.
export function AdminWordSearch({ courseSlug }: { courseSlug: string }) {
  const t = useTranslations();
  const [query, setQuery] = useState("");
  const [searched, setSearched] = useState<{
    query: string;
    results: AdminWordSearchResult[];
    more: boolean;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  // Only the latest search's answer is shown, however the replies arrive.
  const latest = useRef(0);

  useEffect(() => {
    const q = query.trim();
    if (!q) return;
    const id = ++latest.current;
    const timer = window.setTimeout(() => {
      setLoading(true);
      searchCourseWords(courseSlug, q)
        .then((found) => {
          if (latest.current === id) setSearched({ query: q, ...found });
        })
        .catch(() => {
          if (latest.current === id) setSearched({ query: q, results: [], more: false });
        })
        .finally(() => {
          if (latest.current === id) setLoading(false);
        });
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [query, courseSlug]);

  const clear = () => {
    latest.current++;
    setQuery("");
    setSearched(null);
    setLoading(false);
  };

  const stageLabel: Record<AdminWordSearchResult["deck"]["stage"], string | null> = {
    live: null,
    upcoming: t("admin_course_decks.upcoming_badge", "Upcoming"),
    test: t("admin_course_decks.test_badge", "Test"),
    starter: t("admin_word_search.starter", "Starter"),
  };
  const showResults = query.trim() !== "" && searched !== null;

  return (
    <section style={hueVars(HUES.oceanBlue)} className="flex flex-col gap-2">
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-(--sticker-ink) dark:text-(--sticker)" />
        <input
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            if (!event.target.value.trim()) clear();
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") clear();
          }}
          placeholder={t("admin_word_search.placeholder", "Search words in this course…")}
          aria-label={t("admin_word_search.label", "Search words")}
          className="w-full rounded-full border-2 border-(--sticker-line) bg-raised py-3 pr-10 pl-11 font-nunito text-sm font-bold text-sumi shadow-[3px_4px_0_0_var(--sticker-line)] outline-none transition placeholder:font-semibold placeholder:text-sumi-soft/70 focus:border-(--sticker-line-strong) focus:ring-4 focus:ring-(--sticker-band) [&::-webkit-search-cancel-button]:hidden"
        />
        {loading ? (
          <Loader2 aria-hidden className="absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 animate-spin text-ai" />
        ) : (
          query && (
            <button
              type="button"
              onClick={clear}
              aria-label={t("admin_word_search.clear", "Clear search")}
              className="absolute top-1/2 right-2.5 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-sumi-soft transition hover:bg-sumi/5 hover:text-sumi"
            >
              <X aria-hidden className="h-4 w-4" />
            </button>
          )
        )}
      </div>

      {showResults && (
        <div className="overflow-hidden rounded-3xl border-2 border-(--sticker-line) bg-raised shadow-[3px_4px_0_0_var(--sticker-line)]">
          {searched.results.length === 0 ? (
            <Text variant="small" className="px-4 py-3">
              {t("admin_word_search.no_results", "No words match “{{query}}”.", { query: searched.query })}
            </Text>
          ) : (
            <>
              <ul className="flex max-h-96 flex-col divide-y-2 divide-dashed divide-(--sticker-line) overflow-y-auto">
                {searched.results.map((word) => {
                  const hidden = !word.active || !word.deck.active;
                  const stage = stageLabel[word.deck.stage];
                  return (
                    <li key={word.id}>
                      <Link
                        href={`/dashboard/admin/courses/${courseSlug}/categories/${word.deck.id}#word-${word.id}`}
                        className={cn(
                          "flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm transition hover:bg-(--sticker-wash)",
                          hidden && "opacity-60",
                        )}
                      >
                        <span className="font-semibold text-sumi" translate="no">
                          {word.term}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-sumi-soft">{word.translation}</span>
                        <span className="flex shrink-0 items-center gap-1.5 text-xs text-sumi-soft">
                          {hidden && <EyeOff aria-hidden className="h-3 w-3" />}
                          {word.path === "grammar" && (
                            <span style={hueVars(HUES.lavender)} className="rounded-full border-2 border-(--sticker-line) bg-(--sticker-wash) px-2 py-px font-nunito font-extrabold text-(--sticker-ink) dark:text-(--sticker)">
                              {t("admin_word_search.grammar", "Grammar")}
                            </span>
                          )}
                          {stage && (
                            <span className="rounded-full border-2 border-dashed border-sumi/25 px-2 py-px font-nunito font-extrabold">{stage}</span>
                          )}
                          <span className="font-medium text-sumi">{word.deck.title}</span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
              {searched.more && (
                <Text variant="caption" className="border-t-2 border-dashed border-(--sticker-line) px-4 py-2">
                  {t("admin_word_search.more", "Showing the first 50 — type more to narrow it down.")}
                </Text>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
