"use client";

import { useEffect, useOptimistic, useState, useTransition } from "react";
import { Check, Loader2, Lock, Sparkles } from "lucide-react";
import { DonguriAvatar } from "@/components/icons/DonguriAvatar";
import { useTranslations } from "@/components/i18n/locale-provider";
import { chooseAvatarItem, loadWardrobe, setAvatarItemWorn, wearOutfit } from "@/lib/actions/donguri";
import type { AvatarItemView, Wardrobe as WardrobeData } from "@/lib/avatar";
import { clashingSlots, sortOutfit, type AvatarSlot, type Outfit } from "@/lib/levels";
import { cn } from "@/lib/utils";
import { Text } from "@/components/ui/text";

// Donguri's clothing, from the learner's side (see lib/actions/donguri.ts):
// their Donguri as it looks now; the items they can choose with the picks
// their level gives them; what they own, to put on or take off — one per
// type; and a peek at the next level's items. On the profile page, and in
// the level-up modal (`highlightLevel` marks that level's items as new).

type TFunction = ReturnType<typeof useTranslations>;

// Written out one by one so the i18n extractor finds each key.
export function avatarSlotLabel(slot: AvatarSlot, t: TFunction): string {
  switch (slot) {
    case "head":
      return t("avatar_slot.head", "Head");
    case "eyes":
      return t("avatar_slot.eyes", "Eyes");
    case "nose":
      return t("avatar_slot.nose", "Nose");
    case "mouth":
      return t("avatar_slot.mouth", "Mouth");
    case "top":
      return t("avatar_slot.top", "Top");
    case "bottoms":
      return t("avatar_slot.bottoms", "Bottoms");
    case "belt":
      return t("avatar_slot.belt", "Belt");
    case "feet":
      return t("avatar_slot.feet", "Feet");
    case "full_body":
      return t("avatar_slot.full_body", "Full body");
  }
}

export function wornOutfit(wardrobe: WardrobeData): Outfit {
  return sortOutfit(
    wardrobe.owned
      .filter((item) => item.worn)
      .map(({ id, slot, image, x, y, scale, flip, flipVertical, stackOrder }) => ({
        id,
        slot,
        image,
        x,
        y,
        scale,
        flip,
        flipVertical,
        stackOrder,
      })),
  );
}

// A change made in the wardrobe, applied straight away (see useOptimistic
// below) while the server saves it — choosing an item, or putting one on or
// taking it off.
export type WardrobeChange =
  | { kind: "choose"; itemId: string }
  | { kind: "wear"; itemId: string; worn: boolean }
  | { kind: "outfit"; itemIds: string[] };

// What the wardrobe will look like once `change` is saved, mirroring
// chooseAvatarItem and setAvatarItemWorn (lib/actions/donguri.ts): putting
// something on takes off whatever's in its slot, and anything it clashes
// with.
export function applyChange(wardrobe: WardrobeData, change: WardrobeChange): WardrobeData {
  if (change.kind === "outfit") {
    return { ...wardrobe, owned: wardrobe.owned.map((owned) => ({ ...owned, worn: change.itemIds.includes(owned.id) })) };
  }
  const item =
    change.kind === "choose"
      ? wardrobe.available.find((candidate) => candidate.id === change.itemId)
      : wardrobe.owned.find((candidate) => candidate.id === change.itemId);
  if (!item) return wardrobe;
  const putOn = change.kind === "choose" || change.worn;
  const blocked = new Set<AvatarSlot>([item.slot, ...clashingSlots(item.slot)]);
  const owned = wardrobe.owned.map((owned) => {
    if (owned.id === item.id) return { ...owned, worn: putOn };
    return putOn && owned.worn && blocked.has(owned.slot) ? { ...owned, worn: false } : owned;
  });
  if (change.kind === "wear") return { ...wardrobe, owned };
  return {
    ...wardrobe,
    owned: [...owned, { ...item, worn: true }],
    available: wardrobe.available.filter((candidate) => candidate.id !== item.id),
    picksLeft: Math.max(0, wardrobe.picksLeft - 1),
  };
}

