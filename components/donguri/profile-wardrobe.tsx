"use client";

import Link from "next/link";
import { ArrowRight, AtSign, Mail, Shirt, Sparkles } from "lucide-react";
import { DonguriAvatar } from "@/components/icons/DonguriAvatar";
import { wornOutfit } from "@/components/donguri/wardrobe";
import { levelRingClass } from "@/components/donguri/level-ring";
import { useTranslations } from "@/components/i18n/locale-provider";
import type { Wardrobe as WardrobeData } from "@/lib/avatar";
import { HUES, hueVars } from "@/components/ui/hue";
import { Text } from "@/components/ui/text";
import { TextLink } from "@/components/ui/text-link";

// The level pill's colour: Donguri's acorn brown, as on the dashboard's
// profile card.
const ACORN = "#7d5733";

// The top of the profile page, as a golden sticker card: their Donguri as
// it's dressed now, in its level ring, with who they are — the name,
// username and email from sign-up — and the way into the wardrobe
// (/dashboard/wardrobe), flagged when there are picks to use.
export function ProfileWardrobe({
  wardrobe,
  name,
  username,
  email,
}: {
  wardrobe: WardrobeData;
  name: string | null;
  username: string | null;
  email: string;
}) {
  const t = useTranslations();
  const picks = wardrobe.available.length > 0 ? wardrobe.picksLeft : 0;

  return (
    <section
      style={hueVars(HUES.goldenOchre)}
      className="flex h-full flex-col gap-5 rounded-4xl border-2 border-(--sticker-line) bg-raised p-5 shadow-[3px_4px_0_0_var(--sticker-line)] sm:flex-row sm:items-center sm:p-6"
    >
      <Link
        href="/dashboard/wardrobe"
        aria-label={t("wardrobe_page.heading", "Donguri's wardrobe")}
        className="group relative mx-auto shrink-0 rounded-full sm:mx-0"
      >
        <div
          className={`flex h-28 w-28 items-center justify-center rounded-full bg-(--sticker-wash) transition group-hover:scale-105 ${levelRingClass(wardrobe.level)}`}
        >
          <div className="profile-bob">
            <DonguriAvatar
              outfit={wornOutfit(wardrobe)}
              className="h-22 w-22"
            />
          </div>
        </div>
        <span
          className="sticker absolute -bottom-2 left-1/2 -translate-x-1/2 -rotate-3 rounded-full px-2.5 py-0.5 font-nunito text-xs font-black whitespace-nowrap"
          style={hueVars(ACORN)}
        >
          {t("xp_counter.level", "Lv {{level}}", { level: wardrobe.level })}
        </span>
      </Link>

      <div className="flex min-w-0 flex-1 flex-col gap-3 max-sm:items-center max-sm:text-center">
        <div className="min-w-0">
          <h2 className="truncate font-nunito text-2xl leading-tight font-black text-sumi">
            {name || username}
          </h2>
          <ul className="mt-1.5 flex flex-col gap-1 text-sm font-semibold text-sumi-soft max-sm:items-center">
            {username && (
              <li className="flex min-w-0 items-center gap-1.5">
                <AtSign
                  aria-hidden
                  className="h-3.5 w-3.5 shrink-0 text-(--sticker-ink) dark:text-(--sticker)"
                />
                <span className="truncate">{username}</span>
              </li>
            )}
            <li className="flex min-w-0 items-center gap-1.5">
              <Mail
                aria-hidden
                className="h-3.5 w-3.5 shrink-0 text-(--sticker-ink) dark:text-(--sticker)"
              />
              <span className="truncate">{email}</span>
            </li>
          </ul>
          <Text variant="caption" className="mt-1.5">
            <TextLink href="/dashboard/settings" hue={HUES.goldenOchre}>
              {t("profile_page.edit_account", "Edit in Account settings")}
            </TextLink>
          </Text>
        </div>

        <div className="flex flex-wrap items-center gap-2 max-sm:justify-center">
          <Link
            href="/dashboard/wardrobe"
            className="sticker group inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-nunito text-sm font-extrabold transition hover:-translate-y-0.5"
          >
            <Shirt aria-hidden className="h-4 w-4" strokeWidth={2.5} />
            {t("wardrobe_page.heading", "Donguri's wardrobe")}
            <ArrowRight
              aria-hidden
              className="h-4 w-4 transition group-hover:translate-x-0.5"
              strokeWidth={2.5}
            />
          </Link>
          <span className="text-xs font-semibold text-sumi-soft">
            {t("profile_wardrobe.items", "{{count}} item(s) collected", {
              count: wardrobe.owned.length,
            })}
          </span>
          {picks > 0 && (
            <span
              style={hueVars(HUES.raspberry)}
              className="sticker inline-flex rotate-2 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold"
            >
              <Sparkles aria-hidden className="h-3 w-3" strokeWidth={2.5} />
              {t("profile_wardrobe.picks", "{{count}} new item(s) to choose", {
                count: picks,
              })}
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
