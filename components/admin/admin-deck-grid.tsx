"use client";

import { useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpenText,
  ChevronDown,
  FlaskConical,
  Hourglass,
  Image as ImageIcon,
  Mars,
  MessageCircle,
  MoreHorizontal,
  Rocket,
  Trash2,
  Venus,
  Volume2,
  type LucideIcon,
} from "lucide-react";
import { setCategoryActive, setCategoryStarter, setDeckStage, type DeckStage } from "@/lib/actions/admin-content";
import { useDeleteDeck } from "@/components/admin/use-delete-deck";
import { ReadinessRing, deckReadiness } from "@/components/admin/readiness-ring";
import { VisibilityToggle } from "@/components/ui/visibility-toggle";
import { WordImage } from "@/components/ui/word-image";
import { HUES, hueVars } from "@/components/ui/hue";
import { useDismissableMenu } from "@/components/ui/use-dismissable-menu";
import { useTranslations } from "@/components/i18n/locale-provider";
import type { TFunction } from "@/lib/i18n/translate";
import { cn } from "@/lib/utils";
import type { AdminCategorySummary } from "@/lib/definitions";
import { Text } from "@/components/ui/text";

type Media = AdminCategorySummary["media"];

// A sticker card's rim and hard shadow, in its hue (set with hueVars).
const CARD = "rounded-3xl border-2 border-(--sticker-line) shadow-[3px_4px_0_0_var(--sticker-line)]";

// A card's actions, outlined in its hue — "Edit deck", "Media", ⋯.
const OUTLINE_PILL =
  "inline-flex h-9 items-center gap-1.5 rounded-full border-2 border-(--sticker-line-strong) bg-raised px-3.5 font-nunito text-sm font-extrabold text-(--sticker-ink) transition hover:-translate-y-0.5 hover:bg-(--sticker-wash) dark:text-(--sticker)";

// Each stage's hue: live decks blue, upcoming golden, test a plain grey.
const TEST_GREY = "#8a8580";
function deckHue(category: AdminCategorySummary) {
  return hueVars(category.isTest ? TEST_GREY : category.isUpcoming ? HUES.goldenOchre : HUES.oceanBlue);
}

// Which section of the page a deck is in (the starter deck aside).
function stageOf(category: AdminCategorySummary): DeckStage {
  return category.isTest ? "test" : category.isUpcoming ? "upcoming" : "live";
}

// Green once everything has it; muted grey until then, so the page isn't
// a wall of red while recordings are still to come.
function Pill({ complete, children }: { complete: boolean; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-2.5 py-0.5 font-nunito text-xs font-extrabold tabular-nums",
        complete ? "sticker" : "bg-neutral-soft text-sumi-soft",
      )}
      style={complete ? hueVars(HUES.jadeGreen) : undefined}
    >
      {children}
    </span>
  );
}

function sumMedia(categories: AdminCategorySummary[]): Media {
  return categories.reduce<Media>(
    (sum, { media }) => ({
      total: sum.total + media.total,
      svgImages: sum.svgImages + media.svgImages,
      femaleVoice: sum.femaleVoice + media.femaleVoice,
      maleVoice: sum.maleVoice + media.maleVoice,
      sentences: sum.sentences + media.sentences,
      sentenceFemaleVoice: sum.sentenceFemaleVoice + media.sentenceFemaleVoice,
      sentenceMaleVoice: sum.sentenceMaleVoice + media.sentenceMaleVoice,
    }),
    {
      total: 0,
      svgImages: 0,
      femaleVoice: 0,
      maleVoice: 0,
      sentences: 0,
      sentenceFemaleVoice: 0,
      sentenceMaleVoice: 0,
    },
  );
}

