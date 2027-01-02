"use server";

import { revalidatePath } from "next/cache";
import { requireAdminProfile, requireUser } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { getLevelUpState, getWardrobe, markLevelSeen, type Wardrobe } from "@/lib/avatar";
import { clashingSlots, isAvatarSlot, parseDonguriConfig } from "@/lib/levels";

// Donguri's clothing, from the learner's side (see section 74 of
// supabase/schema.sql and lib/avatar.ts): each level reached lets them
// choose items for their wardrobe, from that level or below; they wear any
// of what they own — one per type, a full-body item instead of a top and
// bottoms — and change it whenever they like.
//
// None of these revalidate the dashboard layout: they're also used from the
// level-up modal shown on top of a finished test or review, and a layout
// revalidation there re-renders the session underneath and can knock it
// back to its empty state mid-choice (see the note on completeQuiz in
// lib/actions/vocab.ts). Callers refresh the header themselves once that's
// safe (refreshDashboardHeader).

function revalidateWardrobePages() {
  revalidatePath("/dashboard/profile");
  revalidatePath("/dashboard/wardrobe");
}

// A level-up the learner hasn't seen yet — e.g. crossed by an answer in a
// review they left before the results screen, or by daily challenge XP.
// Checked when they land on the dashboard or a course page (see
// LevelUpCelebration), the way badges are; null when there's nothing unseen.
export async function claimLevelUp(): Promise<{ newLevel: number } | null> {
  const user = await requireUser();
  const profile = await prisma.profile.findUniqueOrThrow({ where: { id: user.id }, select: { xp: true } });
  const { level, levelUpUnseen } = await getLevelUpState(user.id, profile.xp);
  return levelUpUnseen ? { newLevel: level } : null;
}

// Called when a level-up modal is dismissed — from a session's results
// screen or LevelUpCelebration — so it isn't shown again.
export async function markLevelUpSeen(level: number): Promise<void> {
  const user = await requireUser();
  await markLevelSeen(user.id, level);
}

// What the learner owns, can still choose, and is wearing.
export async function loadWardrobe(): Promise<Wardrobe> {
  const user = await requireUser();
  return getWardrobe(user.id);
}

// Adds an item to the learner's wardrobe with one of their picks, and puts
// it on. Only items at or below their level, while they have picks left.
export async function chooseAvatarItem(itemId: string): Promise<{ ok: true; wardrobe: Wardrobe } | { ok: false; error: string }> {
  const user = await requireUser();
  const wardrobe = await getWardrobe(user.id);
  const item = wardrobe.available.find((candidate) => candidate.id === itemId);
  if (!item) return { ok: false, error: "That item isn't available to you." };
  if (wardrobe.picksLeft <= 0) return { ok: false, error: "You've chosen everything your level allows." };

  await prisma.$transaction([
    prisma.userAvatarItem.updateMany({
      where: { userId: user.id, worn: true, item: { slot: { in: [item.slot, ...clashingSlots(item.slot)] } } },
      data: { worn: false },
    }),
    prisma.userAvatarItem.create({ data: { userId: user.id, itemId, worn: true } }),
  ]);
  revalidateWardrobePages();
  return { ok: true, wardrobe: await getWardrobe(user.id) };
}

// Puts on, or takes off, an item the learner owns. Putting one on takes off
// whatever's in its slot — and a top or bottoms for a full-body item, or a
// full-body item for a top or bottoms.
export async function setAvatarItemWorn(itemId: string, worn: boolean): Promise<Wardrobe> {
  const user = await requireUser();
  const owned = await prisma.userAvatarItem.findUnique({
    where: { userId_itemId: { userId: user.id, itemId } },
    select: { item: { select: { slot: true } } },
  });
  if (!owned || !isAvatarSlot(owned.item.slot)) throw new Error("You don't own that item.");

  const slot = owned.item.slot;
  await prisma.$transaction([
    ...(worn
      ? [
          prisma.userAvatarItem.updateMany({
            where: { userId: user.id, worn: true, item: { slot: { in: [slot, ...clashingSlots(slot)] } } },
            data: { worn: false },
          }),
        ]
      : []),
    prisma.userAvatarItem.update({ where: { userId_itemId: { userId: user.id, itemId } }, data: { worn } }),
  ]);
  revalidateWardrobePages();
  return getWardrobe(user.id);
}

// For admins testing the wardrobe on their own account: empties it — every
// pick back to choose again — and forgets which level-ups they've seen, so
// the level-up modal shows again next time they're on the dashboard.
export async function resetOwnWardrobe(): Promise<Wardrobe> {
  const admin = await requireAdminProfile();
  const profile = await prisma.profile.findUniqueOrThrow({ where: { id: admin.id }, select: { donguriConfig: true } });
  await prisma.$transaction([
    prisma.userAvatarItem.deleteMany({ where: { userId: admin.id } }),
    prisma.profile.update({
      where: { id: admin.id },
      data: { donguriConfig: { ...parseDonguriConfig(profile.donguriConfig), celebratedLevel: 0 } },
    }),
  ]);
  revalidateWardrobePages();
  return getWardrobe(admin.id);
}

// Puts on exactly these owned items and takes everything else off — for
// "Surprise me" (a random outfit) and "Take it all off" (none). One per
// type, and nothing that clashes (a full-body item with a top or bottoms).
export async function wearOutfit(itemIds: string[]): Promise<Wardrobe | { error: string }> {
  const user = await requireUser();
  const ids = [...new Set(itemIds)];
  const owned = await prisma.userAvatarItem.findMany({
    where: { userId: user.id, itemId: { in: ids } },
    select: { itemId: true, item: { select: { slot: true } } },
  });
  if (owned.length !== ids.length) return { error: "You don't own all of those." };
  const slots = owned.map((row) => row.item.slot).filter(isAvatarSlot);
  const clash = slots.some(
    (slot, index) => slots.indexOf(slot) !== index || clashingSlots(slot).some((other) => slots.includes(other)),
  );
  if (slots.length !== owned.length || clash) return { error: "Those can't all be worn together." };

  await prisma.$transaction([
    prisma.userAvatarItem.updateMany({ where: { userId: user.id, itemId: { notIn: ids } }, data: { worn: false } }),
    prisma.userAvatarItem.updateMany({ where: { userId: user.id, itemId: { in: ids } }, data: { worn: true } }),
  ]);
  revalidateWardrobePages();
  return getWardrobe(user.id);
}
