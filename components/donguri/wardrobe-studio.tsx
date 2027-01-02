"use client";

import { useEffect, useRef, useState, useTransition, type ComponentType, type SVGProps } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  Check,
  Crown,
  Download,
  Footprints,
  Glasses,
  Lock,
  Loader2,
  RotateCcw,
  Share2,
  Shirt,
  Shuffle,
  Sparkles,
  Wrench,
  X,
} from "lucide-react";
import DonguriMascot from "@/components/icons/DonguriMascot";
import { Confetti } from "@/components/ui/confetti";
import { useTranslations } from "@/components/i18n/locale-provider";
import { useWardrobeActions, wornOutfit } from "@/components/donguri/wardrobe";
import { resetOwnWardrobe } from "@/lib/actions/donguri";
import { refreshDashboardHeader } from "@/lib/actions/vocab";
import type { AvatarItemView, Wardrobe as WardrobeData } from "@/lib/avatar";
import { AVATAR_SLOTS, clashingSlots, sortOutfit, type AvatarLayer, type AvatarSlot, type Outfit } from "@/lib/levels";
import { cn } from "@/lib/utils";
import { Text } from "@/components/ui/text";

// The wardrobe page (/dashboard/wardrobe), as a little dressing room: Donguri
// centre stage on the left (sticky on wide screens), reacting to every
// change, with a deadpan comment on the outfit; the collection on the right,
// by category — rewards to choose with the picks each level gives, what's
// owned to put on and take off, and the next level's items, which can be
// tried on before they're earned. The outfit can be shared as a story-sized
// picture (app/api/donguri-card/route.tsx).

type TFunction = ReturnType<typeof useTranslations>;

// --- Categories -----------------------------------------------------------------

type CategoryId = "all" | "head" | "face" | "tops" | "bottoms" | "feet";

// A pair of trousers — lucide has no icon for them.
function BottomsIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M6 3h12l1 18h-5l-2-11-2 11H5Z" />
      <path d="M6 7h12" />
    </svg>
  );
}

const CATEGORIES: { id: CategoryId; slots: readonly AvatarSlot[]; Icon: ComponentType<SVGProps<SVGSVGElement>> }[] = [
  { id: "all", slots: AVATAR_SLOTS, Icon: Sparkles },
  { id: "head", slots: ["head"], Icon: Crown },
  { id: "face", slots: ["eyes", "nose", "mouth"], Icon: Glasses },
  { id: "tops", slots: ["top", "full_body"], Icon: Shirt },
  { id: "bottoms", slots: ["bottoms", "belt"], Icon: BottomsIcon },
  { id: "feet", slots: ["feet"], Icon: Footprints },
];

// Written out one by one so the i18n extractor finds each key.
function categoryLabel(id: CategoryId, t: TFunction): string {
  switch (id) {
    case "all":
      return t("wardrobe_studio.category_all", "All");
    case "head":
      return t("wardrobe_studio.category_head", "Headwear");
    case "face":
      return t("wardrobe_studio.category_face", "Face");
    case "tops":
      return t("wardrobe_studio.category_tops", "Tops");
    case "bottoms":
      return t("wardrobe_studio.category_bottoms", "Bottoms");
    case "feet":
      return t("wardrobe_studio.category_feet", "Shoes");
  }
}

// Each kind of item gets its own pale card colour.
const SLOT_TINT: Record<AvatarSlot, string> = {
  head: "bg-kin/15",
  eyes: "bg-sakura-soft/60",
  nose: "bg-sakura-soft/60",
  mouth: "bg-sakura-soft/60",
  top: "bg-ai-soft/60",
  full_body: "bg-ai-soft/60",
  bottoms: "bg-matcha-soft/60",
  belt: "bg-matcha-soft/60",
  feet: "bg-acorn-soft",
};

// --- Deadpan commentary ---------------------------------------------------------

type Quip =
  | "bare"
  | "full"
  | "everything"
  | "business"
  | "hat"
  | "eyes"
  | "feet"
  | "distinguished"
  | "occasion"
  | "questionable"
  | "trying"
  | "locked";

const FALLBACK_QUIPS: Quip[] = ["distinguished", "occasion", "questionable"];

