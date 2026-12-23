import Link from "next/link";
import { WordImage } from "@/components/ui/word-image";
import { Jyutping } from "@/components/vocab/jyutping";
import { CompletedStamp } from "@/components/vocab/completed-stamp";
import type { TFunction } from "@/lib/i18n/translate";
import type { LanguageDeckSummary } from "@/lib/definitions";
import { Text } from "@/components/ui/text";
import { plainTerm } from "@/lib/grammar-marks";

type DeckPreviewProps = {
  deck: LanguageDeckSummary;
  t: TFunction;
  // Off for the public (logged-out) page, where there's no progress to show.
  showProgress?: boolean;
  // h1 on the standalone deck pages, h2 inside the preview modal.
  titleAs?: "h1" | "h2";
  // Each word's public lesson page, by word id (the public deck page — see
  // getCourseLessonSlugs); rows without one aren't links.
  lessonHrefs?: Record<string, string>;
};

// Everything a deck contains — cover, tags, description and its full word
// list. No hooks, so it renders from both the deck list's preview modal
// (client, `useTranslations`) and the deck pages (server, `getTranslator`).
export function DeckPreview({
  deck,
  t,
  showProgress = false,
  titleAs: Title = "h2",
  lessonHrefs,
}: DeckPreviewProps) {
  const learntPercent =
    deck.totalWords > 0
      ? Math.round((deck.learntWords / deck.totalWords) * 100)
      : 0;
  const complete =
    showProgress && deck.totalWords > 0 && deck.learntWords === deck.totalWords;

  return (
    <div className="flex flex-col gap-6">
      <div className="relative">
        {complete && (
          <CompletedStamp label={t("deck_list.completed", "Completed")} />
        )}
        {deck.coverImage && (
          <WordImage
            src={deck.coverImage}
            alt=""
            className="mb-4 h-40 w-full rounded-2xl object-cover"
          />
        )}
        {deck.tags.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {deck.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-sumi/15 bg-washi-soft px-2.5 py-0.5 text-xs font-medium text-sumi-soft"
              >
                {tag}
              </span>
            ))}
          </div>
        )}
        <Title className="font-nunito text-2xl font-bold text-sumi">
          {deck.title}
        </Title>
        {deck.subheading && (
          <Text variant="body" tone="muted" className="mt-1">{deck.subheading}</Text>
        )}
        {deck.description && (
          <Text variant="small" className="mt-3">{deck.description}</Text>
        )}
        <Text variant="caption" className="mt-2">
          {t(
            "deck_list.content_breakdown",
            "{{vocab}} vocab · {{grammar}} grammar",
            {
              vocab: deck.vocabCount,
              grammar: deck.grammarCount,
            },
          )}
        </Text>
      </div>

      {showProgress && (
        <div>
          <div className="flex items-center justify-between gap-2 text-sm text-sumi-soft">
            <span>
              {t("deck_page.learnt_progress", "{{learnt}} / {{total}} learnt", {
                learnt: deck.learntWords,
                total: deck.totalWords,
              })}
            </span>
            <span className="font-semibold text-sumi">{learntPercent}%</span>
          </div>
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={deck.totalWords}
            aria-valuenow={deck.learntWords}
            aria-label={t("deck_page.learnt_aria", "{{title}} learnt", {
              title: deck.title,
            })}
            className="mt-2 h-2 w-full overflow-hidden rounded-full border border-sumi/15 bg-washi"
          >
            <div
              className="h-full rounded-full bg-ai transition-[width]"
              style={{ width: `${learntPercent}%` }}
            />
          </div>
        </div>
      )}

      {deck.words.length === 0 ? (
        <Text variant="small">
          {t("deck_page.no_words", "No words yet.")}
        </Text>
      ) : (
        <ul className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
          {deck.words.map((word) => (
            <li key={word.id}>
              <WordRow
                href={lessonHrefs?.[word.id] ?? null}
                className="flex items-baseline justify-between gap-3 rounded-lg bg-washi-soft px-3 py-2 text-sm"
              >
                {/* Both sides wrap rather than push the row wider than the
                    screen — a long translation used to make the page
                    scroll sideways. */}
                <span className="min-w-0 break-words text-sumi">
                  {plainTerm(word.term)}
                  {word.romanization && (
                    <span className="text-sumi-soft">
                      {" ("}
                      <Jyutping text={word.romanization} explain={false} />)
                    </span>
                  )}
                </span>
                <span className="min-w-0 max-w-[60%] text-right break-words text-sumi-soft">
                  {word.translation}
                </span>
              </WordRow>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function WordRow({
  href,
  className,
  children,
}: {
  href: string | null;
  className: string;
  children: React.ReactNode;
}) {
  if (!href) return <div className={className}>{children}</div>;
  return (
    <Link href={href} className={`${className} transition hover:bg-ai-soft/60`}>
      {children}
    </Link>
  );
}
