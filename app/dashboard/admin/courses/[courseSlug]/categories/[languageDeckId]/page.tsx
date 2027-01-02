import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import {
  Check,
  Copy,
  Eye,
  FileSpreadsheet,
  FileX2,
  Flag,
  ImageOff,
  Link2,
  ListChecks,
  Pencil,
  Plus,
  Volume2,
} from "lucide-react";
import {
  getCourseLessonSlugs,
  requireAdminProfile,
  getAdminCategoryWords,
  getDeckRecordingItems,
  getMoveTargetDecks,
  getRecordingFlags,
} from "@/lib/dal";
import { previewWordLesson, setWordActive } from "@/lib/actions/admin-content";
import { LessonButton } from "@/components/vocab/word-lesson";
import { PreviewReviewButton } from "@/components/admin/preview-review-button";
import { PatternChart } from "@/components/vocab/pattern-chart";
import { parsePattern } from "@/lib/grammar-pattern";
import { plainTerm } from "@/lib/grammar-marks";
import { DeleteWordButton } from "@/components/admin/delete-word-button";
import { WordMediaSlots } from "@/components/admin/word-media-slots";
import { GenerateWordImage } from "@/components/admin/generate-word-image";
import { RecordDeckAudio } from "@/components/admin/record-deck-audio";
import { RecordingFlagList } from "@/components/admin/recording-flag-list";
import {
  WordBatchSelection,
  WordSelectCheckbox,
} from "@/components/admin/word-batch-selection";
import { DeckMediaSummary } from "@/components/admin/deck-media-summary";
import { ImageLightbox } from "@/components/ui/image-lightbox";
import { imageUrl } from "@/lib/bunny";
import { prisma } from "@/lib/prisma";
import { WordImage } from "@/components/ui/word-image";
import { VisibilityToggle } from "@/components/ui/visibility-toggle";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { PageTitle } from "@/components/ui/page-heading";
import { HUES, hueVars } from "@/components/ui/hue";
import { STICKER_PILL } from "@/components/ui/sticker-card";
import { getTranslator } from "@/lib/i18n/server";
import { cn, getContrastTextClass } from "@/lib/utils";
import { Text } from "@/components/ui/text";

// Whether a word's uploaded picture is an SVG — flagged on its card.
function isSvgImage(imageKey: string | null): boolean {
  return Boolean(imageKey?.toLowerCase().endsWith(".svg"));
}

// A second action beside a solid sticker one: outlined in its hue.
const OUTLINE_PILL =
  "inline-flex items-center gap-1.5 rounded-full border-2 border-(--sticker-line-strong) bg-raised px-3.5 py-1.5 font-nunito text-sm font-extrabold text-(--sticker-ink) transition hover:-translate-y-0.5 hover:bg-(--sticker-wash) dark:text-(--sticker)";

// A word card's small actions — icon buttons, in the card's hue.
const SMALL_PILL =
  "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-(--sticker-line) bg-raised font-nunito text-xs font-extrabold text-(--sticker-ink) transition hover:-translate-y-0.5 hover:bg-(--sticker-wash) dark:text-(--sticker)";

type PageProps = {
  params: Promise<{ courseSlug: string; languageDeckId: string }>;
  // `?missing=image` shows only the words still without a picture;
  // `?missing=svg` only those whose picture isn't an SVG yet.
  searchParams: Promise<{ missing?: string }>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { languageDeckId } = await params;
  const { languageDeck } = await getAdminCategoryWords(languageDeckId);
  return { title: `${languageDeck.title} — Donguri` };
}

