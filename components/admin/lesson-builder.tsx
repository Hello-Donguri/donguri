"use client";

import { useEffect, useEffectEvent, useMemo, useRef, useState, useTransition } from "react";
import { Reorder, useDragControls } from "framer-motion";
import {
  ArrowDown,
  ArrowUp,
  AudioLines,
  ChevronRight,
  BookmarkPlus,
  Eye,
  Lightbulb,
  GripVertical,
  Heading,
  ListChecks,
  Pencil,
  Plus,
  Save,
  Table2,
  Trash2,
  Type,
  X,
  type LucideIcon,
} from "lucide-react";
import { useLocale, useTranslations } from "@/components/i18n/locale-provider";
import { LessonAudioRecorder } from "@/components/admin/lesson-audio-recorder";
import { LessonPlayer } from "@/components/lessons/lesson-player";
import { Button } from "@/components/ui/button";
import { HUES, hueVars } from "@/components/ui/hue";
import { saveLesson } from "@/lib/actions/lesson-admin";
import {
  LESSON_BLOCK_TYPES,
  emptyBlock,
  emptyPracticeSet,
  emptyQuestion,
  newBlockId,
  playableQuestion,
  splitLeadHeading,
  type LessonBlock,
  type LessonBlockType,
  type LessonDraft,
  type LessonPracticeSet,
  type LessonQuestion,
  type LessonTestBlock,
  type LessonTranslationsBlock,
} from "@/lib/lesson-types";
import { cn } from "@/lib/utils";

const BLOCK_STYLE: Record<LessonBlockType, { icon: LucideIcon; hue: string }> = {
  heading: { icon: Heading, hue: HUES.raspberry },
  text: { icon: Type, hue: HUES.jadeGreen },
  translations: { icon: Table2, hue: HUES.oceanBlue },
  audio: { icon: AudioLines, hue: HUES.tangerine },
  test: { icon: ListChecks, hue: HUES.lavender },
};

const INPUT =
  "w-full min-w-0 rounded-xl border-2 border-card-border bg-washi px-3 py-2 text-sumi outline-none transition placeholder:text-sumi-soft/50 focus:border-(--sticker-line-strong)";

const SMALL_PILL =
  "inline-flex items-center gap-1.5 rounded-full border-2 border-(--sticker-line) bg-raised px-3 py-1 font-nunito text-xs font-extrabold text-(--sticker-ink) transition hover:-translate-y-0.5 hover:bg-(--sticker-wash) disabled:pointer-events-none disabled:opacity-40 dark:text-(--sticker)";

const ICON_BUTTON =
  "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sumi-soft transition hover:bg-(--sticker-wash) hover:text-(--sticker-ink) disabled:pointer-events-none disabled:opacity-30";