function pickQuip(outfit: Outfit, trial: Trial | null): Quip {
  if (trial) return trial.kind === "locked" ? "locked" : "trying";
  const slots = new Set(outfit.map((layer) => layer.slot));
  if (outfit.length === 0) return "bare";
  if (slots.has("full_body")) return "full";
  if (outfit.length >= 4) return "everything";
  if (slots.has("head") && slots.has("top")) return "business";
  if (outfit.length === 1 && slots.has("head")) return "hat";
  if (slots.has("eyes")) return "eyes";
  if (slots.has("feet")) return "feet";
  // The same outfit always gets the same line.
  const hash = [...outfit.map((layer) => layer.id).join("")].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return FALLBACK_QUIPS[hash % FALLBACK_QUIPS.length];
}

function quipText(quip: Quip, t: TFunction): string {
  switch (quip) {
    case "bare":
      return t("wardrobe_studio.quip_bare", "Au naturel. Bold choice.");
    case "full":
      return t("wardrobe_studio.quip_full", "Fully committed to the look.");
    case "everything":
      return t("wardrobe_studio.quip_everything", "Wearing everything, just in case.");
    case "business":
      return t("wardrobe_studio.quip_business", "Business acorn.");
    case "hat":
      return t("wardrobe_studio.quip_hat", "A hat says a lot. This one says “hat”.");
    case "eyes":
      return t("wardrobe_studio.quip_eyes", "Seeing the world differently now.");
    case "feet":
      return t("wardrobe_studio.quip_feet", "Ready to go somewhere. Anywhere.");
    case "distinguished":
      return t("wardrobe_studio.quip_distinguished", "Looking rather distinguished.");
    case "occasion":
      return t("wardrobe_studio.quip_occasion", "Dressed for absolutely no occasion.");
    case "questionable":
      return t("wardrobe_studio.quip_questionable", "Questionable fashion choices. Love it.");
    case "trying":
      return t("wardrobe_studio.quip_trying", "Ooh. Is this me?");
    case "locked":
      return t("wardrobe_studio.quip_locked", "Not mine yet… but soon.");
  }
}

// --- Helpers --------------------------------------------------------------------

// An item being tried on: a reward not chosen yet, or a locked one from the
// next level — shown on Donguri but not saved.
type Trial = { item: AvatarItemView; kind: "reward" | "locked" };

function toLayer(item: AvatarItemView): AvatarLayer {
  const { id, slot, image, x, y, scale, flip, flipVertical, stackOrder, contentBox } = item;
  return { id, slot, image, x, y, scale, flip, flipVertical, stackOrder, contentBox };
}

// The outfit with `item` swapped in for whatever it would replace.
function withItem(outfit: Outfit, item: AvatarItemView): Outfit {
  const blocked = new Set<AvatarSlot>([item.slot, ...clashingSlots(item.slot)]);
  return sortOutfit([...outfit.filter((layer) => !blocked.has(layer.slot)), toLayer(item)]);
}

// A random outfit from what's owned — something in most slots, now and then
// a full-body item instead of a top and bottoms.
function randomOutfit(owned: AvatarItemView[]): string[] {
  const bySlot = new Map<AvatarSlot, AvatarItemView[]>();
  for (const item of owned) bySlot.set(item.slot, [...(bySlot.get(item.slot) ?? []), item]);
  const fullBody = (bySlot.get("full_body")?.length ?? 0) > 0 && Math.random() < 0.35;
  const ids: string[] = [];
  for (const slot of AVATAR_SLOTS) {
    if (fullBody ? slot === "top" || slot === "bottoms" : slot === "full_body") continue;
    const items = bySlot.get(slot);
    if (!items || Math.random() > 0.75) continue;
    ids.push(items[Math.floor(Math.random() * items.length)].id);
  }
  return ids;
}

function sameSet(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}

// --- Item card ------------------------------------------------------------------

