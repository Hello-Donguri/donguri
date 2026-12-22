// Levels, and the clothing Donguri wears. Plain functions and types, usable
// on the server and in the browser — the levels themselves (the XP each
// starts at) live in the avatar_levels table, edited on the admin "Avatar"
// page, and are passed in as `thresholds`: on the server from
// getLevelThresholds (lib/avatar.ts), in the browser from useLevelThresholds
// (components/levels/levels-provider.tsx).

// --- Levels ---------------------------------------------------------------------

// A learner's level: how many levels' XP their XP has reached. `thresholds`
// is each level's starting XP, level 1 first.
export function levelForXp(xp: number, thresholds: number[]): number {
  let level = 0;
  for (const threshold of thresholds) {
    if (xp >= threshold) {
      level += 1;
    } else {
      break;
    }
  }
  return level;
}

// Inclusive lower bound / exclusive upper bound (null = no ceiling) of XP for
// a given level — e.g. level 1 is [10, 50).
export function xpRangeForLevel(level: number, thresholds: number[]): { min: number; max: number | null } {
  const min = level <= 0 ? 0 : (thresholds[level - 1] ?? 0);
  const max = level < thresholds.length ? thresholds[level] : null;
  return { min, max };
}

// XP is a float (the streak bonus awards half-points), but only ever lands
// on a whole number or a half — so this only ever needs zero or one decimal
// place, never "15.00" or similar.
export function formatXp(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

// --- Clothing -------------------------------------------------------------------

// The kinds of clothing, in the order they're drawn — so a top goes over
// bottoms, a belt over both (or a full-body item), and a hat over
// everything. A full-body item is worn instead of a top and bottoms.
export const AVATAR_SLOTS = ["feet", "bottoms", "top", "full_body", "belt", "mouth", "nose", "eyes", "head"] as const;
export type AvatarSlot = (typeof AVATAR_SLOTS)[number];

export function isAvatarSlot(value: unknown): value is AvatarSlot {
  return typeof value === "string" && (AVATAR_SLOTS as readonly string[]).includes(value);
}

// Slots that can't be worn alongside `slot` — besides another item in it.
export function clashingSlots(slot: AvatarSlot): AvatarSlot[] {
  if (slot === "full_body") return ["top", "bottoms"];
  if (slot === "top" || slot === "bottoms") return ["full_body"];
  return [];
}

// One worn item, ready to draw over the mascot: its image, its centre
// (`x`, `y`) and width (`scale`) as fractions of the mascot's own size, and
// whether it's mirrored left to right (`flip`) or upside down, and where it
// sits in the stack (`stackOrder`: 0 or more over Donguri, below 0 behind).
export type AvatarLayer = {
  id: string;
  slot: AvatarSlot;
  image: string;
  x: number;
  y: number;
  scale: number;
  flip?: boolean;
  flipVertical?: boolean;
  stackOrder?: number;
  // Where the picture has something drawn, as [left, top, right, bottom]
  // fractions of its square (see lib/avatar-content-box.ts) — missing or
  // empty: the whole square.
  contentBox?: number[];
};

// Everything a Donguri is wearing, in drawing order (see sortOutfit) —
// empty for the plain mascot.
export type Outfit = AvatarLayer[];

export function sortOutfit(layers: AvatarLayer[]): Outfit {
  return [...layers].sort(
    (a, b) =>
      (a.stackOrder ?? 0) - (b.stackOrder ?? 0) || AVATAR_SLOTS.indexOf(a.slot) - AVATAR_SLOTS.indexOf(b.slot),
  );
}

// Stacking orders an admin can give an item (section 78 of
// supabase/schema.sql).
export const MIN_STACK_ORDER = -10;
export const MAX_STACK_ORDER = 10;

// --- donguri_config -------------------------------------------------------------

// The `donguri_config` column is a free-form JSON blob the user can also
// hand-edit as raw text from the profile page, so this only ever reads the
// key the level system owns and otherwise leaves the object alone — every
// write spreads the existing parsed value first so unrelated hand-edited
// keys survive.
export type DonguriConfig = {
  // The highest level whose level-up modal the learner has dismissed (see
  // markLevelSeen in lib/avatar.ts). Absent reads as 0.
  celebratedLevel?: number;
  [key: string]: unknown;
};

export function celebratedLevel(config: DonguriConfig): number {
  return typeof config.celebratedLevel === "number" ? config.celebratedLevel : 0;
}

export function parseDonguriConfig(value: unknown): DonguriConfig {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as DonguriConfig)
    : {};
}
