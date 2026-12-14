"use client";

import { useEffect, useOptimistic, useRef, useState, useTransition, type PointerEvent as ReactPointerEvent } from "react";
import { Eye, EyeOff, FlipHorizontal2, FlipVertical2, GripVertical, Pencil, Plus, Trash2, X } from "lucide-react";
import DonguriMascot, { MASCOT_HEIGHT, MASCOT_WIDTH } from "@/components/icons/DonguriMascot";
import { avatarSlotLabel } from "@/components/donguri/wardrobe";
import { Button } from "@/components/ui/button";
import { useTranslations } from "@/components/i18n/locale-provider";
import {
  createAvatarItem,
  deleteAvatarItem,
  moveAvatarItem,
  saveAvatarLevels,
  setAvatarItemActive,
  updateAvatarItem,
} from "@/lib/actions/avatar-admin";
import type { AvatarItemView, AvatarLevelRow } from "@/lib/avatar";
import { MAX_STACK_ORDER, MIN_STACK_ORDER, type AvatarSlot } from "@/lib/levels";
import { cn } from "@/lib/utils";

// The admin "Avatar" page, in two tabs: the clothing, level by level — each
// item added or edited in ItemEditor, which places it on the mascot, and
// dragged into another level to move it there — and the XP levels (the XP
// each starts at, and how many items reaching it lets a learner choose).

const inputClass =
  "rounded-lg border border-sumi/15 bg-washi px-3 py-2 text-sm text-sumi outline-none transition focus:border-ai focus:ring-2 focus:ring-ai-soft";

// The types in the order admins think of them — head down.
const SLOT_CHOICES: AvatarSlot[] = ["head", "eyes", "nose", "mouth", "top", "belt", "bottoms", "full_body", "feet"];

// --- Levels ---------------------------------------------------------------------

function LevelsEditor({ levels: initial }: { levels: AvatarLevelRow[] }) {
  const t = useTranslations();
  const [rows, setRows] = useState(initial.map(({ xpRequired, picks }) => ({ xpRequired, picks })));
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const change = (index: number, field: "xpRequired" | "picks", value: string) => {
    setMessage(null);
    setRows((current) => current.map((row, i) => (i === index ? { ...row, [field]: Number(value) } : row)));
  };

  const save = () =>
    startTransition(async () => {
      const result = await saveAvatarLevels(rows).catch(() => ({ ok: false as const, error: "Couldn't save." }));
      setMessage(result.ok ? { ok: true, text: t("admin_avatar.levels_saved", "Levels saved.") } : { ok: false, text: result.error });
    });

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-card-border bg-washi-soft p-5">
      <div>
        <h2 className="font-nunito text-xl font-bold text-sumi">{t("admin_avatar.levels_title", "Levels")}</h2>
        <p className="text-sm text-sumi-soft">
          {t(
            "admin_avatar.levels_subtitle",
            "The XP each level starts at, and how many items reaching it lets a learner choose. Each level needs more XP than the one before.",
          )}
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="text-sm">
          <thead>
            <tr className="text-left text-xs text-sumi-soft">
              <th className="py-1 pr-4 font-medium">{t("admin_avatar.level", "Level")}</th>
              <th className="py-1 pr-4 font-medium">{t("admin_avatar.xp_required", "XP to reach it")}</th>
              <th className="py-1 font-medium">{t("admin_avatar.picks", "Items to choose")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index}>
                <td className="py-1 pr-4 font-semibold text-sumi tabular-nums">{index + 1}</td>
                <td className="py-1 pr-4">
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={row.xpRequired}
                    onChange={(event) => change(index, "xpRequired", event.target.value)}
                    className={cn(inputClass, "w-28")}
                    aria-label={t("admin_avatar.xp_for_level", "XP for level {{level}}", { level: index + 1 })}
                  />
                </td>
                <td className="py-1">
                  <input
                    type="number"
                    min={0}
                    max={20}
                    step={1}
                    value={row.picks}
                    onChange={(event) => change(index, "picks", event.target.value)}
                    className={cn(inputClass, "w-20")}
                    aria-label={t("admin_avatar.picks_for_level", "Items to choose at level {{level}}", { level: index + 1 })}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            setMessage(null);
            setRows((current) => [
              ...current,
              { xpRequired: Math.round((current.at(-1)?.xpRequired ?? 0) * 1.5 + 10), picks: 1 },
            ]);
          }}
        >
          <Plus aria-hidden className="h-4 w-4" />
          {t("admin_avatar.add_level", "Add level")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={rows.length <= 1}
          onClick={() => {
            setMessage(null);
            setRows((current) => current.slice(0, -1));
          }}
        >
          {t("admin_avatar.remove_last_level", "Remove last level")}
        </Button>
        <Button type="button" size="sm" onClick={save} disabled={pending}>
          {pending ? t("common.saving", "Saving…") : t("admin_avatar.save_levels", "Save levels")}
        </Button>
        {message && (
          <span role="status" className={cn("text-sm", message.ok ? "text-matcha-dark" : "text-shu-dark")}>
            {message.text}
          </span>
        )}
      </div>
    </section>
  );
}