// The lesson builder: the lesson's blocks — titles, text in both
// languages, translation lists, recordings, little tests and "Test
// yourself" practice — added from the palette, dragged into order by
// their handles and edited in place; under them its review cards, the
// questions that go into the review queue when it's finished; beside them
// its settings (title, XP, published). "Preview" plays it as a learner
// sees it. Nothing's saved until Save (or ⌘S).
export function LessonBuilder({
  lessonId,
  initial,
  initialAudioUrls,
  course,
}: {
  lessonId: string;
  initial: LessonDraft;
  initialAudioUrls: Record<string, string>;
  course: { slug: string; targetLanguage: string; sourceLanguage: string };
}) {
  const t = useTranslations();
  const locale = useLocale();
  const [draft, setDraft] = useState(initial);
  const [audioUrls, setAudioUrls] = useState(initialAudioUrls);
  const [dirty, setDirty] = useState(false);
  const [mode, setMode] = useState<"edit" | "preview">("edit");
  const [status, setStatus] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [saving, startSaving] = useTransition();
  const listEndRef = useRef<HTMLDivElement>(null);

  const languages = useMemo(() => {
    const names = new Intl.DisplayNames([locale], { type: "language" });
    return {
      target: names.of(course.targetLanguage) ?? course.targetLanguage,
      source: names.of(course.sourceLanguage) ?? course.sourceLanguage,
    };
  }, [locale, course.targetLanguage, course.sourceLanguage]);

  function update(next: Partial<LessonDraft>) {
    setDraft((current) => ({ ...current, ...next }));
    setDirty(true);
    setStatus(null);
  }

  function setBlocks(blocks: LessonBlock[]) {
    update({ blocks });
  }

  function updateBlock(block: LessonBlock) {
    setBlocks(draft.blocks.map((item) => (item.id === block.id ? block : item)));
  }

  function addBlock(type: LessonBlockType) {
    setBlocks([...draft.blocks, emptyBlock(type)]);
    setMode("edit");
    window.setTimeout(() => listEndRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
  }

  function moveBlock(index: number, by: -1 | 1) {
    const blocks = [...draft.blocks];
    const [block] = blocks.splice(index, 1);
    blocks.splice(index + by, 0, block);
    setBlocks(blocks);
  }

  function save() {
    startSaving(async () => {
      const result = await saveLesson(lessonId, draft).catch(() => ({
        ok: false as const,
        error: t("admin_lessons.save_failed", "That didn't save. Try again."),
      }));
      if (result.ok) {
        setDraft((current) => ({ ...current, reviewCards: result.reviewCards }));
        setDirty(false);
        setStatus({ tone: "ok", text: t("admin_lessons.saved", "Saved") });
      } else {
        setStatus({ tone: "error", text: result.error });
      }
    });
  }

  // ⌘S / Ctrl+S saves; leaving with unsaved changes asks first.
  const onSaveKey = useEffectEvent(() => save());
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        onSaveKey();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const onLeave = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty]);

  // As the learner's page shows it: an opening title block repeating the
  // lesson's title folded into the title.
  const preview = splitLeadHeading(draft.title, draft.blocks);

  const cards = draft.reviewCards.filter(playableQuestion).length;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-4">
        {/* Edit / Preview */}
        <div className="flex items-center gap-2">
          {(["edit", "preview"] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setMode(value)}
              style={hueVars(HUES.oceanBlue)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 font-nunito text-sm font-extrabold transition",
                mode === value
                  ? "sticker"
                  : "border-2 border-(--sticker-line) bg-raised text-(--sticker-ink) hover:bg-(--sticker-wash) dark:text-(--sticker)",
              )}
            >
              {value === "edit" ? <Pencil aria-hidden className="h-4 w-4" /> : <Eye aria-hidden className="h-4 w-4" />}
              {value === "edit" ? t("admin_lessons.edit_mode", "Build") : t("admin_lessons.preview_mode", "Preview")}
            </button>
          ))}
        </div>

        {mode === "preview" ? (
          <div className="rounded-4xl border-2 border-dashed border-card-border p-4 sm:p-6">
            <h1 className="font-nunito text-3xl font-black text-sumi">{draft.title}</h1>
            {preview.subtitle && (
              <p className="mt-1 font-nunito text-lg font-bold text-sumi-soft">{preview.subtitle}</p>
            )}
            <div className="mb-5" />
            <LessonPlayer
              preview
              lesson={{
                id: lessonId,
                title: draft.title,
                xpReward: draft.xpReward,
                requireAllCorrect: draft.requireAllCorrect,
                blocks: preview.blocks,
                practice: draft.practice,
                audioUrls,
                reviewItems: cards,
              }}
            />
          </div>
        ) : (
          <>
            {draft.blocks.length === 0 && (
              <p className="rounded-4xl border-2 border-dashed border-card-border px-4 py-12 text-center font-nunito font-bold text-sumi-soft">
                {t("admin_lessons.no_blocks", "Add a block from the palette to start building.")}
              </p>
            )}
            <Reorder.Group axis="y" values={draft.blocks} onReorder={setBlocks} className="flex flex-col gap-4">
              {draft.blocks.map((block, index) => (
                <BlockCard
                  key={block.id}
                  block={block}
                  first={index === 0}
                  last={index === draft.blocks.length - 1}
                  onMove={(by) => moveBlock(index, by)}
                  onRemove={() => setBlocks(draft.blocks.filter((item) => item.id !== block.id))}
                >
                  <BlockEditor
                    block={block}
                    languages={languages}
                    audioUrl={block.type === "audio" && block.audioKey ? audioUrls[block.audioKey] ?? null : null}
                    onAudio={(audio) => {
                      if (block.type !== "audio") return;
                      if (audio) setAudioUrls((current) => ({ ...current, [audio.key]: audio.url }));
                      updateBlock({ ...block, audioKey: audio?.key ?? null });
                    }}
                    onChange={updateBlock}
                  />
                </BlockCard>
              ))}
            </Reorder.Group>
            <div ref={listEndRef} />
            <Palette onAdd={addBlock} />
            <PracticeEditor
              sets={draft.practice}
              languages={languages}
              onChange={(practice) => update({ practice })}
            />
            <ReviewCardsEditor
              cards={draft.reviewCards}
              languages={languages}
              onChange={(reviewCards) => update({ reviewCards })}
            />
          </>
        )}
      </div>

      {/* Settings and Save — beside the blocks. */}
      <aside className="flex flex-col gap-4 lg:sticky lg:top-24">
        <section
          style={hueVars(HUES.goldenOchre)}
          className="flex flex-col gap-3 rounded-4xl border-2 border-(--sticker-line) bg-raised p-5 shadow-[3px_4px_0_0_var(--sticker-line)]"
        >
          <label className="flex flex-col gap-1">
            <span className="text-sm font-bold text-sumi-soft">{t("admin_lessons.title", "Lesson title")}</span>
            <input className={INPUT} value={draft.title} onChange={(event) => update({ title: event.target.value })} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-bold text-sumi-soft">
              {t("admin_lessons.title_source", "Title in {{language}} (optional)", { language: languages.source })}
            </span>
            <input
              className={INPUT}
              value={draft.titleSource ?? ""}
              onChange={(event) => update({ titleSource: event.target.value })}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-bold text-sumi-soft">{t("admin_lessons.xp", "XP for finishing")}</span>
            <input
              className={INPUT}
              type="number"
              min={0}
              max={1000}
              step={5}
              value={draft.xpReward}
              onChange={(event) =>
                update({ xpReward: Math.max(0, Math.min(1000, Math.round(Number(event.target.value) || 0))) })
              }
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border-2 border-(--sticker-line) bg-(--sticker-wash) px-3 py-2">
            <span>
              <span className="block font-nunito font-extrabold text-sumi">
                {draft.published ? t("admin_lessons.published", "Published") : t("admin_lessons.draft", "Draft")}
              </span>
              <span className="block text-xs text-sumi-soft">
                {draft.published
                  ? t("admin_lessons.published_hint_course", "Learners can see it on the course's Lessons page.")
                  : t("admin_lessons.draft_hint", "Only admins can see it.")}
              </span>
            </span>
            <input
              type="checkbox"
              checked={draft.published}
              onChange={(event) => update({ published: event.target.checked })}
              className="h-5 w-5 accent-(--sticker)"
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border-2 border-(--sticker-line) bg-(--sticker-wash) px-3 py-2">
            <span>
              <span className="block font-nunito font-extrabold text-sumi">
                {t("admin_lessons.require_all", "All answers right to finish")}
              </span>
              <span className="block text-xs text-sumi-soft">
                {draft.requireAllCorrect
                  ? t("admin_lessons.require_all_on", "Wrong answers are retried until they're right, then the XP is earned.")
                  : t("admin_lessons.require_all_off", "Learners can finish (and earn the XP) whatever they score.")}
              </span>
            </span>
            <input
              type="checkbox"
              checked={draft.requireAllCorrect}
              onChange={(event) => update({ requireAllCorrect: event.target.checked })}
              className="h-5 w-5 shrink-0 accent-(--sticker)"
            />
          </label>
          <Button onClick={save} disabled={saving || !dirty} fullWidth>
            <Save aria-hidden className="h-4 w-4" />
            {saving ? t("common.please_wait", "Please wait…") : t("admin_lessons.save", "Save")}
          </Button>
          <p
            className={cn(
              "min-h-5 text-center text-sm font-semibold",
              status?.tone === "error" ? "text-shu" : "text-sumi-soft",
            )}
          >
            {status?.text ?? (dirty ? t("admin_lessons.unsaved", "Unsaved changes") : "")}
          </p>
        </section>
      </aside>
    </div>
  );
}

