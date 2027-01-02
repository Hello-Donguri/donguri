import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { imageUrl } from "@/lib/bunny";
import {
  celebratedLevel,
  isAvatarSlot,
  levelForXp,
  parseDonguriConfig,
  sortOutfit,
  type AvatarLayer,
  type AvatarSlot,
  type Outfit,
} from "@/lib/levels";

// Levels and Donguri's clothing on the server (see section 74 of
// supabase/schema.sql). The admin "Avatar" page edits both; its actions
// refresh AVATAR_TAG so the cached levels and items here update at once.

export const AVATAR_TAG = "avatar";

export type AvatarLevelRow = { level: number; xpRequired: number; picks: number };

// Every level, lowest first — cached, as they change only when an admin
// edits them.
export async function getAvatarLevels(): Promise<AvatarLevelRow[]> {
  "use cache";
  cacheLife("days");
  cacheTag(AVATAR_TAG);

  const rows = await prisma.avatarLevel.findMany({ orderBy: { level: "asc" } });
  return rows.map((row) => ({ level: row.level, xpRequired: Number(row.xpRequired), picks: row.picks }));
}

// Each level's starting XP, level 1 first — what levelForXp and
// xpRangeForLevel (lib/levels.ts) take.
export async function getLevelThresholds(): Promise<number[]> {
  return (await getAvatarLevels()).map((level) => level.xpRequired);
}

export async function getLevelForXp(xp: number): Promise<number> {
  return levelForXp(xp, await getLevelThresholds());
}

// --- Outfits --------------------------------------------------------------------

export type AvatarItemRow = {
  id: string;
  name: string;
  slot: AvatarSlot;
  level: number;
  imageKey: string;
  x: number;
  y: number;
  scale: number;
  flip: boolean;
  flipVertical: boolean;
  stackOrder: number;
  contentBox: number[];
  active: boolean;
};

export type AvatarItemView = Omit<AvatarItemRow, "imageKey"> & { image: string };

function toItemView(item: AvatarItemRow): AvatarItemView {
  const { imageKey, ...rest } = item;
  return { ...rest, image: imageUrl(imageKey) };
}

function toLayer(item: AvatarItemRow): AvatarLayer {
  return {
    id: item.id,
    slot: item.slot,
    image: imageUrl(item.imageKey),
    x: item.x,
    y: item.y,
    scale: item.scale,
    flip: item.flip,
    flipVertical: item.flipVertical,
    stackOrder: item.stackOrder,
    contentBox: item.contentBox,
  };
}

// Every clothing item, by level then type — cached like the levels.
export async function getAvatarItems(): Promise<AvatarItemRow[]> {
  "use cache";
  cacheLife("days");
  cacheTag(AVATAR_TAG);

  const items = await prisma.avatarItem.findMany({
    orderBy: [{ level: "asc" }, { slot: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      name: true,
      slot: true,
      level: true,
      imageKey: true,
      x: true,
      y: true,
      scale: true,
      flip: true,
      flipVertical: true,
      stackOrder: true,
      contentBox: true,
      active: true,
    },
  });
  return items.filter((item): item is AvatarItemRow => isAvatarSlot(item.slot));
}

// What each of these learners is wearing, for anywhere Donguris are shown
// (the header, leaderboards, followers…). Learners wearing nothing are
// simply missing from the map — the plain mascot.
export async function getOutfits(userIds: string[]): Promise<Map<string, Outfit>> {
  const ids = [...new Set(userIds)];
  if (ids.length === 0) return new Map();
  const [worn, items] = await Promise.all([
    prisma.userAvatarItem.findMany({ where: { userId: { in: ids }, worn: true }, select: { userId: true, itemId: true } }),
    getAvatarItems(),
  ]);
  const byId = new Map(items.map((item) => [item.id, item]));
  const layers = new Map<string, AvatarLayer[]>();
  for (const { userId, itemId } of worn) {
    const item = byId.get(itemId);
    if (!item) continue;
    layers.set(userId, [...(layers.get(userId) ?? []), toLayer(item)]);
  }
  return new Map([...layers].map(([userId, list]) => [userId, sortOutfit(list)]));
}

export async function getOutfit(userId: string): Promise<Outfit> {
  return (await getOutfits([userId])).get(userId) ?? [];
}

// --- Wardrobe -------------------------------------------------------------------

export type Wardrobe = {
  level: number;
  // Items owned, each marked worn or not.
  owned: (AvatarItemView & { worn: boolean })[];
  // Items they could choose now (at or below their level, not owned yet),
  // and how many more they can choose: each level reached gives its
  // `picks`, less what they own.
  available: AvatarItemView[];
  picksLeft: number;
  // The next level's items, to look forward to — and that level.
  upcoming: { level: number; items: AvatarItemView[] } | null;
};

export async function getWardrobe(userId: string): Promise<Wardrobe> {
  const [profile, levels, items, ownedRows] = await Promise.all([
    prisma.profile.findUniqueOrThrow({ where: { id: userId }, select: { xp: true } }),
    getAvatarLevels(),
    getAvatarItems(),
    prisma.userAvatarItem.findMany({ where: { userId }, select: { itemId: true, worn: true } }),
  ]);
  const level = levelForXp(profile.xp, levels.map((row) => row.xpRequired));
  const worn = new Map(ownedRows.map((row) => [row.itemId, row.worn]));
  const picksEarned = levels.filter((row) => row.level <= level).reduce((sum, row) => sum + row.picks, 0);
  const nextLevel = levels.find((row) => row.level > level)?.level ?? null;

  return {
    level,
    owned: items.filter((item) => worn.has(item.id)).map((item) => ({ ...toItemView(item), worn: worn.get(item.id)! })),
    available: items.filter((item) => item.active && item.level <= level && !worn.has(item.id)).map(toItemView),
    picksLeft: Math.max(0, picksEarned - ownedRows.length),
    upcoming:
      nextLevel === null
        ? null
        : {
            level: nextLevel,
            items: items.filter((item) => item.active && item.level === nextLevel).map(toItemView),
          },
  };
}

// --- Level-ups ------------------------------------------------------------------

export type LevelUpState = {
  level: number;
  // True until the learner dismisses this level's modal (see markLevelSeen),
  // so leaving before it shows never loses it.
  levelUpUnseen: boolean;
};

// Whether the learner has reached a level they haven't been shown yet —
// based on their XP now, not on crossing a level mid-session, since XP is
// awarded answer by answer and a level can be crossed in a session they
// leave early.
export async function getLevelUpState(userId: string, xp: number): Promise<LevelUpState> {
  const [profile, level] = await Promise.all([
    prisma.profile.findUniqueOrThrow({ where: { id: userId }, select: { donguriConfig: true } }),
    getLevelForXp(xp),
  ]);
  return { level, levelUpUnseen: level > celebratedLevel(parseDonguriConfig(profile.donguriConfig)) };
}

// Records that the learner has dismissed the level-up modal for `level`.
// Never moves backwards, and never past the level their XP has reached.
export async function markLevelSeen(userId: string, level: number): Promise<void> {
  const profile = await prisma.profile.findUniqueOrThrow({
    where: { id: userId },
    select: { xp: true, donguriConfig: true },
  });
  const config = parseDonguriConfig(profile.donguriConfig);
  const seen = Math.min(Math.max(level, celebratedLevel(config)), await getLevelForXp(profile.xp));
  if (seen === config.celebratedLevel) return;
  await prisma.profile.update({
    where: { id: userId },
    data: { donguriConfig: { ...config, celebratedLevel: seen } },
  });
}