// --- Item editor ----------------------------------------------------------------

type Draft = {
  id: string | null;
  name: string;
  slot: AvatarSlot;
  level: number;
  x: number;
  y: number;
  scale: number;
  flip: boolean;
  flipVertical: boolean;
  stackOrder: number;
  active: boolean;
  image: string | null;
};

// Where a new item of each type starts on the mascot — roughly the right
// part of the body, to be dragged into place.
const SLOT_START: Record<AvatarSlot, { x: number; y: number; scale: number }> = {
  head: { x: 0.55, y: 0.15, scale: 0.5 },
  eyes: { x: 0.43, y: 0.41, scale: 0.3 },
  nose: { x: 0.28, y: 0.43, scale: 0.15 },
  mouth: { x: 0.35, y: 0.52, scale: 0.2 },
  top: { x: 0.5, y: 0.62, scale: 0.6 },
  belt: { x: 0.5, y: 0.72, scale: 0.6 },
  bottoms: { x: 0.5, y: 0.8, scale: 0.6 },
  feet: { x: 0.5, y: 0.93, scale: 0.55 },
  full_body: { x: 0.5, y: 0.65, scale: 0.85 },
};

// The editor's preview shows this much room around the mascot on every side
// (as a fraction of it), so an item can be dragged out past its edges — where
// it'll make the avatar's frame grow (see outfitViewBox).
const PREVIEW_MARGIN = 0.25;
const PREVIEW_VIEW_BOX = [
  -PREVIEW_MARGIN * MASCOT_WIDTH,
  -PREVIEW_MARGIN * MASCOT_HEIGHT,
  (1 + 2 * PREVIEW_MARGIN) * MASCOT_WIDTH,
  (1 + 2 * PREVIEW_MARGIN) * MASCOT_HEIGHT,
].join(" ");

function newDraft(level: number): Draft {
  return { id: null, name: "", slot: "head", level, ...SLOT_START.head, flip: false, flipVertical: false, stackOrder: 0, active: true, image: null };
}