// --- Blocks ---------------------------------------------------------------------

function Palette({ onAdd }: { onAdd: (type: LessonBlockType) => void }) {
  const t = useTranslations();
  const names = useBlockNames();
  return (
    <div className="flex flex-col gap-2 rounded-4xl border-2 border-dashed border-card-border p-4">
      <p className="font-nunito text-sm font-black text-sumi-soft">{t("admin_lessons.add_block", "Add a block")}</p>
      <div className="flex flex-wrap gap-2">
        {LESSON_BLOCK_TYPES.map((type) => {
          const { icon: Icon, hue } = BLOCK_STYLE[type];
          return (
            <button
              key={type}
              type="button"
              onClick={() => onAdd(type)}
              style={hueVars(hue)}
              className="sticker inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-nunito text-sm font-extrabold transition hover:-translate-y-0.5"
            >
              <Plus aria-hidden className="h-3.5 w-3.5" strokeWidth={3} />
              <Icon aria-hidden className="h-4 w-4" />
              {names[type]}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function useBlockNames(): Record<LessonBlockType, string> {
  const t = useTranslations();
  return {
    heading: t("admin_lessons.block_heading", "Title"),
    text: t("admin_lessons.block_text", "Text"),
    translations: t("admin_lessons.block_translations", "Translations"),
    audio: t("admin_lessons.block_audio", "Audio"),
    test: t("admin_lessons.block_test", "Test"),
  };
}

// One block in the list: dragged by its handle (so its fields still take
// clicks and text selection), moved up or down, or removed.
function BlockCard({
  block,
  first,
  last,
  onMove,
  onRemove,
  children,
}: {
  block: LessonBlock;
  first: boolean;
  last: boolean;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
  children: React.ReactNode;
}) {
  const t = useTranslations();
  const names = useBlockNames();
  const controls = useDragControls();
  const { icon: Icon, hue } = BLOCK_STYLE[block.type];
  return (
    <Reorder.Item
      value={block}
      dragListener={false}
      dragControls={controls}
      style={hueVars(hue)}
      className="relative flex flex-col gap-3 rounded-4xl border-2 border-(--sticker-line) bg-raised p-4 shadow-[3px_4px_0_0_var(--sticker-line)] sm:p-5"
      whileDrag={{ scale: 1.01, boxShadow: "6px 10px 0 0 var(--sticker-line)" }}
    >
      <div className="flex items-center gap-2">
        <button
          type="button"
          onPointerDown={(event) => controls.start(event)}
          aria-label={t("admin_lessons.drag", "Drag to move")}
          className="flex h-8 w-6 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-sumi-soft hover:bg-(--sticker-wash) active:cursor-grabbing"
        >
          <GripVertical aria-hidden className="h-5 w-5" />
        </button>
        <span className="sticker flex h-8 w-8 shrink-0 -rotate-6 items-center justify-center rounded-lg">
          <Icon aria-hidden className="h-4 w-4" strokeWidth={2.5} />
        </span>
        <span className="flex-1 font-nunito font-black text-sumi">{names[block.type]}</span>
        <button
          type="button"
          className={ICON_BUTTON}
          disabled={first}
          onClick={() => onMove(-1)}
          aria-label={t("admin_lessons.move_up", "Move up")}
        >
          <ArrowUp aria-hidden className="h-4 w-4" />
        </button>
        <button
          type="button"
          className={ICON_BUTTON}
          disabled={last}
          onClick={() => onMove(1)}
          aria-label={t("admin_lessons.move_down", "Move down")}
        >
          <ArrowDown aria-hidden className="h-4 w-4" />
        </button>
        <button
          type="button"
          className={cn(ICON_BUTTON, "hover:bg-shu/10 hover:text-shu")}
          onClick={onRemove}
          aria-label={t("admin_lessons.remove_block", "Remove block")}
        >
          <Trash2 aria-hidden className="h-4 w-4" />
        </button>
      </div>
      {children}
    </Reorder.Item>
  );
}

type Languages = { target: string; source: string };

function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1", className)}>
      <span className="text-xs font-bold text-sumi-soft">{label}</span>
      {children}
    </label>
  );
}

function BlockEditor({
  block,
  languages,
  audioUrl,
  onAudio,
  onChange,
}: {
  block: LessonBlock;
  languages: Languages;
  audioUrl: string | null;
  onAudio: (audio: { key: string; url: string } | null) => void;
  onChange: (block: LessonBlock) => void;
}) {
  const t = useTranslations();
  switch (block.type) {
    case "heading":
      return (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={languages.target}>
            <input
              className={cn(INPUT, "font-nunito text-lg font-black")}
              value={block.target}
              onChange={(event) => onChange({ ...block, target: event.target.value })}
            />
          </Field>
          <Field label={languages.source}>
            <input
              className={INPUT}
              value={block.source}
              onChange={(event) => onChange({ ...block, source: event.target.value })}
            />
          </Field>
        </div>
      );
    case "text":
      return (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={languages.target}>
            <textarea
              rows={4}
              className={INPUT}
              value={block.target}
              onChange={(event) => onChange({ ...block, target: event.target.value })}
            />
          </Field>
          <Field label={languages.source}>
            <textarea
              rows={4}
              className={INPUT}
              value={block.source}
              onChange={(event) => onChange({ ...block, source: event.target.value })}
            />
          </Field>
        </div>
      );
    case "translations":
      return <TranslationsEditor block={block} languages={languages} onChange={onChange} />;
    case "audio":
      return (
        <div className="flex flex-col gap-3">
          <Field label={t("admin_lessons.audio_label", "Label")}>
            <input
              className={INPUT}
              value={block.label}
              placeholder={t("admin_lessons.audio_label_placeholder", "e.g. Listen to the conversation")}
              onChange={(event) => onChange({ ...block, label: event.target.value })}
            />
          </Field>
          <LessonAudioRecorder url={audioUrl} onChange={onAudio} />
          <Field label={t("admin_lessons.transcript", "Transcript (optional)")}>
            <textarea
              rows={3}
              className={INPUT}
              value={block.transcript}
              onChange={(event) => onChange({ ...block, transcript: event.target.value })}
            />
          </Field>
        </div>
      );
    case "test":
      return <TestEditor block={block} languages={languages} onChange={onChange} />;
  }
}

function TranslationsEditor({
  block,
  languages,
  onChange,
}: {
  block: LessonTranslationsBlock;
  languages: Languages;
  onChange: (block: LessonBlock) => void;
}) {
  const t = useTranslations();
  const setItem = (id: string, patch: Partial<LessonTranslationsBlock["items"][number]>) =>
    onChange({ ...block, items: block.items.map((item) => (item.id === id ? { ...item, ...patch } : item)) });
  return (
    <div className="flex flex-col gap-3">
      <Field label={t("admin_lessons.list_title", "List title (optional)")}>
        <input className={INPUT} value={block.title} onChange={(event) => onChange({ ...block, title: event.target.value })} />
      </Field>
      <div className="flex flex-col gap-2">
        <div className="hidden grid-cols-[1fr_1fr_auto] gap-2 px-1 text-xs font-bold text-sumi-soft sm:grid">
          <span>{languages.target}</span>
          <span>{languages.source}</span>
          <span className="w-8" />
        </div>
        {block.items.map((item) => (
          <div key={item.id} className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <input
              className={INPUT}
              aria-label={languages.target}
              placeholder={languages.target}
              value={item.target}
              onChange={(event) => setItem(item.id, { target: event.target.value })}
            />
            <input
              className={cn(INPUT, "col-start-1 row-start-2 sm:col-start-auto sm:row-start-auto")}
              aria-label={languages.source}
              placeholder={languages.source}
              value={item.source}
              onChange={(event) => setItem(item.id, { source: event.target.value })}
            />
            <button
              type="button"
              className={cn(ICON_BUTTON, "h-10 hover:bg-shu/10 hover:text-shu")}
              disabled={block.items.length <= 1}
              onClick={() => onChange({ ...block, items: block.items.filter((other) => other.id !== item.id) })}
              aria-label={t("admin_lessons.remove_row", "Remove row")}
            >
              <X aria-hidden className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
      <button
        type="button"
        className={cn(SMALL_PILL, "self-start")}
        disabled={block.items.length >= 100}
        onClick={() =>
          onChange({ ...block, items: [...block.items, { id: newBlockId(), target: "", source: "" }] })
        }
      >
        <Plus aria-hidden className="h-3.5 w-3.5" strokeWidth={3} />
        {t("admin_lessons.add_row", "Add row")}
      </button>
    </div>
  );
}

// A test block: its title, then its questions.
function TestEditor({
  block,
  languages,
  onChange,
}: {
  block: LessonTestBlock;
  languages: Languages;
  onChange: (block: LessonBlock) => void;
}) {
  const t = useTranslations();
  return (
    <div className="flex flex-col gap-3">
      <Field label={t("admin_lessons.test_title", "Test title (optional)")}>
        <input
          className={INPUT}
          value={block.title}
          placeholder={t("lesson_player.quick_test", "Quick test")}
          onChange={(event) => onChange({ ...block, title: event.target.value })}
        />
      </Field>
      <QuestionsEditor
        questions={block.questions}
        languages={languages}
        max={30}
        onChange={(questions) => onChange({ ...block, questions })}
      />
    </div>
  );
}

// A list of questions — multiple choice or typed — each with its prompt in
// both languages and its answers. At least one stays, unless `allowEmpty`.
function QuestionsEditor<Q extends LessonQuestion>({
  questions,
  languages,
  max,
  allowEmpty = false,
  label,
  onChange,
}: {
  questions: Q[];
  languages: Languages;
  max: number;
  allowEmpty?: boolean;
  label?: (n: number) => string;
  onChange: (questions: Q[]) => void;
}) {
  const t = useTranslations();
  const setQuestion = (question: LessonQuestion) =>
    onChange(questions.map((item) => (item.id === question.id ? ({ ...item, ...question } as Q) : item)));

  return (
    <>
      {questions.map((question, index) => {
        const list = question.kind === "choice" ? question.options : question.answers;
        const setList = (values: string[]) =>
          setQuestion(question.kind === "choice" ? { ...question, options: values } : { ...question, answers: values });
        return (
          <div key={question.id} className="flex flex-col gap-2 rounded-3xl border-2 border-(--sticker-line) bg-(--sticker-wash) p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-nunito text-sm font-black text-(--sticker-ink) dark:text-(--sticker)">
                {label ? label(index + 1) : t("admin_lessons.question_n", "Question {{n}}", { n: index + 1 })}
              </span>
              <select
                className="rounded-lg border-2 border-(--sticker-line) bg-raised px-2 py-1 text-xs font-bold text-sumi"
                value={question.kind}
                onChange={(event) => {
                  const kind = event.target.value as LessonQuestion["kind"];
                  if (question.kind === "typed" && kind === "choice") {
                    setQuestion({
                      id: question.id,
                      kind,
                      prompt: question.prompt,
                      source: question.source,
                      options: [question.answers[0] ?? "", ""],
                    });
                  } else if (question.kind === "choice" && kind === "typed") {
                    setQuestion({
                      id: question.id,
                      kind,
                      prompt: question.prompt,
                      source: question.source,
                      answers: [question.options[0] ?? ""],
                    });
                  }
                }}
              >
                <option value="choice">{t("admin_lessons.kind_choice", "Multiple choice")}</option>
                <option value="typed">{t("admin_lessons.kind_typed", "Type the answer")}</option>
              </select>
              <span className="flex-1" />
              <button
                type="button"
                className={cn(ICON_BUTTON, "hover:bg-shu/10 hover:text-shu")}
                disabled={!allowEmpty && questions.length <= 1}
                onClick={() => onChange(questions.filter((item) => item.id !== question.id))}
                aria-label={t("admin_lessons.remove_question", "Remove question")}
              >
                <Trash2 aria-hidden className="h-4 w-4" />
              </button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <Field label={languages.target}>
                <input
                  className={INPUT}
                  placeholder={t("admin_lessons.prompt", "The question")}
                  value={question.prompt}
                  onChange={(event) => setQuestion({ ...question, prompt: event.target.value })}
                />
              </Field>
              <Field label={t("admin_lessons.prompt_source", "{{language}} (optional)", { language: languages.source })}>
                <input
                  className={INPUT}
                  value={question.source ?? ""}
                  onChange={(event) => setQuestion({ ...question, source: event.target.value })}
                />
              </Field>
            </div>
            {list.map((value, i) => (
              <div key={i} className="flex items-center gap-2">
                <span
                  style={question.kind === "choice" && i > 0 ? hueVars(HUES.raspberry) : hueVars(HUES.jadeGreen)}
                  className="w-24 shrink-0 font-nunito text-xs font-extrabold text-(--sticker-ink) dark:text-(--sticker)"
                >
                  {question.kind === "choice"
                    ? i === 0
                      ? t("admin_lessons.correct", "Correct")
                      : t("admin_lessons.wrong", "Wrong")
                    : t("admin_lessons.accepted", "Accepted")}
                </span>
                <input
                  className={INPUT}
                  value={value}
                  onChange={(event) => setList(list.map((item, j) => (j === i ? event.target.value : item)))}
                />
                <button
                  type="button"
                  className={cn(ICON_BUTTON, "hover:bg-shu/10 hover:text-shu")}
                  disabled={question.kind === "choice" ? list.length <= 2 || i === 0 : list.length <= 1}
                  onClick={() => setList(list.filter((_, j) => j !== i))}
                  aria-label={t("admin_lessons.remove_option", "Remove")}
                >
                  <X aria-hidden className="h-4 w-4" />
                </button>
              </div>
            ))}
            <button
              type="button"
              className={cn(SMALL_PILL, "self-start")}
              disabled={list.length >= (question.kind === "choice" ? 6 : 10)}
              onClick={() => setList([...list, ""])}
            >
              <Plus aria-hidden className="h-3.5 w-3.5" strokeWidth={3} />
              {question.kind === "choice"
                ? t("admin_lessons.add_option", "Add a wrong answer")
                : t("admin_lessons.add_answer", "Add another accepted answer")}
            </button>
          </div>
        );
      })}
      <button
        type="button"
        className={cn(SMALL_PILL, "self-start")}
        disabled={questions.length >= max}
        onClick={() => onChange([...questions, emptyQuestion("choice") as Q])}
      >
        <Plus aria-hidden className="h-3.5 w-3.5" strokeWidth={3} />
        {t("admin_lessons.add_question", "Add question")}
      </button>
    </>
  );
}

// --- Test yourself ----------------------------------------------------------------

// The lesson's "Test yourself" tab: sets of practice questions, each with
// an optional title (e.g. one per rule). Not blocks in the lesson — with
// none, learners see no tab.
function PracticeEditor({
  sets,
  languages,
  onChange,
}: {
  sets: LessonPracticeSet[];
  languages: Languages;
  onChange: (sets: LessonPracticeSet[]) => void;
}) {
  const t = useTranslations();
  const setSet = (next: LessonPracticeSet) => onChange(sets.map((set) => (set.id === next.id ? next : set)));
  // Which sets are unfolded — none to start with, then any just added.
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const total = sets.reduce((sum, set) => sum + set.questions.filter(playableQuestion).length, 0);
  return (
    <section
      id="test-yourself"
      style={hueVars(HUES.goldenOchre)}
      className="flex flex-col gap-4 rounded-4xl border-2 border-(--sticker-line) bg-raised p-4 shadow-[3px_4px_0_0_var(--sticker-line)] sm:p-5"
    >
      <div className="flex items-center gap-2.5">
        <span className="sticker flex h-8 w-8 shrink-0 -rotate-6 items-center justify-center rounded-lg">
          <Lightbulb aria-hidden className="h-4 w-4" strokeWidth={2.5} />
        </span>
        <h2 className="flex-1 font-nunito font-black text-sumi">
          {t("lesson_player.test_yourself", "Test yourself")}
        </h2>
        <span className="font-nunito text-sm font-extrabold text-sumi-soft">{total}</span>
      </div>
      <p className="text-xs text-sumi-soft">
        {t(
          "admin_lessons.practice_explain",
          "Practice questions in their own tab beside the lesson. Learners see the answer straight away and can have as many goes as they like; they aren't scored. With none, the tab isn't shown.",
        )}
      </p>
      {sets.length === 0 && (
        <p className="rounded-2xl border-2 border-dashed border-(--sticker-line) bg-(--sticker-wash) px-4 py-4 text-center font-nunito text-sm font-bold text-sumi-soft">
          {t("admin_lessons.practice_empty", "No practice questions yet.")}
        </p>
      )}
      {/* Each set folds away to its title, so a long list stays easy to
          get around — a new one starts open. */}
      {sets.map((set, index) => (
        <details
          key={set.id}
          open={open.has(set.id)}
          onToggle={(event) => {
            const isOpen = event.currentTarget.open;
            setOpen((current) => {
              if (isOpen === current.has(set.id)) return current;
              const next = new Set(current);
              if (isOpen) next.add(set.id);
              else next.delete(set.id);
              return next;
            });
          }}
          className="group/set rounded-3xl border-2 border-dashed border-(--sticker-line) bg-(--sticker-wash)"
        >
          <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 sm:px-4 [&::-webkit-details-marker]:hidden">
            <ChevronRight
              aria-hidden
              className="h-4 w-4 shrink-0 text-(--sticker-ink) transition-transform group-open/set:rotate-90 dark:text-(--sticker)"
            />
            <span className="min-w-0 flex-1 truncate font-nunito font-extrabold text-sumi">
              {set.title || t("admin_lessons.practice_set_untitled", "Set {{n}}", { n: index + 1 })}
            </span>
            <span className="shrink-0 font-nunito text-xs font-extrabold text-sumi-soft">
              {t("lessons_page.questions", "{{n}} questions", { n: set.questions.length })}
            </span>
          </summary>
          <div className="flex flex-col gap-3 border-t-2 border-dashed border-(--sticker-line) p-3 sm:p-4">
          <div className="flex items-end gap-2">
            <Field
              label={t("admin_lessons.practice_set_n", "Set {{n}} title (optional)", { n: index + 1 })}
              className="flex-1"
            >
              <input
                className={INPUT}
                value={set.title}
                placeholder={t("admin_lessons.practice_set_placeholder", "e.g. Rule 1: just add -s")}
                onChange={(event) => setSet({ ...set, title: event.target.value })}
              />
            </Field>
            <button
              type="button"
              className={cn(ICON_BUTTON, "h-10 hover:bg-shu/10 hover:text-shu")}
              onClick={() => onChange(sets.filter((other) => other.id !== set.id))}
              aria-label={t("admin_lessons.practice_remove_set", "Remove set")}
            >
              <Trash2 aria-hidden className="h-4 w-4" />
            </button>
          </div>
          <QuestionsEditor
            questions={set.questions}
            languages={languages}
            max={50}
            onChange={(questions) => setSet({ ...set, questions })}
          />
          </div>
        </details>
      ))}
      <button
        type="button"
        className={cn(SMALL_PILL, "self-start")}
        disabled={sets.length >= 20}
        onClick={() => {
          const set = emptyPracticeSet();
          setOpen((current) => new Set(current).add(set.id));
          onChange([...sets, set]);
        }}
      >
        <Plus aria-hidden className="h-3.5 w-3.5" strokeWidth={3} />
        {t("admin_lessons.practice_add_set", "Add a set of questions")}
      </button>
    </section>
  );
}

// --- Review cards -----------------------------------------------------------------

// What finishing the lesson puts into the learner's review queue: questions
// written here, each asked as written when it comes due (and again on the
// usual schedule, like a word).
function ReviewCardsEditor({
  cards,
  languages,
  onChange,
}: {
  cards: LessonDraft["reviewCards"];
  languages: Languages;
  onChange: (cards: LessonDraft["reviewCards"]) => void;
}) {
  const t = useTranslations();
  return (
    <section
      id="review-cards"
      style={hueVars(HUES.raspberry)}
      className="flex flex-col gap-3 rounded-4xl border-2 border-(--sticker-line) bg-raised p-4 shadow-[3px_4px_0_0_var(--sticker-line)] sm:p-5"
    >
      <div className="flex items-center gap-2.5">
        <span className="sticker flex h-8 w-8 shrink-0 -rotate-6 items-center justify-center rounded-lg">
          <BookmarkPlus aria-hidden className="h-4 w-4" strokeWidth={2.5} />
        </span>
        <h2 className="flex-1 font-nunito font-black text-sumi">
          {t("admin_lessons.review_cards_heading", "Review cards")}
        </h2>
        <span className="font-nunito text-sm font-extrabold text-sumi-soft">
          {cards.filter(playableQuestion).length}
        </span>
      </div>
      <p className="text-xs text-sumi-soft">
        {t(
          "admin_lessons.review_cards_explain",
          "When a learner finishes the lesson, these questions go into their review queue and come back on the usual spaced-repetition schedule.",
        )}
      </p>
      {cards.length === 0 && (
        <p className="rounded-2xl border-2 border-dashed border-(--sticker-line) bg-(--sticker-wash) px-4 py-4 text-center font-nunito text-sm font-bold text-sumi-soft">
          {t("admin_lessons.review_cards_empty", "No review cards yet.")}
        </p>
      )}
      <QuestionsEditor
        questions={cards}
        languages={languages}
        max={50}
        allowEmpty
        label={(n) => t("admin_lessons.card_n", "Card {{n}}", { n })}
        onChange={onChange}
      />
    </section>
  );
}