// The wardrobe and the changes made to it (see lib/actions/donguri.ts),
// each shown at once while it saves (useOptimistic) and undone if the save
// fails. One change at a time, so a slow save can't land after a later one —
// a change asked for while one is saving is ignored (and returns false).
export function useWardrobeActions(initial: WardrobeData | null, onChange?: (wardrobe: WardrobeData) => void) {
  const t = useTranslations();
  const [saved, setSaved] = useState<WardrobeData | null>(initial);
  const [wardrobe, addChange] = useOptimistic(saved, (current: WardrobeData | null, change: WardrobeChange) =>
    current ? applyChange(current, change) : current,
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const run = (
    change: WardrobeChange,
    save: () => Promise<WardrobeData | { error: string }>,
    onSaved?: (wardrobe: WardrobeData) => void,
  ): boolean => {
    if (pending) return false;
    startTransition(async () => {
      setError(null);
      addChange(change);
      const result = await save().catch(() => null);
      if (result && !("error" in result)) {
        // After an await, React needs the update marked as part of the
        // transition again, so the saved wardrobe replaces the optimistic
        // one in the same render (no flicker back).
        startTransition(() => {
          setSaved(result);
          onChange?.(result);
          onSaved?.(result);
        });
      } else {
        setError(result?.error ?? t("wardrobe.failed", "Something went wrong. Try again."));
      }
    });
    return true;
  };

  return {
    wardrobe,
    setSaved,
    pending,
    error,
    setError,
    choose: (itemId: string, onSaved?: (wardrobe: WardrobeData) => void) =>
      run(
        { kind: "choose", itemId },
        async () => {
          const result = await chooseAvatarItem(itemId);
          return result.ok ? result.wardrobe : { error: result.error };
        },
        onSaved,
      ),
    setWorn: (itemId: string, worn: boolean) =>
      run({ kind: "wear", itemId, worn }, () => setAvatarItemWorn(itemId, worn)),
    wearOutfit: (itemIds: string[]) => run({ kind: "outfit", itemIds }, () => wearOutfit(itemIds)),
  };
}

// Slots in the order learners think of them — head down, full body last.
const SLOT_ORDER: AvatarSlot[] = ["head", "eyes", "nose", "mouth", "top", "belt", "bottoms", "full_body", "feet"];

function ItemTile({
  item,
  selected = false,
  badge,
  disabled,
  dimmed = false,
  onClick,
}: {
  item: AvatarItemView;
  selected?: boolean;
  badge?: string;
  disabled?: boolean;
  dimmed?: boolean;
  onClick?: () => void;
}) {
  const content = (
    <>
      {badge && (
        <span className="absolute -top-2 -right-2 z-10 rounded-full bg-shu px-2 py-0.5 text-[10px] font-bold text-washi">
          {badge}
        </span>
      )}
      {selected && (
        <span className="absolute top-1.5 left-1.5 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-ai text-washi">
          <Check aria-hidden className="h-3 w-3" strokeWidth={3} />
        </span>
      )}
      {/* eslint-disable-next-line @next/next/no-img-element -- bunny.net images of any shape, shown as-is */}
      <img src={item.image} alt="" className={cn("h-14 w-14 object-contain", item.flip && "-scale-x-100", item.flipVertical && "-scale-y-100")} />
      <span className="line-clamp-2 text-xs font-medium leading-tight">{item.name}</span>
    </>
  );
  const className = cn(
    "relative flex flex-col items-center gap-1.5 rounded-2xl border p-2.5 text-center transition",
    selected ? "border-ai bg-ai-soft/40 text-ai-dark" : "border-sumi/10 bg-washi text-sumi",
    dimmed && "opacity-50",
  );
  if (!onClick) return <div className={className}>{content}</div>;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      className={cn(className, "hover:border-ai/40 disabled:cursor-not-allowed disabled:opacity-60")}
    >
      {content}
    </button>
  );
}

