import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { TFunction } from "@/lib/i18n/translate";
import { HUES, hueVars } from "@/components/ui/hue";

// The course page's two ways back into what's been learnt, always shown:
// the lessons flagged during reviews, and every word learnt so far — each
// a card with its count, opening the full list on its own page. Each is a
// small comic-style card in its own hue, like the home page's routine
// steps: a wash with a thick border and hard offset shadow, its picture
// tilted in, and its count as a sticker.
export function WordShortcuts({
  courseSlug,
  flaggedCount,
  learntCount,
  t,
}: {
  courseSlug: string;
  flaggedCount: number;
  learntCount: number;
  t: TFunction;
}) {
  const cards = [
    {
      href: `/dashboard/courses/${courseSlug}/flagged`,
      hue: HUES.tangerine,
      image: { src: "/images/flag3.webp", width: 640, height: 583 },
      title: t("word_list.flagged_title", "Flagged lessons"),
      count: flaggedCount,
      body:
        flaggedCount > 0
          ? t("word_list.flagged_card", "Lessons you flagged to come back to.")
          : t(
              "word_list.flagged_card_empty",
              "Flag a word during a review to find it here.",
            ),
    },
    {
      href: `/dashboard/courses/${courseSlug}/learnt`,
      hue: HUES.jadeGreen,
      image: { src: "/images/books.webp", width: 375, height: 263 },
      title: t("word_list.revisit_title", "Word garden"),
      count: learntCount,
      body: t(
        "word_list.revisit_card",
        "Every word and grammar point you've learnt.",
      ),
    },
  ];

  return (
    <div data-tour="words" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {cards.map((card) => (
        <Link
          key={card.href}
          href={card.href}
          prefetch
          style={hueVars(card.hue)}
          className="group flex items-center gap-4 rounded-3xl border-2 border-(--sticker-line) bg-(--sticker-wash) p-4 shadow-[3px_4px_0_0_var(--sticker-line)] transition hover:-translate-y-1 hover:border-(--sticker-line-strong) hover:shadow-[4px_6px_0_0_var(--sticker-line-strong)] sm:p-5"
        >
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-(--sticker-band)">
            <Image
              src={card.image.src}
              alt=""
              width={card.image.width}
              height={card.image.height}
              className="h-12 w-12 -rotate-6 object-contain transition-transform duration-300 group-hover:rotate-3 group-hover:scale-110"
            />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2 font-nunito text-lg leading-tight font-black text-(--sticker-ink) dark:text-(--sticker)">
              {card.title}
              <span className="sticker -rotate-3 rounded-full px-2 py-0.5 text-xs font-black tabular-nums">
                {card.count}
              </span>
            </span>
            <span className="mt-0.5 block text-sm font-medium text-sumi-soft">
              {card.body}
            </span>
          </span>
          <ArrowRight
            aria-hidden
            strokeWidth={2.5}
            className="h-5 w-5 shrink-0 text-(--sticker-ink) transition group-hover:translate-x-0.5 dark:text-(--sticker)"
          />
        </Link>
      ))}
    </div>
  );
}