function ItemEditor({
  draft: initial,
  levelCount,
  onClose,
}: {
  draft: Draft;
  levelCount: number;
  onClose: () => void;
}) {
  const t = useTranslations();
  const [draft, setDraft] = useState(initial);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const previewRef = useRef<HTMLDivElement>(null);
  const dragging = useRef<{ dx: number; dy: number } | null>(null);

  // A picked file shows straight away, before it's uploaded; its preview
  // URL is let go when another is picked or the editor closes.
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  useEffect(() => () => {
    if (fileUrl) URL.revokeObjectURL(fileUrl);
  }, [fileUrl]);
  const pickFile = (picked: File | null) => {
    setFile(picked);
    setFileUrl(picked ? URL.createObjectURL(picked) : null);
  };
  const image = fileUrl ?? draft.image;

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((current) => ({ ...current, [key]: value }));

  // Dragging the item on the preview moves its centre; the offset from
  // where it was grabbed is kept, so it doesn't jump under the pointer.
  const pointerFraction = (event: ReactPointerEvent) => {
    const box = previewRef.current!.getBoundingClientRect();
    // From the preview's own box to the mascot's, inside its margin.
    const toMascot = (fraction: number) => fraction * (1 + 2 * PREVIEW_MARGIN) - PREVIEW_MARGIN;
    return {
      x: toMascot((event.clientX - box.left) / box.width),
      y: toMascot((event.clientY - box.top) / box.height),
    };
  };
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!image) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const at = pointerFraction(event);
    dragging.current = { dx: draft.x - at.x, dy: draft.y - at.y };
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    const at = pointerFraction(event);
    const round = (value: number) => Math.round(value * 1000) / 1000;
    setDraft((current) => ({
      ...current,
      x: round(Math.min(1.5, Math.max(-0.5, at.x + dragging.current!.dx))),
      y: round(Math.min(1.5, Math.max(-0.5, at.y + dragging.current!.dy))),
    }));
  };
  const onPointerUp = () => {
    dragging.current = null;
  };

  const save = () =>
    startTransition(async () => {
      setError(null);
      const form = new FormData();
      if (draft.id) form.set("id", draft.id);
      form.set("name", draft.name);
      form.set("slot", draft.slot);
      form.set("level", String(draft.level));
      form.set("x", String(draft.x));
      form.set("y", String(draft.y));
      form.set("scale", String(draft.scale));
      form.set("flip", String(draft.flip));
      form.set("flipVertical", String(draft.flipVertical));
      form.set("stackOrder", String(draft.stackOrder));
      form.set("active", String(draft.active));
      if (file) form.set("image", file);
      const result = await (draft.id ? updateAvatarItem(form) : createAvatarItem(form)).catch(() => ({
        ok: false as const,
        error: t("admin_avatar.save_failed", "Couldn't save. Try again."),
      }));
      if (result.ok) onClose();
      else setError(result.error);
    });

  const number = (key: "x" | "y" | "scale", label: string, min: number, max: number, step: number) => (
    <label className="flex flex-col gap-1 text-xs text-sumi-soft">
      {label}
      <div className="flex items-center gap-2">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={draft[key]}
          onChange={(event) => set(key, Number(event.target.value))}
          className="flex-1 accent-ai"
        />
        <input
          type="number"
          min={min}
          max={max}
          step={step}
          value={draft[key]}
          onChange={(event) => set(key, Number(event.target.value))}
          className={cn(inputClass, "w-20 px-2 py-1")}
        />
      </div>
    </label>
  );

  return (
    <section className="grid gap-5 rounded-2xl border border-ai/40 bg-washi-soft p-5 md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
      {/* The mascot held still, the item over it — drag it into place. */}
      <div className="flex flex-col gap-2">
        <div
          ref={previewRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          className={cn(
            "relative w-full touch-none rounded-2xl border border-card-border bg-washi select-none",
            image ? "cursor-move" : "cursor-default",
          )}
          style={{ aspectRatio: `${MASCOT_WIDTH} / ${MASCOT_HEIGHT}` }}
        >
          {/* Donguri's own frame: anything outside it makes the avatar's
              frame grow to fit, shrinking the whole picture to match. */}
          <div
            aria-hidden
            className="pointer-events-none absolute rounded-lg border border-dashed border-sumi/25"
            style={{ inset: `${(PREVIEW_MARGIN / (1 + 2 * PREVIEW_MARGIN)) * 100}%` }}
          />
          <DonguriMascot
            still
            viewBox={PREVIEW_VIEW_BOX}
            className="relative h-full w-full"
            outfit={
              image
                ? [{ id: "draft", slot: draft.slot, image, x: draft.x, y: draft.y, scale: draft.scale, flip: draft.flip, flipVertical: draft.flipVertical, stackOrder: draft.stackOrder }]
                : []
            }
          />
        </div>
        <p className="text-xs text-sumi-soft">
          {image
            ? t(
                "admin_avatar.drag_hint",
                "Drag the item to move it; set its size below. Past the dashed frame is fine — the avatar grows to fit it.",
              )
            : t("admin_avatar.no_image_hint", "Choose a picture to place it.")}
        </p>
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h3 className="font-nunito text-lg font-bold text-sumi">
            {draft.id ? t("admin_avatar.edit_item", "Edit item") : t("admin_avatar.new_item", "New item")}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.close", "Close")}
            className="flex h-8 w-8 items-center justify-center rounded-full text-sumi-soft transition hover:bg-sumi/5 hover:text-sumi"
          >
            <X aria-hidden className="h-4 w-4" />
          </button>
        </div>

        <label className="flex flex-col gap-1 text-xs text-sumi-soft">
          {t("admin_avatar.name", "Name")}
          <input
            value={draft.name}
            onChange={(event) => set("name", event.target.value)}
            placeholder={t("admin_avatar.name_placeholder", "e.g. Straw hat")}
            className={inputClass}
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-xs text-sumi-soft">
            {t("admin_avatar.type", "Type")}
            <select
              value={draft.slot}
              onChange={(event) => {
                const slot = event.target.value as AvatarSlot;
                // A new item jumps to the new type's usual spot.
                setDraft((current) => ({ ...current, slot, ...(current.id || image ? {} : SLOT_START[slot]) }));
              }}
              className={inputClass}
            >
              {SLOT_CHOICES.map((slot) => (
                <option key={slot} value={slot}>
                  {avatarSlotLabel(slot, t)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-sumi-soft">
            {t("admin_avatar.available_from", "Available from level")}
            <select value={draft.level} onChange={(event) => set("level", Number(event.target.value))} className={inputClass}>
              {Array.from({ length: Math.max(levelCount, draft.level) }, (_, index) => index + 1).map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </select>
          </label>
        </div>
        {draft.slot === "full_body" && (
          <p className="text-xs text-sumi-soft">
            {t("admin_avatar.full_body_hint", "Worn instead of a top and bottoms.")}
          </p>
        )}

        <label className="flex flex-col gap-1 text-xs text-sumi-soft">
          {draft.id
            ? t("admin_avatar.replace_image", "Replace the picture (SVG, transparent background)")
            : t("admin_avatar.image", "Picture (SVG, transparent background)")}
          <input
            type="file"
            accept="image/svg+xml,.svg"
            onChange={(event) => pickFile(event.target.files?.[0] ?? null)}
            className="text-sm text-sumi file:mr-3 file:rounded-full file:border-0 file:bg-ai-soft file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-ai-dark"
          />
        </label>

        {number("scale", t("admin_avatar.size", "Size (fraction of Donguri's width)"), 0.05, 1.5, 0.01)}
        <div className="flex flex-wrap gap-2">
          {(
            [
              {
                key: "flip",
                // Lucide names these by their mirror line, so the "vertical"
                // icon (left/right halves) is the one for a horizontal flip.
                Icon: FlipVertical2,
                label: t("admin_avatar.flip", "Flip horizontally"),
              },
              {
                key: "flipVertical",
                Icon: FlipHorizontal2,
                label: t("admin_avatar.flip_vertical", "Flip vertically"),
              },
            ] as const
          ).map(({ key, Icon, label }) => (
            <button
              key={key}
              type="button"
              onClick={() => set(key, !draft[key])}
              aria-pressed={draft[key]}
              className={cn(
                "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium transition",
                draft[key] ? "border-ai bg-ai-soft/50 text-ai-dark" : "border-sumi/15 bg-washi text-sumi hover:border-ai/40",
              )}
            >
              <Icon aria-hidden className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>
        <label className="flex flex-col gap-1 text-xs text-sumi-soft">
          {t("admin_avatar.stack_order", "Stacking order")}
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={MIN_STACK_ORDER}
              max={MAX_STACK_ORDER}
              step={1}
              value={draft.stackOrder}
              onChange={(event) => {
                const value = Math.round(Number(event.target.value));
                if (Number.isFinite(value)) {
                  set("stackOrder", Math.min(MAX_STACK_ORDER, Math.max(MIN_STACK_ORDER, value)));
                }
              }}
              className={cn(inputClass, "w-20 px-2 py-1")}
            />
            <span className={cn("text-xs font-medium", draft.stackOrder < 0 ? "text-shu-dark" : "text-ai-dark")}>
              {draft.stackOrder < 0
                ? t("admin_avatar.stack_behind", "Behind Donguri")
                : t("admin_avatar.stack_front", "In front of Donguri")}
            </span>
          </div>
          <span>
            {t(
              "admin_avatar.stack_order_hint",
              "0 or more goes over Donguri, below 0 behind it. Higher numbers sit on top of lower ones.",
            )}
          </span>
        </label>

        <div className="grid grid-cols-2 gap-3">
          {number("x", t("admin_avatar.x", "Across"), -0.5, 1.5, 0.005)}
          {number("y", t("admin_avatar.y", "Down"), -0.5, 1.5, 0.005)}
        </div>

        <label className="flex items-center gap-2 text-sm text-sumi">
          <input
            type="checkbox"
            checked={draft.active}
            onChange={(event) => set("active", event.target.checked)}
            className="h-4 w-4 accent-ai"
          />
          {t("admin_avatar.active", "Learners can choose it")}
        </label>

        {error && (
          <p role="alert" className="text-sm text-shu-dark">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          <Button type="button" onClick={save} disabled={pending}>
            {pending ? t("common.saving", "Saving…") : t("common.save", "Save")}
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            {t("common.cancel", "Cancel")}
          </Button>
        </div>
      </div>
    </section>
  );
}

// --- Item list ------------------------------------------------------------------

// Where a dragged item's id travels (see ItemCard and AvatarAdmin's level
// sections).
const DRAG_TYPE = "application/x-donguri-avatar-item";

function ItemCard({
  item,
  onEdit,
  dragging,
  onDragStart,
  onDragEnd,
}: {
  item: AvatarItemView;
  onEdit: () => void;
  dragging: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
}) {
  const t = useTranslations();
  const [pending, startTransition] = useTransition();

  return (
    <article
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData(DRAG_TYPE, item.id);
        event.dataTransfer.effectAllowed = "move";
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      className={cn(
        "flex cursor-grab flex-col gap-2 rounded-2xl border border-card-border bg-washi-soft p-3 transition active:cursor-grabbing",
        !item.active && "opacity-60",
        dragging && "scale-95 opacity-40",
      )}
    >
      <div className="relative mx-auto w-28">
        <GripVertical aria-hidden className="absolute top-0 -left-6 h-4 w-4 text-sumi-soft/50" />
        <DonguriMascot still className="pointer-events-none h-auto w-full" outfit={[item]} />
      </div>
      <div className="min-w-0">
        <p className="truncate font-semibold text-sumi">{item.name}</p>
        <p className="text-xs text-sumi-soft">
          {avatarSlotLabel(item.slot, t)}
          {!item.active && <> · {t("admin_avatar.hidden", "Hidden")}</>}
        </p>
      </div>
      <div className="mt-auto flex items-center gap-1.5">
        <Button type="button" size="sm" variant="outline" onClick={onEdit} className="flex-1">
          <Pencil aria-hidden className="h-3.5 w-3.5" />
          {t("common.edit", "Edit")}
        </Button>
        <button
          type="button"
          disabled={pending}
          onClick={() => startTransition(() => setAvatarItemActive(item.id, !item.active))}
          aria-label={item.active ? t("admin_avatar.hide", "Hide") : t("admin_avatar.show", "Show")}
          title={
            item.active
              ? t("admin_avatar.hide_title", "Hide — learners can't choose it, but keep it if they have it")
              : t("admin_avatar.show_title", "Show — learners can choose it again")
          }
          className="flex h-8 w-8 items-center justify-center rounded-full border border-ghost-border text-ghost-text transition hover:bg-ghost-hover disabled:opacity-60"
        >
          {item.active ? <EyeOff aria-hidden className="h-4 w-4" /> : <Eye aria-hidden className="h-4 w-4" />}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            if (
              confirm(
                t(
                  "admin_avatar.confirm_delete",
                  'Delete "{{name}}"? It comes out of every learner\'s wardrobe (they get their pick back). This can\'t be undone — hide it instead to keep it for those who have it.',
                  { name: item.name },
                ),
              )
            )
              startTransition(() => deleteAvatarItem(item.id));
          }}
          aria-label={t("common.delete", "Delete")}
          className="flex h-8 w-8 items-center justify-center rounded-full border border-shu/30 text-shu-dark transition hover:bg-shu/10 disabled:opacity-60"
        >
          <Trash2 aria-hidden className="h-4 w-4" />
        </button>
      </div>
    </article>
  );
}

export function AvatarAdmin({ levels, items: savedItems }: { levels: AvatarLevelRow[]; items: AvatarItemView[] }) {
  const t = useTranslations();
  const [tab, setTab] = useState<"clothing" | "levels">("clothing");
  const [editing, setEditing] = useState<Draft | null>(null);
  const levelCount = levels.length;

  // Moves show at once while they save (see moveItem).
  const [items, moveOptimistically] = useOptimistic(
    savedItems,
    (current: AvatarItemView[], move: { id: string; level: number }) =>
      current.map((item) => (item.id === move.id ? { ...item, level: move.level } : item)),
  );
  const [, startMove] = useTransition();
  const [moveError, setMoveError] = useState<string | null>(null);

  // Every level, plus any level items are left on after it was removed.
  const levelNumbers = [
    ...new Set([...levels.map((level) => level.level), ...items.map((item) => item.level)]),
  ].sort((a, b) => a - b);

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropLevel, setDropLevel] = useState<number | null>(null);
  const dragged = draggingId ? items.find((item) => item.id === draggingId) : null;

  const endDrag = () => {
    setDraggingId(null);
    setDropLevel(null);
  };

  const moveItem = (id: string, level: number) => {
    const item = items.find((candidate) => candidate.id === id);
    if (!item || item.level === level) return;
    setMoveError(null);
    startMove(async () => {
      moveOptimistically({ id, level });
      const result = await moveAvatarItem(id, level).catch(() => null);
      if (!result?.ok) setMoveError(result?.error ?? t("admin_avatar.move_failed", "Couldn't move it. Try again."));
    });
  };

  // Each level's section is a drop target for items dragged from another.
  const dropHandlers = (level: number) => ({
    onDragOver: (event: React.DragEvent) => {
      if (!event.dataTransfer.types.includes(DRAG_TYPE)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      if (dropLevel !== level) setDropLevel(level);
    },
    onDragLeave: (event: React.DragEvent) => {
      if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
      setDropLevel((current) => (current === level ? null : current));
    },
    onDrop: (event: React.DragEvent) => {
      const id = event.dataTransfer.getData(DRAG_TYPE);
      event.preventDefault();
      endDrag();
      if (id) moveItem(id, level);
    },
  });

  const edit = (item: AvatarItemView) => {
    setEditing({ ...item });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const tabs = [
    { id: "clothing" as const, label: t("admin_avatar.items_title", "Clothing") },
    { id: "levels" as const, label: t("admin_avatar.xp_levels_tab", "XP levels") },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div role="tablist" className="flex gap-2 border-b border-card-border pb-3">
        {tabs.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              "rounded-full border px-4 py-2 text-sm font-semibold transition",
              tab === id ? "border-sumi bg-sumi text-washi" : "border-card-border bg-washi-soft text-sumi hover:border-sumi/30",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "levels" ? (
        <div role="tabpanel">
          <LevelsEditor key={levels.map((level) => `${level.xpRequired}:${level.picks}`).join(",")} levels={levels} />
        </div>
      ) : (
        <section role="tabpanel" className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-sumi-soft">
              {t(
                "admin_avatar.items_subtitle_drag_sections",
                "Learners choose from the items at their level or below, and wear one of each type. Drag an item into another level to move it there.",
              )}
            </p>
            {!editing && (
              <Button type="button" size="sm" onClick={() => setEditing(newDraft(1))}>
                <Plus aria-hidden className="h-4 w-4" />
                {t("admin_avatar.add_item", "Add item")}
              </Button>
            )}
          </div>

          {editing && (
            <ItemEditor
              key={editing.id ?? "new"}
              draft={editing}
              levelCount={levelCount}
              onClose={() => setEditing(null)}
            />
          )}

          {moveError && (
            <p role="alert" className="text-sm text-shu-dark">
              {moveError}
            </p>
          )}

          {levelNumbers.map((level) => {
            const levelItems = items
              .filter((item) => item.level === level)
              .sort((a, b) => SLOT_CHOICES.indexOf(a.slot) - SLOT_CHOICES.indexOf(b.slot));
            const row = levels.find((candidate) => candidate.level === level);
            const canDrop = dragged !== null && dragged !== undefined && dragged.level !== level;
            const isDrop = canDrop && dropLevel === level;
            return (
              <div
                key={level}
                {...dropHandlers(level)}
                className={cn(
                  "flex flex-col gap-2 rounded-2xl border-2 p-3 transition",
                  isDrop
                    ? "border-matcha bg-matcha-soft/40"
                    : canDrop
                      ? "border-dashed border-matcha/40"
                      : "border-transparent",
                )}
              >
                <h3 className="flex flex-wrap items-baseline gap-2 font-semibold text-sumi">
                  {t("admin_avatar.level_heading", "Level {{level}}", { level })}
                  <span className="text-xs font-normal text-sumi-soft">
                    {row
                      ? t("admin_avatar.level_summary_picks", "From {{xp}} XP · learners choose {{picks}} · {{count}} items", {
                          xp: row.xpRequired,
                          picks: row.picks,
                          count: levelItems.length,
                        })
                      : t("admin_avatar.level_missing", "No such level any more — move these items to another level")}
                  </span>
                </h3>
                {levelItems.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-card-border px-4 py-3 text-sm text-sumi-soft">
                    {canDrop
                      ? t("admin_avatar.drop_here", "Drop it here to move it to level {{level}}.", { level })
                      : t("admin_avatar.no_items", "No items at this level yet.")}
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                    {levelItems.map((item) => (
                      <ItemCard
                        key={item.id}
                        item={item}
                        onEdit={() => edit(item)}
                        dragging={draggingId === item.id}
                        onDragStart={() => setDraggingId(item.id)}
                        onDragEnd={endDrag}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