export function Wardrobe({
  initial,
  highlightLevel,
  onChange,
  className,
}: {
  // Loaded here when not given (the level-up modal).
  initial?: WardrobeData;
  highlightLevel?: number;
  // After each change — e.g. to refresh the header's Donguri.
  onChange?: (wardrobe: WardrobeData) => void;
  className?: string;
}) {
  const t = useTranslations();
  const { wardrobe, setSaved, error, setError, choose, setWorn } = useWardrobeActions(initial ?? null, onChange);

  useEffect(() => {
    if (initial) return;
    let active = true;
    loadWardrobe()
      .then((loaded) => {
        if (active) setSaved(loaded);
      })
      .catch(() => {
        if (active) setError(t("wardrobe.load_failed", "Couldn't load your wardrobe. Try again later."));
      });
    return () => {
      active = false;
    };
  }, [initial, t, setSaved, setError]);

  if (!wardrobe) {
    return (
      <div className={cn("flex justify-center py-10", className)}>
        {error ? (
          <Text variant="small">{error}</Text>
        ) : (
          <Loader2 aria-hidden className="h-6 w-6 animate-spin text-ai" />
        )}
      </div>
    );
  }

  const toggleWorn = setWorn;

  const ownedBySlot = SLOT_ORDER.map((slot) => ({
    slot,
    items: wardrobe.owned.filter((item) => item.slot === slot),
  })).filter((group) => group.items.length > 0);
  const canChoose = wardrobe.picksLeft > 0 && wardrobe.available.length > 0;
  const newBadge = t("wardrobe.new_badge", "New!");

  return (
    <div className={cn("flex flex-col gap-5", className)}>
      <div className="flex justify-center">
        <DonguriAvatar outfit={wornOutfit(wardrobe)} className="w-36 sm:w-44" />
      </div>

      {canChoose && (
        <section className="flex flex-col gap-2 rounded-2xl border border-kin/40 bg-kin/10 p-3">
          <Text variant="title" className="flex items-center gap-1.5 text-sm">
            <Sparkles aria-hidden className="h-4 w-4 text-acorn" />
            {t("wardrobe.choose_count", "Choose {{count}} new item(s) for your wardrobe", {
              count: wardrobe.picksLeft,
            })}
          </Text>
          <div className="grid grid-cols-3 gap-2.5 pt-1 sm:grid-cols-4">
            {wardrobe.available.map((item) => (
              <ItemTile
                key={item.id}
                item={item}
                badge={item.level === highlightLevel ? newBadge : undefined}
                onClick={() => choose(item.id)}
              />
            ))}
          </div>
        </section>
      )}

      {wardrobe.picksLeft > 0 && wardrobe.available.length === 0 && (
        <Text variant="small" className="rounded-2xl border border-dashed border-card-border px-4 py-3 text-center">
          {t("wardrobe.nothing_to_choose", "You've got picks left — new items are on their way.")}
        </Text>
      )}

      {ownedBySlot.length > 0 ? (
        <section className="flex flex-col gap-3">
          <Text variant="title" className="text-sm">{t("wardrobe.yours", "Your wardrobe")}</Text>
          <Text variant="caption" className="-mt-2">
            {t("wardrobe.yours_hint", "Tap to put something on or take it off — one of each type at a time.")}
          </Text>
          {ownedBySlot.map(({ slot, items }) => (
            <div key={slot} className="flex flex-col gap-1.5">
              <Text variant="eyebrow" className="text-[11px] tracking-[0.14em]">
                {avatarSlotLabel(slot, t)}
              </Text>
              <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                {items.map((item) => (
                  <ItemTile
                    key={item.id}
                    item={item}
                    selected={item.worn}
                        onClick={() => toggleWorn(item.id, !item.worn)}
                  />
                ))}
              </div>
            </div>
          ))}
        </section>
      ) : (
        !canChoose && (
          <Text variant="small" className="text-center">
            {wardrobe.upcoming
              ? t("wardrobe.reach_level", "Reach Level {{level}} to choose your first item.", {
                  level: wardrobe.upcoming.level,
                })
              : t("wardrobe.empty", "No clothing yet — check back soon.")}
          </Text>
        )
      )}

      {wardrobe.upcoming && wardrobe.upcoming.items.length > 0 && (
        <section className="flex flex-col gap-1.5">
          <Text variant="eyebrow" className="flex items-center gap-1.5 text-[11px] tracking-[0.14em]">
            <Lock aria-hidden className="h-3 w-3" />
            {t("wardrobe.upcoming", "Coming at Level {{level}}", { level: wardrobe.upcoming.level })}
          </Text>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
            {wardrobe.upcoming.items.map((item) => (
              <ItemTile key={item.id} item={item} dimmed />
            ))}
          </div>
        </section>
      )}

      {error && (
        <Text variant="small" role="alert" className="text-center text-shu-dark">
          {error}
        </Text>
      )}
    </div>
  );
}
