"use server";

import { revalidatePath, updateTag } from "next/cache";
import { requireAdminProfile } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { AVATAR_TAG } from "@/lib/avatar";
import { buildAvatarImageKey, deleteFile, uploadImage } from "@/lib/bunny";
import { measureAvatarContentBox } from "@/lib/avatar-content-box";
import { isSafeSvg, UNSAFE_SVG_MESSAGE } from "@/lib/svg";
import { isAvatarSlot, MAX_STACK_ORDER, MIN_STACK_ORDER } from "@/lib/levels";

// The admin "Avatar" page (app/dashboard/admin/avatar): the levels — the XP
// each starts at and how many items reaching it lets a learner choose — and
// the clothing itself. Every change refreshes the cached levels and items
// (AVATAR_TAG) and the dashboard, so learners see it straight away.

const ADMIN_PATH = "/dashboard/admin/avatar";
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

type Result = { ok: true } | { ok: false; error: string };

function refresh() {
  updateTag(AVATAR_TAG);
  revalidatePath(ADMIN_PATH);
  revalidatePath("/dashboard", "layout");
}

// --- Levels ---------------------------------------------------------------------

// Replaces every level: level 1 is the first row, and so on. Each must need
// more XP than the one before.
export async function saveAvatarLevels(levels: { xpRequired: number; picks: number }[]): Promise<Result> {
  await requireAdminProfile();
  if (levels.length === 0) return { ok: false, error: "Keep at least one level." };
  for (const [index, level] of levels.entries()) {
    if (!Number.isFinite(level.xpRequired) || level.xpRequired < 0) {
      return { ok: false, error: `Level ${index + 1} needs a number of XP (0 or more).` };
    }
    if (!Number.isInteger(level.picks) || level.picks < 0 || level.picks > 20) {
      return { ok: false, error: `Level ${index + 1}'s picks must be a whole number from 0 to 20.` };
    }
    if (index > 0 && level.xpRequired <= levels[index - 1].xpRequired) {
      return { ok: false, error: `Level ${index + 1} must need more XP than level ${index}.` };
    }
  }

  await prisma.$transaction([
    prisma.avatarLevel.deleteMany({}),
    prisma.avatarLevel.createMany({
      data: levels.map((level, index) => ({ level: index + 1, xpRequired: level.xpRequired, picks: level.picks })),
    }),
  ]);
  refresh();
  return { ok: true };
}

// --- Items ----------------------------------------------------------------------

type ItemFields = {
  name: string;
  slot: string;
  level: number;
  x: number;
  y: number;
  scale: number;
  flip: boolean;
  flipVertical: boolean;
  stackOrder: number;
  active: boolean;
};

function readItemFields(formData: FormData): ItemFields | string {
  const name = String(formData.get("name") ?? "").trim();
  const slot = String(formData.get("slot") ?? "");
  const [level, x, y, scale] = ["level", "x", "y", "scale"].map((key) => Number(formData.get(key)));
  if (!name) return "Give the item a name.";
  if (name.length > 80) return "Keep the name under 80 characters.";
  if (!isAvatarSlot(slot)) return "Choose what type of item it is.";
  if (!Number.isInteger(level) || level < 1) return "Choose the level it's available from.";
  if (![x, y].every((value) => Number.isFinite(value) && value >= -0.5 && value <= 1.5)) return "The position is off the mascot.";
  if (!Number.isFinite(scale) || scale <= 0 || scale > 3) return "The size must be more than 0 and at most 3.";
  const stackOrder = Number(formData.get("stackOrder") ?? 0);
  if (!Number.isInteger(stackOrder) || stackOrder < MIN_STACK_ORDER || stackOrder > MAX_STACK_ORDER) {
    return `The stacking order must be a whole number from ${MIN_STACK_ORDER} to ${MAX_STACK_ORDER}.`;
  }
  return {
    name,
    slot,
    level,
    x,
    y,
    scale,
    flip: formData.get("flip") === "true",
    flipVertical: formData.get("flipVertical") === "true",
    stackOrder,
    active: formData.get("active") !== "false",
  };
}