function ItemCard({
  item,
  state,
  lockedLevel,
  onClick,
}: {
  item: AvatarItemView;
  // "reward": can be chosen with a pick now; "spare": could be, from a
  // level reached, but there are no picks left to choose it with.
  state: "worn" | "owned" | "reward" | "spare" | "trying" | "locked";
  lockedLevel?: number;
  onClick: () => void;
}) {
  const t = useTranslations();
  return (
    <motion.button
      type="button"
      layout
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.94 }}
      onClick={onClick}
      aria-pressed={state === "worn" || state === "trying"}
      className={cn(
        "group relative flex aspect-square flex-col items-center justify-between rounded-xl border-2 p-2 text-center",
        SLOT_TINT[item.slot],
        state === "worn" && "border-matcha",
        state === "trying" && "border-dashed border-acorn",
        (state === "owned" || state === "locked" || state === "spare") && "border-transparent hover:border-sumi/10",
        state === "reward" && "border-kin/60",
      )}
    >
      {state === "worn" && (
        <span className="absolute -top-2 -right-2 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-matcha text-washi shadow-sm">
          <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={3} />
        </span>
      )}
      {state === "locked" && (
        <span className="absolute top-1.5 right-1.5 z-10 flex items-center gap-0.5 rounded-full bg-raised/90 px-1.5 py-0.5 text-[10px] font-bold text-sumi-soft">
          <Lock aria-hidden className="h-2.5 w-2.5" />
          {lockedLevel}
        </span>
      )}
      {(state === "reward" || state === "spare") && (
        <span className="absolute top-1.5 left-1.5 z-10 rounded-full bg-raised/90 px-1.5 py-0.5 text-[10px] font-bold text-sumi-soft">
          {t("wardrobe_studio.level_short", "Lv {{level}}", { level: item.level })}
        </span>
      )}
      {state === "reward" && (
        <span className="absolute -top-2 -right-2 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-kin text-sumi shadow-sm">
          <Sparkles aria-hidden className="h-3.5 w-3.5" />
        </span>
      )}
      <span className="flex min-h-0 w-full flex-1 items-center justify-center">
        {/* eslint-disable-next-line @next/next/no-img-element -- bunny.net SVGs of any shape, shown as-is */}
        <img
          src={item.image}
          alt=""
          draggable={false}
          className={cn(
            "max-h-full w-[82%] object-contain transition duration-200 group-hover:scale-110 group-hover:-rotate-3",
            item.flip && "-scale-x-100",
            item.flipVertical && "-scale-y-100",
          )}
        />
      </span>
      <span className="w-full truncate pt-1 text-[11px] leading-tight font-semibold text-sumi">{item.name}</span>
      <span className="sr-only">
        {state === "worn"
          ? t("wardrobe_studio.state_worn", "Wearing")
          : state === "locked"
            ? t("wardrobe_studio.state_locked", "Unlocks at Level {{level}}", { level: lockedLevel ?? 0 })
            : ""}
      </span>
    </motion.button>
  );
}

function ItemGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 xl:grid-cols-5">{children}</div>;
}

// --- Share ----------------------------------------------------------------------

