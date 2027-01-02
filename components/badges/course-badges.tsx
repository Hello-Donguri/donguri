"use client";

import { useRef } from "react";
import { Award, ChevronRight, X } from "lucide-react";
import { BadgeTile } from "@/components/badges/badge-tile";
import { BadgeTooltip } from "@/components/badges/badge-tooltip";
import { useLocale, useTranslations } from "@/components/i18n/locale-provider";
import type { EarnedBadge, LockedBadge } from "@/lib/badges";
import { HUES, hueVars } from "@/components/ui/hue";
import { cn } from "@/lib/utils";
import { Text } from "@/components/ui/text";

// How many earned badges fit in the row before "See all", by default.
const MAX_IN_ROW = 5;

// The course page's badges, in the profile card beside the greeting: the learner's latest
// badges for this course (and every-course ones) as a row of medals, with a
// button that opens them all — earned, then still to earn with progress —
// in a modal. Nothing at all until an admin has made a badge.
export function CourseBadges({
  earned,
  locked,
  maxInRow = MAX_IN_ROW,
  className = "mt-3",
}: {
  earned: EarnedBadge[];
  locked: LockedBadge[];
  maxInRow?: number;
  className?: string;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const dialogRef = useRef<HTMLDialogElement>(null);

  if (earned.length === 0 && locked.length === 0) return null;

  const shown = earned.slice(0, maxInRow);
  const hidden = earned.length - shown.length;
  const open = () => dialogRef.current?.showModal();

  return (
    <>
      {/* Gold, like the badge strip under the week's stats. */}
      <div
        style={hueVars(HUES.goldenOchre)}
        className={cn("flex flex-wrap items-center gap-x-4 gap-y-2", className)}
      >
        {shown.length > 0 ? (
          <ul className="flex items-center gap-2" aria-label={t("badges.your_badges", "Your badges")}>
            {shown.map((badge) => (
              <li key={badge.id} className="relative hover:z-10 focus-within:z-10">
                <BadgeTooltip name={badge.name}>
                  <span className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-(--sticker-line) bg-(--sticker-wash) shadow-[2px_3px_0_0_var(--sticker-line)] transition group-hover/badge:-translate-y-1 group-hover/badge:border-(--sticker-line-strong)">
                    {/* eslint-disable-next-line @next/next/no-img-element -- an admin-uploaded bunny.net image. */}
                    <img src={badge.imageUrl} alt="" className="h-10 w-10 object-contain" />
                  </span>
                </BadgeTooltip>
              </li>
            ))}
          </ul>
        ) : (
          <span className="flex items-center gap-2 text-sm text-sumi-soft">
            <span className="sticker flex h-7 w-7 -rotate-6 items-center justify-center rounded-lg">
              <Award aria-hidden className="h-4 w-4" strokeWidth={2.5} />
            </span>
            {t("badges.none_yet", "No badges yet")}
          </span>
        )}

        <button
          type="button"
          onClick={open}
          className="group inline-flex cursor-pointer items-center gap-0.5 font-nunito text-sm font-black text-(--sticker-ink) transition hover:opacity-80 dark:text-(--sticker)"
        >
          {hidden > 0
            ? t("badges.see_all_more", "+{{count}} · See all", { count: hidden })
            : shown.length > 0
              ? t("badges.see_all", "See all badges")
              : t("badges.see_what_to_earn", "See what you can earn")}
          <ChevronRight aria-hidden strokeWidth={2.75} className="h-4 w-4 transition group-hover:translate-x-0.5" />
        </button>
      </div>

      <dialog
        ref={dialogRef}
        aria-label={t("badges.your_badges", "Your badges")}
        onClick={(event) => {
          // A click on the backdrop lands on the <dialog> itself.
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        className="m-auto max-h-[85vh] w-[calc(100%-2rem)] max-w-3xl overflow-y-auto rounded-3xl border border-card-border bg-washi p-0 shadow-2xl backdrop:bg-sumi/40 backdrop:backdrop-blur-[2px]"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-card-border bg-washi/95 px-6 py-4 backdrop-blur">
          <div>
            <Text variant="h2" className="font-extrabold">
              {t("badges.your_badges", "Your badges")}
            </Text>
            <Text variant="small">
              {t("badges.earned_of", "{{earned}} of {{total}} earned", {
                earned: earned.length,
                total: earned.length + locked.length,
              })}
            </Text>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label={t("common.close", "Close")}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-sumi/5 text-sumi-soft transition hover:bg-sumi/10 hover:text-sumi"
          >
            <X aria-hidden className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col gap-6 p-6">
          {earned.length > 0 && (
            <section>
              <Text variant="eyebrow" as="h3" className="mb-3">
                {t("badges.earned", "Earned")}
              </Text>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {earned.map((badge) => (
                  <li key={badge.id}>
                    <BadgeTile badge={badge} awardedAt={badge.awardedAt} t={t} locale={locale} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          {locked.length > 0 && (
            <section>
              <Text variant="eyebrow" as="h3" className="mb-3">
                {t("badges.still_to_earn", "Still to earn")}
              </Text>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {locked.map((badge) => (
                  <li key={badge.id}>
                    <BadgeTile badge={badge} progress={badge.progress} t={t} locale={locale} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </dialog>
    </>
  );
}