// Checks and uploads an item's picture — SVG only, so it stays sharp at any
// size — returning its key.
async function uploadItemImage(file: File): Promise<{ key: string; contentBox: number[] } | { error: string }> {
  if (file.type !== "image/svg+xml") return { error: "Use an SVG image." };
  if (file.size > MAX_IMAGE_BYTES) return { error: "Keep the image under 2 MB." };
  if (!(await isSafeSvg(file))) return { error: UNSAFE_SVG_MESSAGE };
  const key = buildAvatarImageKey(file.type);
  try {
    await uploadImage(file, key);
    // Where it's actually drawn, so Donguri's frame fits it (see
    // outfitBounds).
    const contentBox = await measureAvatarContentBox(Buffer.from(await file.arrayBuffer()));
    return { key, contentBox };
  } catch (error) {
    console.error("Avatar image upload failed:", error);
    return { error: "The image didn't upload. Try again." };
  }
}

function imageFile(formData: FormData): File | null {
  const value = formData.get("image");
  return value instanceof File && value.size > 0 ? value : null;
}

export async function createAvatarItem(formData: FormData): Promise<Result> {
  await requireAdminProfile();
  const fields = readItemFields(formData);
  if (typeof fields === "string") return { ok: false, error: fields };
  const file = imageFile(formData);
  if (!file) return { ok: false, error: "Add a picture of the item." };
  const upload = await uploadItemImage(file);
  if ("error" in upload) return { ok: false, error: upload.error };

  await prisma.avatarItem.create({ data: { ...fields, imageKey: upload.key, contentBox: upload.contentBox } });
  refresh();
  return { ok: true };
}

// Saves an item's details, position and size, and its picture if a new one
// was chosen. Moving it to another type takes it off everyone wearing it,
// since it might clash with what else they have on.
export async function updateAvatarItem(formData: FormData): Promise<Result> {
  await requireAdminProfile();
  const id = String(formData.get("id") ?? "");
  const existing = await prisma.avatarItem.findUnique({ where: { id }, select: { slot: true, imageKey: true } });
  if (!existing) return { ok: false, error: "That item no longer exists." };
  const fields = readItemFields(formData);
  if (typeof fields === "string") return { ok: false, error: fields };

  const file = imageFile(formData);
  let imageKey = existing.imageKey;
  let contentBox: number[] | undefined;
  if (file) {
    const upload = await uploadItemImage(file);
    if ("error" in upload) return { ok: false, error: upload.error };
    imageKey = upload.key;
    contentBox = upload.contentBox;
  }

  await prisma.$transaction([
    prisma.avatarItem.update({
      where: { id },
      data: { ...fields, imageKey, ...(contentBox ? { contentBox } : {}), updatedAt: new Date() },
    }),
    ...(fields.slot !== existing.slot
      ? [prisma.userAvatarItem.updateMany({ where: { itemId: id, worn: true }, data: { worn: false } })]
      : []),
  ]);
  if (imageKey !== existing.imageKey) await deleteFile(existing.imageKey).catch(() => {});
  refresh();
  return { ok: true };
}

// A hidden item can't be chosen any more; learners who own it keep it.
// Moves an item to another level (dragged onto that level's tab on the
// admin page). Learners who already own it keep it.
export async function moveAvatarItem(id: string, level: number): Promise<Result> {
  await requireAdminProfile();
  if (!Number.isInteger(level) || level < 1) return { ok: false, error: "Choose a level to move it to." };
  const updated = await prisma.avatarItem.updateMany({ where: { id }, data: { level, updatedAt: new Date() } });
  if (updated.count === 0) return { ok: false, error: "That item no longer exists." };
  refresh();
  return { ok: true };
}

export async function setAvatarItemActive(id: string, active: boolean): Promise<void> {
  await requireAdminProfile();
  await prisma.avatarItem.update({ where: { id }, data: { active, updatedAt: new Date() } });
  refresh();
}

// Permanent: it's taken out of every wardrobe too, which gives those
// learners their pick back.
export async function deleteAvatarItem(id: string): Promise<void> {
  await requireAdminProfile();
  const item = await prisma.avatarItem.delete({ where: { id }, select: { imageKey: true } });
  await deleteFile(item.imageKey).catch(() => {});
  refresh();
}