// A preview of the story picture, with a button to send it to the share
// sheet (Instagram and friends, on phones) or save it. The picture is
// fetched when this opens, so the share itself happens straight from the
// tap — browsers only open the share sheet from a fresh tap.
function ShareDialog({ open, version, onClose }: { open: boolean; version: string; onClose: () => void }) {
  const t = useTranslations();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [file, setFile] = useState<{ version: string; file: File; url: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (!open || file?.version === version) return;
    let active = true;
    fetch(`/api/donguri-card?v=${encodeURIComponent(version)}`, { cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.blob();
      })
      .then((blob) => {
        if (!active) return;
        setFile((current) => {
          if (current) URL.revokeObjectURL(current.url);
          return {
            version,
            file: new File([blob], "my-donguri.png", { type: "image/png" }),
            url: URL.createObjectURL(blob),
          };
        });
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [open, version, file?.version]);

  const ready = file?.version === version ? file : null;
  const canShareFiles =
    ready !== null && typeof navigator !== "undefined" && navigator.canShare?.({ files: [ready.file] }) === true;

  const save = () => {
    if (!ready) return;
    const link = document.createElement("a");
    link.href = ready.url;
    link.download = ready.file.name;
    link.click();
    setNote(t("wardrobe_studio.share_saved", "Saved! Add it to your Instagram story from your photos."));
  };

  const share = async () => {
    if (!ready) return;
    try {
      await navigator.share({ files: [ready.file] });
    } catch (error) {
      // Closing the share sheet isn't a failure.
      if (!(error instanceof DOMException && error.name === "AbortError")) save();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
      aria-label={t("wardrobe_studio.share_title", "Share your Donguri")}
      className="m-auto w-[min(24rem,calc(100vw-2rem))] rounded-3xl bg-washi p-5 text-sumi shadow-xl backdrop:bg-sumi/50"
    >
      <div className="flex items-center justify-between">
        <Text variant="h3" as="h2" tone="inherit">{t("wardrobe_studio.share_title", "Share your Donguri")}</Text>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("common.close", "Close")}
          className="flex h-8 w-8 items-center justify-center rounded-full text-sumi-soft transition hover:bg-sumi/5 hover:text-sumi"
        >
          <X aria-hidden className="h-4 w-4" />
        </button>
      </div>
      <Text variant="small" className="mt-1">
        {t("wardrobe_studio.share_hint", "Story-sized, ready for Instagram.")}
      </Text>
      <div className="mx-auto mt-4 flex aspect-[9/16] w-48 items-center justify-center overflow-hidden rounded-2xl border border-card-border bg-washi-soft">
        {ready ? (
          // eslint-disable-next-line @next/next/no-img-element -- a local object URL
          <img src={ready.url} alt={t("wardrobe_studio.share_preview", "Your Donguri, ready to share")} className="h-full w-full object-cover" />
        ) : failed ? (
          <Text variant="caption" className="px-4 text-center">
            {t("wardrobe_studio.share_failed", "Couldn't make the picture. Try again later.")}
          </Text>
        ) : (
          <Loader2 aria-hidden className="h-6 w-6 animate-spin text-acorn" />
        )}
      </div>
      <div className="mt-5 flex flex-col gap-2">
        {canShareFiles && (
          <button
            type="button"
            onClick={share}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-matcha font-semibold text-washi transition hover:bg-matcha-dark"
          >
            <Share2 aria-hidden className="h-4 w-4" />
            {t("wardrobe_studio.share_to_instagram", "Share to Instagram")}
          </button>
        )}
        <button
          type="button"
          onClick={save}
          disabled={!ready}
          className={cn(
            "inline-flex h-11 items-center justify-center gap-2 rounded-full font-semibold transition disabled:opacity-50",
            canShareFiles
              ? "border border-ghost-border text-ghost-text hover:bg-ghost-hover"
              : "bg-matcha text-washi hover:bg-matcha-dark",
          )}
        >
          <Download aria-hidden className="h-4 w-4" />
          {t("wardrobe_studio.share_save", "Save the picture")}
        </button>
        {note && <Text variant="caption" className="text-center">{note}</Text>}
      </div>
    </dialog>
  );
}

// --- The dressing room ----------------------------------------------------------

function DressingRoom({
  outfit,
  level,
  quip,
  celebrate,
  trial,
  picksLeft,
  nextLevel,
  pending,
  onKeep,
  onEndTrial,
}: {
  outfit: Outfit;
  level: number;
  quip: string;
  celebrate: number;
  trial: Trial | null;
  picksLeft: number;
  // When the next pick comes, if there's a level still to reach.
  nextLevel: number | null;
  pending: boolean;
  onKeep: () => void;
  onEndTrial: () => void;
}) {
  const t = useTranslations();
  const reduceMotion = useReducedMotion();
  // Changes whenever the outfit does, so Donguri hops for each change.
  const outfitKey = outfit.map((layer) => layer.id).join("|") || "bare";

  return (
    <div className="relative aspect-[4/5] w-full overflow-hidden rounded-3xl border border-card-border bg-washi-soft">
      {/* The wall: soft dots, and an arched mirror behind Donguri. */}
      <svg aria-hidden className="absolute inset-0 h-full w-full text-acorn/10">
        <defs>
          <pattern id="wardrobe-dots" width="28" height="28" patternUnits="userSpaceOnUse">
            <circle cx="7" cy="7" r="2.5" fill="currentColor" />
            <circle cx="21" cy="21" r="2.5" fill="currentColor" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#wardrobe-dots)" />
      </svg>
      <div
        aria-hidden
        className="absolute top-[9%] left-1/2 h-[64%] w-[58%] -translate-x-1/2 rounded-t-full border-[6px] border-acorn/20 bg-raised/80"
      />
      {/* The floor, and a round rug to stand on. */}
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-[23%] border-t-4 border-acorn/15 bg-acorn-soft" />
      <div
        aria-hidden
        className="absolute bottom-[8%] left-1/2 h-[11%] w-[66%] -translate-x-1/2 rounded-[50%] border-4 border-kin/50 bg-kin/25"
      >
        <div className="absolute inset-2 rounded-[50%] border-2 border-dashed border-kin/50" />
      </div>

      {/* Level, and what Donguri thinks of the outfit. */}
      <span className="absolute top-4 left-4 z-10 rounded-full bg-matcha px-3 py-1 text-xs font-bold text-washi">
        {t("wardrobe_studio.level", "Level {{level}}", { level })}
      </span>
      <motion.p
        key={quip}
        initial={reduceMotion ? false : { opacity: 0, y: 6, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 320, damping: 20 }}
        aria-live="polite"
        className="absolute top-4 right-4 z-10 max-w-[58%] rounded-2xl rounded-br-sm border border-card-border bg-raised px-3 py-2 text-right text-xs font-semibold text-sumi shadow-sm sm:text-sm"
      >
        {quip}
      </motion.p>

      {/* Donguri, standing on the rug — hopping, wiggling, at each change. */}
      <motion.div
        key={outfitKey}
        animate={reduceMotion ? undefined : { y: [0, -26, 0, -8, 0], rotate: [0, -4, 4, -2, 0] }}
        transition={{ duration: 0.7, ease: "easeOut" }}
        className="absolute bottom-[13%] left-1/2 h-[68%] w-[72%] -translate-x-1/2"
        style={{ transformOrigin: "50% 100%" }}
      >
        <DonguriMascot outfit={outfit} preserveAspectRatio="xMidYMax meet" className="h-full w-full" />
      </motion.div>

      {celebrate > 0 && !reduceMotion && <Confetti key={celebrate} pieces={40} />}

      {/* Trying something on: keep it, or take it off. */}
      {trial && (
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="absolute inset-x-3 bottom-3 z-10 flex items-center gap-3 rounded-2xl border border-card-border bg-raised/95 p-3 shadow-sm"
        >
          <div className="min-w-0 flex-1">
            <Text variant="small" tone="default" className="truncate font-bold">
              {t("wardrobe_studio.trying_on", "Trying on: {{name}}", { name: trial.item.name })}
            </Text>
            <Text variant="caption">
              {trial.kind === "locked"
                ? t("wardrobe_studio.trial_locked", "Unlocks at Level {{level}}", { level: trial.item.level })
                : picksLeft > 0
                  ? t("wardrobe_studio.trial_reward", "{{count}} pick(s) left", { count: picksLeft })
                  : nextLevel
                    ? t("wardrobe_studio.trial_no_picks", "Your next pick comes at Level {{level}}", { level: nextLevel })
                    : t("wardrobe_studio.trial_no_picks_top", "No picks left")}
            </Text>
          </div>
          {trial.kind === "reward" && (
            <button
              type="button"
              onClick={onKeep}
              disabled={pending || picksLeft <= 0}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-matcha px-4 text-sm font-semibold text-washi transition hover:bg-matcha-dark disabled:opacity-60"
            >
              <Sparkles aria-hidden className="h-4 w-4" />
              {t("wardrobe_studio.keep", "Keep it")}
            </button>
          )}
          <button
            type="button"
            onClick={onEndTrial}
            aria-label={t("wardrobe_studio.take_off", "Take it off")}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sumi-soft transition hover:bg-sumi/5 hover:text-sumi"
          >
            <X aria-hidden className="h-4 w-4" />
          </button>
        </motion.div>
      )}
    </div>
  );
}

// --- The page -------------------------------------------------------------------

export function WardrobeStudio({
  wardrobe: initial,
  totalItems,
  progress,
  isAdmin,
}: {
  wardrobe: WardrobeData;
  // Every item learners can collect, for the "3 of 12" counter.
  totalItems: number;
  // The learner's XP and the current level's range, for the progress bar —
  // `max` null at the top level.
  progress: { xp: number; min: number; max: number | null };
  isAdmin: boolean;
}) {
  const t = useTranslations();
  const { wardrobe: current, setSaved, pending, error, setError, choose, setWorn, wearOutfit } = useWardrobeActions(
    initial,
    () => {
      refreshDashboardHeader().catch(() => {});
    },
  );
  const wardrobe = current ?? initial;
  const [category, setCategory] = useState<CategoryId>("all");
  const [trial, setTrial] = useState<Trial | null>(null);
  const [celebrate, setCelebrate] = useState(0);
  const [sharing, setSharing] = useState(false);
  const [resetting, startReset] = useTransition();

  const worn = wornOutfit(wardrobe);
  const shown = trial ? withItem(worn, trial.item) : worn;
  const inCategory = (item: AvatarItemView) =>
    (CATEGORIES.find((entry) => entry.id === category)?.slots ?? AVATAR_SLOTS).includes(item.slot);

  // Everything from the levels reached so far that isn't owned yet — this
  // level's and earlier ones' alike. Choosable while there are picks left;
  // otherwise still shown (and tried on), waiting for the next pick.
  const canPick = wardrobe.picksLeft > 0;
  const unpicked = wardrobe.available;
  const rewards = canPick ? unpicked : [];
  const owned = wardrobe.owned;
  const upcoming = wardrobe.upcoming?.items ?? [];
  const hasRewardIn = (id: CategoryId) =>
    rewards.some((item) => (CATEGORIES.find((entry) => entry.id === id)?.slots ?? []).includes(item.slot));

  const keep = () => {
    if (!trial || trial.kind !== "reward" || !canPick) return;
    const { id } = trial.item;
    choose(id, () => {
      setTrial(null);
      setCelebrate((count) => count + 1);
    });
  };

  const surprise = () => {
    if (owned.length === 0) return;
    const now = owned.filter((item) => item.worn).map((item) => item.id);
    let next = randomOutfit(owned);
    for (let tries = 0; tries < 6 && sameSet(next, now); tries += 1) next = randomOutfit(owned);
    setTrial(null);
    wearOutfit(next);
  };

  const reset = () => {
    if (
      !confirm(
        t(
          "wardrobe.reset_confirm",
          "Reset your wardrobe? Everything you own goes, your picks come back, and the level-up message shows again.",
        ),
      )
    ) {
      return;
    }
    startReset(async () => {
      setError(null);
      const next = await resetOwnWardrobe().catch(() => null);
      if (!next) {
        setError(t("wardrobe.failed", "Something went wrong. Try again."));
        return;
      }
      startReset(() => {
        setSaved(next);
        setTrial(null);
      });
      refreshDashboardHeader().catch(() => {});
    });
  };

  const span = progress.max === null ? null : progress.max - progress.min;
  const percent = span ? Math.min(100, Math.max(0, ((progress.xp - progress.min) / span) * 100)) : 100;

  const visibleUnpicked = unpicked.filter(inCategory);
  const visibleOwned = owned.filter(inCategory);
  const visibleUpcoming = upcoming.filter(inCategory);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      {/* Left: the dressing room. */}
      <div className="flex flex-col gap-3 lg:sticky lg:top-24">
        <DressingRoom
          outfit={shown}
          level={wardrobe.level}
          quip={quipText(pickQuip(shown, trial), t)}
          celebrate={celebrate}
          trial={trial}
          picksLeft={wardrobe.picksLeft}
          nextLevel={wardrobe.upcoming?.level ?? null}
          pending={pending}
          onKeep={keep}
          onEndTrial={() => setTrial(null)}
        />

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={surprise}
            disabled={owned.length === 0}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full border border-card-border bg-raised text-sm font-semibold text-sumi transition hover:-translate-y-0.5 hover:border-acorn/40 active:translate-y-0 disabled:pointer-events-none disabled:opacity-50"
          >
            <Shuffle aria-hidden className="h-4 w-4" />
            {t("wardrobe_studio.surprise", "Surprise me")}
          </button>
          <button
            type="button"
            onClick={() => {
              setTrial(null);
              wearOutfit([]);
            }}
            disabled={worn.length === 0}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full border border-card-border bg-raised text-sm font-semibold text-sumi transition hover:-translate-y-0.5 hover:border-acorn/40 active:translate-y-0 disabled:pointer-events-none disabled:opacity-50"
          >
            <RotateCcw aria-hidden className="h-4 w-4" />
            {t("wardrobe_studio.remove_all", "Take it all off")}
          </button>
          <button
            type="button"
            onClick={() => setSharing(true)}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-matcha text-sm font-semibold text-washi transition hover:-translate-y-0.5 hover:bg-matcha-dark active:translate-y-0"
          >
            <Share2 aria-hidden className="h-4 w-4" />
            {t("wardrobe_studio.share", "Share")}
          </button>
        </div>

        <div className="rounded-2xl border border-card-border bg-washi-soft px-4 py-3">
          <div className="flex items-baseline justify-between text-xs text-sumi-soft">
            <span className="font-semibold text-sumi">
              {progress.max === null
                ? t("wardrobe_studio.top_level", "Top level — you've unlocked everything")
                : t("wardrobe_studio.progress", "Progress to Level {{level}}", { level: wardrobe.level + 1 })}
            </span>
            {progress.max !== null && (
              <span>
                {t("wardrobe_studio.xp_to_go", "{{xp}} XP to go", {
                  xp: Math.max(0, Math.ceil(progress.max - progress.xp)),
                })}
              </span>
            )}
          </div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-sumi/10">
            <motion.div
              className="h-full rounded-full bg-matcha"
              initial={{ width: 0 }}
              animate={{ width: `${percent}%` }}
              transition={{ duration: 0.8, ease: "easeOut" }}
            />
          </div>
        </div>
      </div>

      {/* Right: the collection. */}
      <div className="flex min-w-0 flex-col gap-6">
        <div className="flex items-end justify-between gap-3">
          <Text variant="h1" as="h2" className="font-bold">{t("wardrobe_studio.collection", "Your collection")}</Text>
          <Text variant="small">
            {t("wardrobe_studio.collected", "{{owned}} of {{total}} collected", {
              owned: owned.length,
              total: Math.max(totalItems, owned.length),
            })}
          </Text>
        </div>

        <div role="tablist" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          {CATEGORIES.map(({ id, Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={category === id}
              onClick={() => setCategory(id)}
              className={cn(
                "relative inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-semibold transition",
                category === id
                  ? "border-matcha bg-matcha-soft text-matcha-dark"
                  : "border-card-border bg-raised text-sumi hover:border-matcha/40",
              )}
            >
              <Icon aria-hidden className="h-4 w-4" />
              {categoryLabel(id, t)}
              {id !== "all" && hasRewardIn(id) && (
                <span aria-hidden className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-kin ring-2 ring-washi" />
              )}
            </button>
          ))}
        </div>

        {visibleUnpicked.length > 0 && (
          <section
            className={cn(
              "flex flex-col gap-3 rounded-2xl p-4",
              canPick ? "border-2 border-dashed border-kin/50 bg-kin/10" : "border border-card-border bg-washi-soft",
            )}
          >
            <div>
              <Text variant="title" className="flex items-center gap-1.5">
                <Sparkles aria-hidden className={cn("h-4 w-4", canPick ? "text-acorn" : "text-sumi-soft")} />
                {canPick
                  ? t("wardrobe_studio.rewards", "Choose your reward")
                  : t("wardrobe_studio.unpicked", "Still to choose")}
              </Text>
              <Text variant="caption" className="mt-0.5">
                {canPick
                  ? t(
                      "wardrobe_studio.rewards_hint",
                      "{{count}} pick(s) to use, on anything from your levels so far. Try things on, then keep your favourite.",
                      { count: wardrobe.picksLeft },
                    )
                  : wardrobe.upcoming
                    ? t(
                        "wardrobe_studio.unpicked_hint",
                        "From your levels so far, not picked yet. They'll still be here — your next pick comes at Level {{level}}.",
                        { level: wardrobe.upcoming.level },
                      )
                    : t("wardrobe_studio.unpicked_hint_top", "From your levels so far, not picked yet. Tap to try them on.")}
              </Text>
            </div>
            <ItemGrid>
              {visibleUnpicked.map((item) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  state={trial?.item.id === item.id ? "trying" : canPick ? "reward" : "spare"}
                  onClick={() => setTrial(trial?.item.id === item.id ? null : { item, kind: "reward" })}
                />
              ))}
            </ItemGrid>
          </section>
        )}

        <section className="flex flex-col gap-3">
          <Text variant="caption">{t("wardrobe_studio.owned_hint", "Try something on!")}</Text>
          {visibleOwned.length > 0 ? (
            <ItemGrid>
              {visibleOwned.map((item) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  state={item.worn ? "worn" : "owned"}
                  onClick={() => {
                    setTrial(null);
                    setWorn(item.id, !item.worn);
                  }}
                />
              ))}
            </ItemGrid>
          ) : (
            <Text variant="small" className="rounded-2xl border border-dashed border-card-border px-4 py-6 text-center">
              {owned.length === 0
                ? rewards.length > 0
                  ? t("wardrobe_studio.empty_choose", "Nothing here yet — choose your first item above.")
                  : wardrobe.upcoming
                    ? t("wardrobe_studio.empty_level", "Nothing here yet. Reach Level {{level}} to choose your first item.", {
                        level: wardrobe.upcoming.level,
                      })
                    : t("wardrobe.empty", "No clothing yet — check back soon.")
                : t("wardrobe_studio.empty_category", "Nothing of this kind yet.")}
            </Text>
          )}
        </section>

        {wardrobe.upcoming && visibleUpcoming.length > 0 && (
          <section className="flex flex-col gap-3 border-t border-card-border pt-5">
            <div>
              <Text variant="title" className="flex items-center gap-1.5">
                <Lock aria-hidden className="h-4 w-4 text-sumi-soft" />
                {t("wardrobe_studio.next_rewards", "Your next rewards")}
              </Text>
              <Text variant="caption" className="mt-0.5">
                {t("wardrobe_studio.next_rewards_hint", "Reach Level {{level}} to choose one. Tap to try it on now.", {
                  level: wardrobe.upcoming.level,
                })}
              </Text>
            </div>
            <ItemGrid>
              {visibleUpcoming.map((item) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  state={trial?.item.id === item.id ? "trying" : "locked"}
                  lockedLevel={item.level}
                  onClick={() => setTrial(trial?.item.id === item.id ? null : { item, kind: "locked" })}
                />
              ))}
            </ItemGrid>
          </section>
        )}

        {error && (
          <Text variant="small" role="alert" className="text-center text-shu-dark">
            {error}
          </Text>
        )}

        {isAdmin && (
          <details className="self-end text-xs text-sumi-soft">
            <summary className="flex cursor-pointer list-none items-center gap-1 rounded-full px-2 py-1 hover:bg-sumi/5">
              <Wrench aria-hidden className="h-3 w-3" />
              {t("wardrobe_studio.developer", "Developer")}
            </summary>
            <div className="mt-2 flex max-w-xs flex-col gap-2 rounded-xl border border-dashed border-shu/30 p-3">
              <Text variant="body" tone="inherit">
                {t(
                  "wardrobe.reset_description",
                  "For testing: removes everything you own, gives back your picks and shows the level-up message again. Only affects your account.",
                )}
              </Text>
              <button
                type="button"
                onClick={reset}
                disabled={resetting}
                className="inline-flex items-center gap-1.5 self-start rounded-full border border-shu/30 px-3 py-1.5 font-semibold text-shu transition hover:bg-shu/10 disabled:opacity-60"
              >
                <RotateCcw aria-hidden className="h-3.5 w-3.5" />
                {t("wardrobe.reset_title", "Reset wardrobe (admin)")}
              </button>
            </div>
          </details>
        )}
      </div>

      <ShareDialog
        open={sharing}
        version={worn.map((layer) => layer.id).join("|") || "bare"}
        onClose={() => setSharing(false)}
      />
    </div>
  );
}
