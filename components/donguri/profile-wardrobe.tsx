"use client";

import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import { DonguriAvatar } from "@/components/icons/DonguriAvatar";
import { wornOutfit } from "@/components/donguri/wardrobe";
import { useTranslations } from "@/components/i18n/locale-provider";
import type { Wardrobe as WardrobeData } from "@/lib/avatar";

// The profile page's Donguri: as it's dressed now, with the way into the
// wardrobe page (/dashboard/wardrobe) — flagged when there are picks to use.
export function ProfileWardrobe({ wardrobe }: { wardrobe: WardrobeData }) {
  const t = useTranslations();
  const picks = wardrobe.available.length > 0 ? wardrobe.picksLeft : 0;

  return (
    <Link
      href="/dashboard/wardrobe"
      className="group flex items-center gap-5 rounded-2xl border border-card-border bg-washi-soft p-5 transition hover:border-matcha/40"
    >
      <div className="flex h-24 w-24 shrink-0 items-end justify-center rounded-2xl bg-acorn-soft p-2">
        <DonguriAvatar outfit={wornOutfit(wardrobe)} className="h-full w-full" />
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="font-semibold text-sumi">{t("wardrobe_page.heading", "Donguri's wardrobe")}</h2>
        <p className="mt-1 text-sm text-sumi-soft">
          {t("profile_wardrobe.summary", "Level {{level}} · {{count}} item(s) collected", {
            level: wardrobe.level,
            count: wardrobe.owned.length,
          })}
        </p>
        {picks > 0 && (
          <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-kin/20 px-2.5 py-0.5 text-xs font-semibold text-sumi">
            <Sparkles aria-hidden className="h-3 w-3 text-acorn" />
            {t("profile_wardrobe.picks", "{{count}} new item(s) to choose", { count: picks })}
          </p>
        )}
      </div>
      <ArrowRight aria-hidden className="h-5 w-5 shrink-0 text-sumi-soft transition group-hover:translate-x-1" />
    </Link>
  );
}