// The course's media at a glance, for the live decks: images (usually the
// first thing done, so given room), then each voice's recordings — of
// words, and of example sentences (one recording per sentence per voice).
function MediaOverview({ media }: { media: Media }) {
  const t = useTranslations();
  const imagesComplete = media.total > 0 && media.svgImages === media.total;

  return (
    <section
      style={hueVars(HUES.lavender)}
      className={cn(
        CARD,
        "grid gap-5 bg-raised p-5 sm:p-6 md:grid-cols-3 md:gap-0 md:divide-x-2 md:divide-dashed md:divide-(--sticker-line)",
      )}
    >
      <div className="flex flex-col gap-2 md:pr-5">
        <MediaHeading Icon={ImageIcon} hue={HUES.goldenOchre}>
          {t("admin_course_decks.media_images", "Images")}
        </MediaHeading>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Text variant="h1" as="p" className="font-nunito font-black tabular-nums">
            {media.svgImages} / {media.total}{" "}
            <span className="text-sm font-semibold text-sumi-soft">{t("admin_course_decks.unit_words", "words")}</span>
          </Text>
          <Pill complete={imagesComplete}>
            {imagesComplete
              ? t("admin_course_decks.complete", "Complete")
              : media.svgImages === 0
                ? t("admin_course_decks.empty", "Empty")
                : t("admin_course_decks.in_progress", "In progress")}
          </Pill>
        </div>
      </div>

      <AudioGroup
        title={t("admin_course_decks.media_word_audio", "Word audio")}
        Icon={Volume2}
        hue={HUES.oceanBlue}
        female={media.femaleVoice}
        male={media.maleVoice}
        total={media.total}
        unit={t("admin_course_decks.unit_words", "words")}
        className="md:px-5"
      />
      <AudioGroup
        title={t("admin_course_decks.media_sentence_audio", "Example sentence audio")}
        Icon={MessageCircle}
        hue={HUES.raspberry}
        female={media.sentenceFemaleVoice}
        male={media.sentenceMaleVoice}
        total={media.sentences}
        unit={t("admin_course_decks.unit_sentences", "sentences")}
        className="md:pl-5"
      />
    </section>
  );
}

// A media column's heading: its icon in a small tilted sticker.
function MediaHeading({ Icon, hue, children }: { Icon: LucideIcon; hue: string; children: React.ReactNode }) {
  return (
    <Text variant="title" className="flex items-center gap-2.5 font-nunito font-black">
      <span
        style={hueVars(hue)}
        className="sticker flex h-7 w-7 shrink-0 -rotate-6 items-center justify-center rounded-lg"
      >
        <Icon className="h-4 w-4" strokeWidth={2.5} aria-hidden />
      </span>
      {children}
    </Text>
  );
}

