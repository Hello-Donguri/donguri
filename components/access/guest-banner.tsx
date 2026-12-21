"use client";

import Image from "next/image";
import { Button } from "@/components/ui/button";
import { useTranslations } from "@/components/i18n/locale-provider";
import { FREE_GRAMMAR_LIMIT, FREE_VOCAB_LIMIT, GUEST_ITEM_LIMIT } from "@/lib/access";
import { HUES, hueVars } from "@/components/ui/hue";
import { Text } from "@/components/ui/text";

// The card under the dashboard header while someone's learning as a guest
// (see lib/access.ts): a gentle reminder to sign up and keep their
// progress — which turns into a clear "sign up for more words" once
// they've used their free words. A comic-style sticker card like the
// dashboard's (a warm gold wash, turning tangerine when they're nearly
// out), with Charles Duck at the bookshelf in a tinted tile.
export function GuestBanner({ itemsUsed }: { itemsUsed: number }) {
  const t = useTranslations();
  const nearlyOut = itemsUsed >= GUEST_ITEM_LIMIT;

  const title = nearlyOut
    ? t("guest_banner.nearly_out_title", "Sign up to get more words")
    : t("guest_banner.title", "You're learning as a guest");
  const body = nearlyOut
    ? t(
        "guest_banner.nearly_out_body",
        "Create a free account to keep what you've learnt and unlock {{vocab}} words and {{grammar}} grammar points.",
        { vocab: FREE_VOCAB_LIMIT, grammar: FREE_GRAMMAR_LIMIT },
      )
    : t("guest_banner.body", "Sign up free to save your progress.");

  return (
    <div className="mx-auto max-w-360 px-4 pt-4 sm:px-6 sm:pt-6">
      <div
        style={hueVars(nearlyOut ? HUES.tangerine : HUES.goldenOchre)}
        className="relative flex flex-col gap-4 overflow-hidden rounded-3xl border-2 border-(--sticker-line) bg-(--sticker-wash) p-4 shadow-[3px_4px_0_0_var(--sticker-line)] sm:flex-row sm:items-center sm:justify-between sm:py-3 sm:pr-5 sm:pl-3"
      >
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          {/* The picture in a tinted tile, tilted like a sticker. */}
          <span className="flex h-16 w-16 shrink-0 -rotate-3 items-center justify-center rounded-2xl bg-(--sticker-band) sm:h-20 sm:w-20">
            <Image
              src="/images/guest-bookshelf.svg"
              alt=""
              width={1024}
              height={1024}
              unoptimized
              className="h-full w-full object-contain"
            />
          </span>
          <div className="min-w-0">
            <Text
              variant="h3"
              as="p"
              className="leading-tight font-black text-(--sticker-ink) dark:text-(--sticker)"
            >
              {title}
            </Text>
            <Text variant="small" className="mt-0.5 font-medium">
              {body}
            </Text>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button href="/login" variant="outline" size="sm">
            {t("nav.log_in", "Log in")}
          </Button>
          <Button href="/signup" size="sm" className="max-sm:flex-1">
            {nearlyOut ? t("guest_banner.cta_more", "Sign up free") : t("guest_banner.cta", "Save my progress")}
          </Button>
        </div>
      </div>
    </div>
  );
}