export default async function AdminCategoryWordsPage({
  params,
  searchParams,
}: PageProps) {
  await requireAdminProfile();
  const [{ courseSlug, languageDeckId }, { missing }] = await Promise.all([
    params,
    searchParams,
  ]);
  const filter: "all" | "image" | "svg" =
    missing === "image" || missing === "svg" ? missing : "all";
  const [
    { languageDeck, course, words },
    recordingItems,
    moveTargets,
    lessonSlugs,
    recordingFlags,
  ] = await Promise.all([
    getAdminCategoryWords(languageDeckId),
    getDeckRecordingItems(languageDeckId),
    getMoveTargetDecks(languageDeckId),
    // Each live word's public lesson page (see getCourseLessonSlugs).
    getCourseLessonSlugs(courseSlug),
    // Flagged as reading oddly while recording (see RecordDeckAudio).
    getRecordingFlags(languageDeckId),
  ]);
  const { t } = await getTranslator();

  if (course.slug !== courseSlug) {
    redirect(`/dashboard/admin/courses/${courseSlug}`);
  }

  const exampleRecordings = recordingItems.filter(
    (item) => item.target === "example",
  );
  const withoutImage = words.filter((word) => !word.imageKey);
  const notSvg = words.filter(
    (word) => word.imageKey && !isSvgImage(word.imageKey),
  );
  const shownWords =
    filter === "image" ? withoutImage : filter === "svg" ? notSvg : words;

  // Words in other decks using the very same picture file (a deck copied
  // to another course shares its images), by file — so replacing one can
  // ask whether to replace it everywhere.
  const imageKeys = [
    ...new Set(words.flatMap((word) => (word.imageKey ? [word.imageKey] : []))),
  ];
  const sharing = imageKeys.length
    ? await prisma.word.findMany({
        where: {
          imageKey: { in: imageKeys },
          languageDeckId: { not: languageDeckId },
        },
        select: {
          imageKey: true,
          term: true,
          languageDeck: {
            select: { title: true, course: { select: { title: true } } },
          },
        },
      })
    : [];
  const sharedImages = new Map<
    string,
    { course: string; deck: string; term: string }[]
  >();
  for (const other of sharing) {
    const list = sharedImages.get(other.imageKey!) ?? [];
    list.push({
      course: other.languageDeck.course.title,
      deck: other.languageDeck.title,
      term: other.term,
    });
    sharedImages.set(other.imageKey!, list);
  }

  const deckPath = `/dashboard/admin/courses/${courseSlug}/categories/${languageDeckId}`;

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        items={[
          {
            href: "/dashboard",
            label: t("breadcrumbs.dashboard", "Dashboard"),
          },
          {
            href: "/dashboard/admin",
            label: t("admin_hub.title", "Admin"),
          },
          {
            href: "/dashboard/admin/courses",
            label: t("admin_courses.title", "Course content"),
          },
          {
            href: `/dashboard/admin/courses/${courseSlug}`,
            label: course.title,
          },
          { label: languageDeck.title },
        ]}
      />

      {/* The deck: its cover as a tilted sticker, title, subheading and
          description, and what can be done with it. */}
      <section
        style={hueVars(HUES.goldenOchre)}
        className="flex flex-col gap-5 rounded-4xl border-2 border-(--sticker-line) bg-raised p-5 shadow-[4px_6px_0_0_var(--sticker-line)] sm:flex-row sm:items-center sm:p-6"
      >
        {languageDeck.coverImage && (
          <div
            className="w-full shrink-0 -rotate-2 overflow-hidden rounded-3xl border-2 border-(--sticker-ink) shadow-[3px_4px_0_0_var(--sticker-ink)] sm:w-56"
            style={
              languageDeck.bgColor
                ? { backgroundColor: languageDeck.bgColor }
                : undefined
            }
          >
            <WordImage
              src={languageDeck.coverImage}
              alt=""
              className="h-36 w-full object-cover"
            />
          </div>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div>
            <PageTitle className="font-nunito font-black">
              {languageDeck.title}
            </PageTitle>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="sticker -rotate-2 rounded-full px-3 py-0.5 font-nunito text-xs font-black">
                {course.title}
              </span>
              {languageDeck.subheading && (
                <span
                  style={hueVars(HUES.lavender)}
                  className="rounded-full border-2 border-(--sticker-line) bg-(--sticker-wash) px-3 py-0.5 font-nunito text-xs font-extrabold text-(--sticker-ink) dark:text-(--sticker)"
                >
                  {languageDeck.subheading}
                </span>
              )}
            </div>
          </div>
          {languageDeck.description && (
            <Text variant="small" className="max-w-2xl">
              {languageDeck.description}
            </Text>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`${deckPath}/words/new`}
              style={hueVars(HUES.jadeGreen)}
              className={STICKER_PILL}
            >
              <Plus aria-hidden className="h-4 w-4" strokeWidth={2.5} />
              {t("admin_category_words.add_word", "Add word")}
            </Link>
            <Link
              href={`${deckPath}/edit`}
              style={hueVars(HUES.oceanBlue)}
              className={OUTLINE_PILL}
            >
              <Pencil aria-hidden className="h-4 w-4" />
              {t("admin_category_words.edit_deck", "Edit deck")}
            </Link>
            <Link
              href={`${deckPath}/import`}
              style={hueVars(HUES.lavender)}
              className={OUTLINE_PILL}
            >
              <Copy aria-hidden className="h-4 w-4" />
              {t("admin_category_words.import", "Import from another course")}
            </Link>
            <Link
              href={`${deckPath}/import-spreadsheet`}
              style={hueVars(HUES.lavender)}
              className={OUTLINE_PILL}
            >
              <FileSpreadsheet aria-hidden className="h-4 w-4" />
              {t(
                "admin_category_words.import_spreadsheet",
                "Import from spreadsheet",
              )}
            </Link>
          </div>
        </div>
      </section>

      {words.length > 0 && (
        <DeckMediaSummary
          words={words}
          sentences={{
            total: exampleRecordings.length,
            female: exampleRecordings.filter((item) => item.audio.female)
              .length,
            male: exampleRecordings.filter((item) => item.audio.male).length,
          }}
          t={t}
        />
      )}

      {/* Recording the deck's words and example sentences, one voice at a
          time (see RecordDeckAudio). */}
      {recordingItems.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <RecordDeckAudio
            items={recordingItems}
            voice="female"
            deckTitle={languageDeck.title}
          />
          <RecordDeckAudio
            items={recordingItems}
            voice="male"
            deckTitle={languageDeck.title}
          />
        </div>
      )}

      {/* This deck's words and sentences flagged while recording — left out
          of recording until they're fixed and unflagged. */}
      {recordingFlags.length > 0 && (
        <section
          style={hueVars(HUES.raspberry)}
          className="flex flex-col gap-3 rounded-4xl border-2 border-(--sticker-line) bg-(--sticker-wash) p-5 shadow-[3px_4px_0_0_var(--sticker-line)]"
        >
          <div className="flex items-center gap-2.5">
            <span className="sticker flex h-8 w-8 shrink-0 -rotate-6 items-center justify-center rounded-lg">
              <Flag aria-hidden className="h-4 w-4" strokeWidth={2.5} />
            </span>
            <h2 className="font-nunito text-base font-black text-sumi">
              {t(
                "admin_recording_flags.deck_heading",
                "Flagged for recording ({{count}})",
                {
                  count: recordingFlags.length,
                },
              )}
            </h2>
          </div>
          <RecordingFlagList flags={recordingFlags} t={t} showDeck={false} />
        </section>
      )}

      {/* Narrow the list to the words still needing a picture, or an SVG
          version of theirs — and back to all of them. Sticker chips: the
          chosen one solid in its hue. */}
      {words.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              {
                key: "all",
                hue: HUES.jadeGreen,
                label: t(
                  "admin_category_words.filter_all",
                  "All words ({{count}})",
                  { count: words.length },
                ),
                Icon: null,
              },
              {
                key: "image",
                hue: HUES.raspberry,
                label: t(
                  "admin_category_words.filter_missing_image",
                  "Missing image ({{count}})",
                  { count: withoutImage.length },
                ),
                Icon: ImageOff,
              },
              {
                key: "svg",
                hue: HUES.goldenOchre,
                label: t(
                  "admin_category_words.filter_not_svg",
                  "Not SVG ({{count}})",
                  { count: notSvg.length },
                ),
                Icon: FileX2,
              },
            ] as const
          ).map(({ key, hue, label, Icon }) => {
            const active = filter === key;
            return (
              <Link
                key={key}
                href={`${deckPath}${key === "all" ? "" : `?missing=${key}`}`}
                aria-current={active ? "page" : undefined}
                style={hueVars(hue)}
                className={cn(
                  "inline-flex h-9 items-center gap-1.5 rounded-full px-4 font-nunito text-sm font-extrabold transition",
                  active
                    ? "sticker"
                    : "border-2 border-(--sticker-line) bg-raised text-(--sticker-ink) hover:-translate-y-0.5 hover:bg-(--sticker-wash) dark:text-(--sticker)",
                )}
              >
                {Icon && (
                  <Icon aria-hidden className="h-4 w-4" strokeWidth={2.5} />
                )}
                {label}
              </Link>
            );
          })}
        </div>
      )}

      {filter !== "all" && shownWords.length === 0 && (
        <Text
          variant="body"
          tone="muted"
          style={hueVars(HUES.jadeGreen)}
          className="rounded-4xl border-2 border-dashed border-(--sticker-line) bg-(--sticker-wash) p-6 text-center font-semibold"
        >
          {filter === "image"
            ? t(
                "admin_category_words.all_have_images",
                "Every word in this deck has an image. 🎉",
              )
            : t(
                "admin_category_words.all_svg",
                "Every image in this deck is an SVG. 🎉",
              )}
        </Text>
      )}

      {words.length === 0 ? (
        <Text variant="body" tone="muted">
          {t("admin_category_words.no_words", "No words yet.")}
        </Text>
      ) : (
        // A grid rather than one long single-column stack — with a deck's
        // worth of imported words (spreadsheet imports easily run to the
        // hundreds), a single column meant scrolling through a very tall
        // page to find anything. Words can be ticked to draw their
        // pictures together (see WordBatchSelection).
        <WordBatchSelection
          courseSlug={courseSlug}
          deckTitle={languageDeck.title}
          words={words
            .filter((word) => word.path === "vocab")
            .map((word) => ({
              id: word.id,
              term: word.term,
              hasSvg: isSvgImage(word.imageKey),
            }))}
          shownIds={shownWords
            .filter((word) => word.path === "vocab")
            .map((word) => word.id)}
          moveTargets={moveTargets}
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {shownWords.map((word) => (
              <div
                key={word.id}
                // The course page's duplicate list links here (see DuplicateWords).
                id={`word-${word.id}`}
                // Vocab cards blue, grammar lavender; a hidden word's rim
                // dashed. Ticked for a batch: the rim goes solid in the ink.
                style={hueVars(
                  word.path === "grammar" ? HUES.lavender : HUES.oceanBlue,
                )}
                className={cn(
                  "flex scroll-mt-20 flex-col gap-2 rounded-2xl border-2 border-(--sticker-line) bg-raised p-3 shadow-[2px_3px_0_0_var(--sticker-line)] transition target:border-(--sticker-ink) target:ring-4 target:ring-kin/50 has-[[data-word-select]:checked]:border-(--sticker-ink) has-[[data-word-select]:checked]:bg-(--sticker-wash) has-[[data-word-select]:checked]:shadow-[3px_4px_0_0_var(--sticker-ink)]",
                  !word.active && "border-dashed",
                )}
              >
                <div className="flex items-center gap-3">
                  {word.path === "vocab" && (
                    <WordSelectCheckbox
                      wordId={word.id}
                      label={`${word.term} — ${word.translation}`}
                    />
                  )}
                  {/* An uploaded picture opens full size; the naming-convention
                      fallback may not exist, so it stays a plain thumbnail. */}
                  {word.imageKey ? (
                    <ImageLightbox
                      src={imageUrl(word.imageKey)}
                      alt={word.term}
                      className="shrink-0"
                    >
                      <WordImage
                        src={imageUrl(word.imageKey)}
                        alt={word.term}
                        className={cn(
                          "h-11 w-11 -rotate-3 rounded-lg border-2 object-cover",
                          // An SVG upload (crisp at any size) gets a gold frame.
                          isSvgImage(word.imageKey)
                            ? "border-kin"
                            : "border-(--sticker-line)",
                        )}
                      />
                    </ImageLightbox>
                  ) : (
                    // No uploaded picture: a dashed red placeholder, hard to miss
                    // when scanning a deck for what still needs one.
                    <span
                      title={t("admin_category_words.no_image", "No image")}
                      style={hueVars(HUES.raspberry)}
                      className="flex h-11 w-11 shrink-0 -rotate-3 items-center justify-center rounded-lg border-2 border-dashed border-(--sticker-line-strong) bg-(--sticker-wash) text-(--sticker)"
                    >
                      <ImageOff aria-hidden className="h-4 w-4" />
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="flex min-w-0 items-center gap-2">
                      {/* A grammar pattern drawn as on its lesson — "&&&"
                          parts green, "$$" parts dashed — small. */}
                      {parsePattern(word.term) ? (
                        <h2 className="min-w-0 font-nunito leading-tight">
                          <PatternChart term={word.term} size="sm" />
                          <span className="mt-1 block truncate text-xs font-bold text-sumi-soft">
                            {word.translation}
                          </span>
                        </h2>
                      ) : (
                        <h2 className="truncate font-nunito text-sm leading-tight font-black text-sumi">
                          {plainTerm(word.term)}{" "}
                          <span className="font-bold text-sumi-soft">
                            — {word.translation}
                          </span>
                        </h2>
                      )}
                      {isSvgImage(word.imageKey) && (
                        <span
                          style={hueVars(HUES.goldenOchre)}
                          className="sticker inline-flex shrink-0 rotate-2 items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-black"
                        >
                          <Check
                            aria-hidden
                            className="h-3 w-3"
                            strokeWidth={3}
                          />
                          {t("admin_category_words.svg", "SVG")}
                        </span>
                      )}
                    </div>
                    {word.romanization && (
                      <Text variant="small" className="truncate">
                        {word.romanization}
                      </Text>
                    )}
                    {/* How often learners have listened to it. */}
                    <Text
                      variant="caption"
                      className="flex items-center gap-1"
                      title={t(
                        "admin_category_words.listens_breakdown",
                        "Female recording {{female}} · Male recording {{male}} · Browser voice {{speech}}",
                        word.listens,
                      )}
                    >
                      <Volume2 aria-hidden className="h-3.5 w-3.5" />
                      {t("admin_category_words.listens", "{{count}} listens", {
                        count:
                          word.listens.female +
                          word.listens.male +
                          word.listens.speech,
                      })}
                      {word.listens.female +
                        word.listens.male +
                        word.listens.speech >
                        0 && (
                        <span className="text-sumi-soft/70">
                          · ♀ {word.listens.female} · ♂ {word.listens.male} · 🗣{" "}
                          {word.listens.speech}
                        </span>
                      )}
                    </Text>
                    {(word.category ||
                      word.wordType ||
                      word.secondaryWordType) && (
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        {word.category && (
                          <span
                            className={cn(
                              "inline-flex items-center rounded-full px-2 py-px text-[11px] font-bold",
                              getContrastTextClass(word.category.color),
                            )}
                            style={{ backgroundColor: word.category.color }}
                          >
                            {word.category.name}
                          </span>
                        )}
                        {[word.wordType, word.secondaryWordType].map(
                          (type) =>
                            type && (
                              <span
                                key={type}
                                className="inline-flex items-center rounded-full border border-(--sticker-line) bg-(--sticker-wash) px-2 py-px text-[11px] font-bold text-(--sticker-ink) dark:text-(--sticker)"
                              >
                                {type.replace(/_/g, " ")}
                              </span>
                            ),
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Its picture and recordings, uploaded right here — no
                    need to open the word. */}
                <WordMediaSlots
                  wordId={word.id}
                  term={word.term}
                  imageUrl={word.imageKey ? imageUrl(word.imageKey) : null}
                  sharedImageWith={
                    word.imageKey ? (sharedImages.get(word.imageKey) ?? []) : []
                  }
                  audio={word.audio}
                />
                {/* The recordings' bunny.net keys — the word's, then each
                    example sentence's — to find a file in storage. */}
                {(word.audioKeys.female ||
                  word.audioKeys.male ||
                  word.exampleAudioKeys.length > 0) && (
                  <div className="flex flex-col gap-1.5">
                    <AudioKeyLines keys={word.audioKeys} />
                    {word.exampleAudioKeys.map((example) => (
                      <div key={example.id} className="flex min-w-0 flex-col">
                        <Text
                          variant="caption"
                          className="truncate font-semibold"
                          title={example.en}
                        >
                          “{example.en}”
                        </Text>
                        <AudioKeyLines keys={example} />
                      </div>
                    ))}
                  </div>
                )}

                <GenerateWordImage wordId={word.id} term={word.term} />

                {word.exampleSentence && (
                  <Text variant="caption" className="line-clamp-1">
                    {word.exampleSentence}
                  </Text>
                )}

                <div className="mt-auto flex items-center gap-1.5 border-t-2 border-dashed border-(--sticker-line) pt-2">
                  {/* How it looks in Learn, in the same dialog the quizzes
                      use for "See the lesson". */}
                  <LessonButton
                    courseSlug={courseSlug}
                    wordId={word.id}
                    load={previewWordLesson.bind(null, word.id)}
                    showDeck
                    className={SMALL_PILL}
                  >
                    <Eye aria-hidden className="h-4 w-4" />
                    <span className="sr-only">
                      {t("admin_category_words.preview", "Preview")}
                    </span>
                  </LessonButton>
                  {/* How it's asked in review, answered without saving. */}
                  <PreviewReviewButton
                    wordId={word.id}
                    term={plainTerm(word.term)}
                    courseSlug={courseSlug}
                    className={SMALL_PILL}
                  />
                  {/* The shareable lesson page — only live words in live,
                      non-test decks have one (see getPublicLesson). */}
                  {lessonSlugs.has(word.id) ? (
                    <a
                      href={`/courses/${courseSlug}/lessons/${encodeURIComponent(lessonSlugs.get(word.id)!)}`}
                      target="_blank"
                      rel="noopener"
                      title={t(
                        "admin_category_words.public_lesson",
                        "Public lesson",
                      )}
                      className={SMALL_PILL}
                    >
                      <Link2 aria-hidden className="h-4 w-4" />
                      <span className="sr-only">
                        {t(
                          "admin_category_words.public_lesson",
                          "Public lesson",
                        )}
                      </span>
                    </a>
                  ) : (
                    <span
                      title={t(
                        "admin_category_words.public_lesson_unavailable",
                        "Only words that are live, in a live deck that isn't a test deck, have a public lesson page.",
                      )}
                      className={cn(
                        SMALL_PILL,
                        "cursor-not-allowed opacity-50 hover:translate-y-0 hover:bg-raised",
                      )}
                    >
                      <Link2 aria-hidden className="h-4 w-4" />
                      <span className="sr-only">
                        {t(
                          "admin_category_words.public_lesson",
                          "Public lesson",
                        )}
                      </span>
                    </span>
                  )}
                  <Link
                    href={`${deckPath}/words/${word.id}/quiz`}
                    title={t("admin_category_words.quiz", "Quiz")}
                    className={SMALL_PILL}
                  >
                    <ListChecks aria-hidden className="h-4 w-4" />
                    <span className="sr-only">
                      {t("admin_category_words.quiz", "Quiz")}
                    </span>
                  </Link>
                  <Link
                    href={`${deckPath}/words/${word.id}/edit`}
                    title={t("admin_category_words.edit", "Edit")}
                    className={SMALL_PILL}
                  >
                    <Pencil aria-hidden className="h-4 w-4" />
                    <span className="sr-only">
                      {t("admin_category_words.edit", "Edit")}
                    </span>
                  </Link>
                  <div className="ml-auto flex items-center gap-2">
                    <VisibilityToggle
                      active={word.active}
                      toggleAction={setWordActive.bind(null, word.id)}
                      label={`${word.term} — ${word.translation}`}
                    />
                    <DeleteWordButton
                      wordId={word.id}
                      label={`${word.term} — ${word.translation}`}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </WordBatchSelection>
      )}
    </div>
  );
}

// A recording's bunny.net keys, one line per voice that has one. The key
// is cut short to fit the card; hover shows it all, one click selects it.
function AudioKeyLines({
  keys,
}: {
  keys: { female: string | null; male: string | null };
}) {
  return (
    <>
      {(
        [
          ["♀", keys.female],
          ["♂", keys.male],
        ] as const
      ).map(
        ([symbol, key]) =>
          key && (
            <Text
              key={symbol}
              variant="caption"
              title={key}
              className="flex min-w-0 items-center gap-1"
            >
              <span aria-hidden>{symbol}</span>
              <code className="min-w-0 truncate font-mono text-[11px] select-all">
                {key}
              </code>
            </Text>
          ),
      )}
    </>
  );
}