function AudioGroup({
  title,
  Icon,
  hue,
  female,
  male,
  total,
  unit,
  className,
}: {
  title: string;
  Icon: LucideIcon;
  hue: string;
  female: number;
  male: number;
  total: number;
  unit: string;
  className?: string;
}) {
  const t = useTranslations();
  const voices = [
    { key: "female", label: t("admin_course_decks.media_female", "Female voice"), count: female, VoiceIcon: Venus },
    { key: "male", label: t("admin_course_decks.media_male", "Male voice"), count: male, VoiceIcon: Mars },
  ];

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <MediaHeading Icon={Icon} hue={hue}>
        {title}
      </MediaHeading>
      {total === 0 ? (
        <Text variant="small">{t("admin_course_decks.no_sentences", "No example sentences yet.")}</Text>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {voices.map(({ key, label, count, VoiceIcon }) => (
            <li key={key} className="flex items-center justify-between gap-2 text-sm text-sumi">
              <span className="flex items-center gap-2">
                <VoiceIcon
                  className={cn("h-3.5 w-3.5", key === "female" ? "text-sakura-dark" : "text-ai-dark")}
                  aria-hidden
                />
                {label}
              </span>
              <Pill complete={count === total}>
                {count} / {total} {unit}
              </Pill>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// One voice's recordings so far — pink for female, blue for male.
function VoicePill({ voice, count, total }: { voice: "female" | "male"; count: number; total: number }) {
  const t = useTranslations();
  const VoiceIcon = voice === "female" ? Venus : Mars;
  return (
    <span
      title={
        voice === "female"
          ? t("admin_course_decks.media_female", "Female voice")
          : t("admin_course_decks.media_male", "Male voice")
      }
      style={hueVars(voice === "female" ? HUES.raspberry : HUES.oceanBlue)}
      className="inline-flex items-center gap-1 rounded-full border-2 border-(--sticker-line) bg-(--sticker-wash) px-2 py-px font-nunito text-xs font-extrabold tabular-nums text-(--sticker-ink) dark:text-(--sticker)"
    >
      <VoiceIcon aria-hidden className="h-3 w-3" />
      {count}
      <span className="font-normal opacity-70">/ {total}</span>
    </span>
  );
}

// One deck's media, a row each: images, then word and sentence recordings
// with both voices together — "Empty" until any are uploaded.
function DeckMediaRows({ media }: { media: Media }) {
  const t = useTranslations();
  const empty = t("admin_course_decks.empty", "Empty");

  // Recordings: one green pill once both voices are done, "Empty" before
  // either has any, and in between a pink (female) and a blue (male) count.
  const audio = (female: number, male: number, total: number, unit: string) => ({
    complete: total > 0 && female === total && male === total,
    value:
      female === 0 && male === 0
        ? empty
        : female === total && male === total
          ? `${total} / ${total} ${unit}`
          : null,
    voices: { female, male, total },
  });

  const rows = [
    {
      key: "images",
      label: t("admin_course_decks.media_images", "Images"),
      Icon: ImageIcon,
      complete: media.total > 0 && media.svgImages === media.total,
      value: media.svgImages === 0 ? empty : `${media.svgImages} / ${media.total}`,
      voices: null,
    },
    {
      key: "word-audio",
      label: t("admin_course_decks.media_word_audio", "Word audio"),
      Icon: Volume2,
      ...audio(media.femaleVoice, media.maleVoice, media.total, t("admin_course_decks.unit_words", "words")),
    },
    ...(media.sentences > 0
      ? [
          {
            key: "sentence-audio",
            label: t("admin_course_decks.media_sentence_audio_short", "Sentence audio"),
            Icon: MessageCircle,
            ...audio(
              media.sentenceFemaleVoice,
              media.sentenceMaleVoice,
              media.sentences,
              t("admin_course_decks.unit_sentences", "sentences"),
            ),
          },
        ]
      : []),
  ];

  return (
    <ul className="flex flex-col divide-y-2 divide-dashed divide-(--sticker-line,var(--color-card-border)) border-y-2 border-dashed border-(--sticker-line,var(--color-card-border))">
      {rows.map(({ key, label, Icon, complete, value, voices }) => (
        <li key={key} className="flex items-center justify-between gap-2 py-2 text-sm text-sumi">
          <span className="flex min-w-0 items-center gap-2">
            <Icon className="h-4 w-4 shrink-0 text-sumi-soft" aria-hidden />
            <span className="truncate">{label}</span>
          </span>
          {value !== null || !voices ? (
            <Pill complete={complete}>{value}</Pill>
          ) : (
            <span className="flex shrink-0 items-center gap-1.5">
              <VoicePill voice="female" count={voices.female} total={voices.total} />
              <VoicePill voice="male" count={voices.male} total={voices.total} />
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

// The share of the deck's media slots that are filled — an image and both
// voices for every word, and both voices for every example sentence —
// labelled so it doesn't read as images alone.
function DeckReadiness({ media }: { media: Media }) {
  const t = useTranslations();
  const percent = deckReadiness(media);
  return (
    <div className="flex shrink-0 flex-col items-center gap-0.5">
      <ReadinessRing
        percent={percent}
        label={t(
          "admin_course_decks.readiness_title",
          "{{percent}}% of media ready — an image and both voices for every word, and both voices for every example sentence",
          { percent },
        )}
      />
      <span className="text-[10px] font-semibold whitespace-nowrap text-sumi-soft">
        {t("admin_course_decks.media_ready", "Media ready")}
      </span>
    </div>
  );
}

// "139 words", "12 grammar points", "120 words · 19 grammar points".
function contentCount(category: AdminCategorySummary, t: TFunction) {
  const { vocabCount, grammarCount } = category;
  const words = t("admin_course_decks.word_count", "{{count}} words", { count: vocabCount });
  const grammar = t("admin_course_decks.grammar_count", "{{count}} grammar points", { count: grammarCount });
  if (grammarCount === 0) return words;
  if (vocabCount === 0) return grammar;
  return `${words} · ${grammar}`;
}

function DeckCover({ category, className }: { category: AdminCategorySummary; className: string }) {
  const initial = (
    <div className="flex h-full w-full items-center justify-center bg-(--sticker-wash,var(--color-neutral-soft)) font-nunito text-2xl font-black text-(--sticker-ink,var(--color-sumi-soft))">
      {category.title.charAt(0)}
    </div>
  );
  return (
    <div
      className={cn(
        "shrink-0 -rotate-3 overflow-hidden rounded-2xl border-2 border-(--sticker-ink,var(--color-card-border)) bg-raised shadow-[2px_3px_0_0_var(--sticker-ink,var(--color-card-border))]",
        className,
      )}
    >
      {category.coverImage ? (
        <WordImage src={category.coverImage} alt="" className="h-full w-full object-contain" fallback={initial} />
      ) : (
        initial
      )}
    </div>
  );
}

// A deck's less-used actions, behind ⋯: make it (or stop it being) the
// starter deck, move it between live, upcoming and test, delete it.
function DeckActionsMenu({
  category,
  onSetStage,
}: {
  category: AdminCategorySummary;
  onSetStage: (stage: DeckStage) => void;
}) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const ref = useDismissableMenu(open, () => setOpen(false));
  const [settingStarter, startStarterTransition] = useTransition();
  const { deleting, deleteDeck } = useDeleteDeck({
    languageDeckId: category.id,
    label: category.title,
    wordCount: category.vocabCount + category.grammarCount,
  });

  const item =
    "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-medium transition disabled:opacity-60";

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t("admin_course_decks.more_actions", "More actions for {{label}}", { label: category.title })}
        className={cn(OUTLINE_PILL, "w-9 justify-center px-0")}
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-20 mt-2 w-52 rounded-2xl border-2 border-(--sticker-line,var(--color-card-border)) bg-washi p-1.5 shadow-[3px_4px_0_0_var(--sticker-line,var(--color-card-border))]"
        >
          <button
            type="button"
            role="menuitem"
            disabled={settingStarter}
            onClick={() =>
              startStarterTransition(async () => {
                await setCategoryStarter(category.id, !category.isStarter);
                setOpen(false);
              })
            }
            className={cn(item, "text-sumi hover:bg-sumi/5")}
          >
            <Rocket className="h-4 w-4 shrink-0 text-sumi-soft" aria-hidden />
            {category.isStarter
              ? t("admin_course_decks.unmark_starter", "Remove starter")
              : t("admin_course_decks.mark_starter", "Make starter")}
          </button>
          {(
            [
              { stage: "live", Icon: ArrowRight, label: t("admin_course_decks.mark_live", "Move to live") },
              { stage: "upcoming", Icon: Hourglass, label: t("admin_course_decks.mark_upcoming", "Move to upcoming") },
              { stage: "test", Icon: FlaskConical, label: t("admin_course_decks.mark_test", "Mark as test") },
            ] as const
          )
            .filter(({ stage }) => stage !== stageOf(category))
            .map(({ stage, Icon, label }) => (
              <button
                key={stage}
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onSetStage(stage);
                }}
                className={cn(item, "text-sumi hover:bg-sumi/5")}
              >
                <Icon className="h-4 w-4 shrink-0 text-sumi-soft" aria-hidden />
                {label}
              </button>
            ))}
          <div className="my-1 border-t border-card-border" />
          <button
            type="button"
            role="menuitem"
            disabled={deleting}
            onClick={() => {
              setOpen(false);
              deleteDeck();
            }}
            className={cn(item, "text-shu-dark hover:bg-shu/10")}
          >
            <Trash2 className="h-4 w-4 shrink-0" aria-hidden />
            {t("common.delete", "Delete")}
          </button>
        </div>
      )}
    </div>
  );
}

function DeckCard({
  category,
  courseSlug,
  onSetStage,
}: {
  category: AdminCategorySummary;
  courseSlug: string;
  onSetStage: (stage: DeckStage) => void;
}) {
  const t = useTranslations();
  const href = `/dashboard/admin/courses/${courseSlug}/categories/${category.id}`;

  return (
    <article
      style={deckHue(category)}
      className={cn(
        "flex flex-col gap-3 bg-raised p-4",
        category.isTest ? "rounded-3xl border-2 border-dashed border-sumi/25" : CARD,
      )}
    >
      {/* Title, then size, then tags — so every card reads the same way
          however many tags it has. */}
      <div className="flex items-start gap-3">
        <Link href={href} tabIndex={-1} aria-hidden>
          <DeckCover category={category} className="h-20 w-20" />
        </Link>
        <div className="min-w-0 flex-1">
          <Text variant="h3" className="font-nunito leading-snug font-black">
            <Link href={href} className="transition hover:text-(--sticker-ink,var(--color-ai)) hover:underline">
              {category.title}
            </Link>
          </Text>
          <Text variant="small">{contentCount(category, t)}</Text>
          {(category.isTest || category.isUpcoming || category.tags.length > 0 || category.lessons.total > 0) && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {category.lessons.total > 0 && (
                <Link
                  href={`${href}#lessons`}
                  style={hueVars(HUES.oceanBlue)}
                  className="sticker flex -rotate-1 items-center gap-1 rounded-full px-2.5 py-0.5 font-nunito text-xs font-extrabold transition hover:-translate-y-0.5"
                >
                  <BookOpenText className="h-3 w-3" aria-hidden />
                  {category.lessons.total === 1
                    ? t("admin_course_decks.lessons_badge_one", "1 lesson")
                    : t("admin_course_decks.lessons_badge", "{{count}} lessons", { count: category.lessons.total })}
                  {category.lessons.published < category.lessons.total && (
                    <span className="font-bold opacity-80">
                      {t("admin_course_decks.lessons_drafts", "· {{count}} in draft", {
                        count: category.lessons.total - category.lessons.published,
                      })}
                    </span>
                  )}
                </Link>
              )}
              {category.isUpcoming && (
                <span className="sticker flex -rotate-2 items-center gap-1 rounded-full px-2.5 py-0.5 font-nunito text-xs font-extrabold">
                  <Hourglass className="h-3 w-3" aria-hidden />
                  {t("admin_course_decks.upcoming_badge", "Upcoming")}
                </span>
              )}
              {category.isTest && (
                <span className="flex items-center gap-1 rounded-full border-2 border-dashed border-sumi/25 px-2.5 py-0.5 font-nunito text-xs font-extrabold text-sumi-soft">
                  <FlaskConical className="h-3 w-3" aria-hidden />
                  {t("admin_course_decks.test_badge", "Test")}
                </span>
              )}
              {category.tags.map((tag) => (
                <span
                  key={tag}
                  style={hueVars(HUES.lavender)}
                  className="rounded-full border-2 border-(--sticker-line) bg-(--sticker-wash) px-2.5 py-0.5 font-nunito text-xs font-extrabold text-(--sticker-ink) dark:text-(--sticker)"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>
        <DeckReadiness media={category.media} />
      </div>

      <DeckMediaRows media={category.media} />

      <div className="mt-auto flex items-center gap-2">
        <VisibilityToggle
          active={category.active}
          toggleAction={setCategoryActive.bind(null, category.id)}
          label={category.title}
        />
        <Link href={href} className={cn(OUTLINE_PILL, "ml-auto")}>
          {t("admin_course_decks.edit_deck", "Edit deck")}
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
        <DeckActionsMenu category={category} onSetStage={onSetStage} />
      </div>
    </article>
  );
}

// The starter deck (guests' first words, never chosen by learners — see
// getStarterWordIds) as one compact row above the live decks, its media
// folded away until asked for.
function StarterDeckPanel({
  category,
  courseSlug,
  onSetStage,
}: {
  category: AdminCategorySummary;
  courseSlug: string;
  onSetStage: (stage: DeckStage) => void;
}) {
  const t = useTranslations();
  const [expanded, setExpanded] = useState(false);
  const href = `/dashboard/admin/courses/${courseSlug}/categories/${category.id}`;

  return (
    <section style={hueVars(HUES.jadeGreen)} className={cn(CARD, "bg-(--sticker-wash)")}>
      <div className="flex flex-wrap items-center gap-3 p-3 sm:px-4">
        <Link href={href} tabIndex={-1} aria-hidden>
          <DeckCover category={category} className="h-14 w-14" />
        </Link>
        <div className="min-w-40 flex-1">
          <Text variant="h3" as="h2" className="font-nunito leading-snug font-black">
            <Link href={href} className="transition hover:text-(--sticker-ink) hover:underline">
              {category.title}
            </Link>
          </Text>
          <Text variant="small">
            {t("admin_course_decks.starter_summary", "{{count}} words · Guest preview", {
              count: category.vocabCount + category.grammarCount,
            })}
          </Text>
        </div>
        {/* Its controls, together — on their own line on a phone. */}
        <div className="ml-auto flex items-center gap-2">
          <VisibilityToggle
            active={category.active}
            toggleAction={setCategoryActive.bind(null, category.id)}
            label={category.title}
          />
          <button
            type="button"
            onClick={() => setExpanded((current) => !current)}
            aria-expanded={expanded}
            className={OUTLINE_PILL}
          >
            {t("admin_course_decks.media", "Media")}
            <ChevronDown className={cn("h-4 w-4 transition-transform", expanded && "rotate-180")} aria-hidden />
          </button>
          <DeckActionsMenu category={category} onSetStage={onSetStage} />
        </div>
      </div>
      {expanded && (
        <div className="flex items-center gap-4 border-t-2 border-dashed border-(--sticker-line) px-4 py-3">
          <div className="min-w-0 flex-1">
            <DeckMediaRows media={category.media} />
          </div>
          <DeckReadiness media={category.media} />
        </div>
      )}
    </section>
  );
}

// One of the page's deck sections — always shown with its title, so it's
// clear where a deck would go — with how ready its decks' media is overall
// (the same measure as each card's ring; see deckReadiness).
function DeckSection({
  title,
  hue,
  subtitle,
  empty,
  categories,
  courseSlug,
  onSetStage,
}: {
  title: string;
  // The section's cards' hue (none for test decks).
  hue?: string;
  subtitle?: string;
  empty: string;
  categories: AdminCategorySummary[];
  courseSlug: string;
  onSetStage: (id: string, stage: DeckStage) => void;
}) {
  const t = useTranslations();
  const percent = deckReadiness(sumMedia(categories));

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <Text variant="h2" className="flex items-center gap-2.5 font-nunito font-black">
            {title}
            <span
              style={hue ? hueVars(hue) : undefined}
              className={cn(
                "-rotate-3 rounded-full px-2.5 py-0.5 text-sm tabular-nums",
                hue ? "sticker" : "border-2 border-dashed border-sumi/25 text-sumi-soft",
              )}
            >
              {categories.length}
            </span>
          </Text>
          {subtitle && <Text variant="small">{subtitle}</Text>}
        </div>
        {categories.length > 0 && (
          <div className="flex shrink-0 items-center gap-2">
            <span className="text-xs font-semibold text-sumi-soft">
              {t("admin_course_decks.media_ready", "Media ready")}
            </span>
            <ReadinessRing
              percent={percent}
              label={t(
                "admin_course_decks.section_readiness_title",
                "{{percent}}% of media ready across these decks",
                { percent },
              )}
            />
          </div>
        )}
      </div>
      {categories.length === 0 ? (
        <Text variant="small" className="rounded-3xl border-2 border-dashed border-card-border px-4 py-6 text-center">
          {empty}
        </Text>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((category) => (
            <DeckCard
              key={category.id}
              category={category}
              courseSlug={courseSlug}
              onSetStage={(stage) => onSetStage(category.id, stage)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

// The admin course page's decks: the live decks' media, the starter deck,
// then the live, upcoming and test decks. Moving a deck between them (its ⋯
// menu) moves the card straight away via `useOptimistic`, then reconciles
// with the server once `setDeckStage`'s revalidation lands (or moves it back if the action
// fails).
export function AdminDeckGrid({
  categories,
  courseSlug,
}: {
  categories: AdminCategorySummary[];
  courseSlug: string;
}) {
  const t = useTranslations();
  const [, startTransition] = useTransition();
  const [optimisticCategories, setOptimisticStage] = useOptimistic(
    categories,
    (current, { id, stage }: { id: string; stage: DeckStage }) =>
      current.map((category) =>
        category.id === id
          ? { ...category, isTest: stage === "test", isUpcoming: stage === "upcoming" }
          : category,
      ),
  );

  const handleSetStage = (id: string, stage: DeckStage) => {
    startTransition(async () => {
      setOptimisticStage({ id, stage });
      await setDeckStage(id, stage);
    });
  };

  const starterDecks = optimisticCategories.filter((category) => category.isStarter);
  const decksIn = (stage: DeckStage) =>
    optimisticCategories.filter((category) => !category.isStarter && stageOf(category) === stage);
  const liveDecks = decksIn("live");
  const upcomingDecks = decksIn("upcoming");
  const testDecks = decksIn("test");

  return (
    <>
      {liveDecks.length > 0 && (
        <section className="flex flex-col gap-2">
          <Text variant="h2" className="font-nunito font-black">
            {t("admin_course_decks.media_overview", "Media across live decks")}
          </Text>
          <MediaOverview media={sumMedia(liveDecks)} />
        </section>
      )}

      {starterDecks.length > 0 ? (
        starterDecks.map((category) => (
          <StarterDeckPanel
            key={category.id}
            category={category}
            courseSlug={courseSlug}
            onSetStage={(stage) => handleSetStage(category.id, stage)}
          />
        ))
      ) : categories.length > 0 ? (
        <Text variant="small" className="rounded-3xl border-2 border-dashed border-card-border px-4 py-3">
          {t(
            "admin_course_decks.starter_deck_empty",
            "No starter deck yet — use “Make starter” in a deck's ⋯ menu below. Until there is one, guests can't start this course.",
          )}
        </Text>
      ) : null}

      <DeckSection
        title={t("admin_course_decks.live_decks", "Live decks")}
        hue={HUES.oceanBlue}
        empty={t("admin_course_decks.live_decks_empty", "No live decks yet.")}
        categories={liveDecks}
        courseSlug={courseSlug}
        onSetStage={handleSetStage}
      />
      <DeckSection
        title={t("admin_course_decks.upcoming_decks", "Upcoming decks")}
        hue={HUES.goldenOchre}
        subtitle={t(
          "admin_course_decks.upcoming_decks_subtitle",
          "Going live once they're finished — only admins can see them until then.",
        )}
        empty={t(
          "admin_course_decks.upcoming_decks_empty",
          "No upcoming decks. Use “Move to upcoming” in a deck's ⋯ menu.",
        )}
        categories={upcomingDecks}
        courseSlug={courseSlug}
        onSetStage={handleSetStage}
      />
      <DeckSection
        title={t("admin_course_decks.test_decks", "Test decks")}
        subtitle={t("admin_course_decks.test_decks_subtitle", "Only admins can see these — they'll never go live.")}
        empty={t("admin_course_decks.test_decks_empty", "No test decks.")}
        categories={testDecks}
        courseSlug={courseSlug}
        onSetStage={handleSetStage}
      />
    </>
  );
}
