import { BadgeTile } from "@/components/badges/badge-tile";
import type { EarnedBadge, LockedBadge } from "@/lib/badges";
import type { TFunction } from "@/lib/i18n/translate";
import type { Locale } from "@/lib/i18n/config";
import { Text } from "@/components/ui/text";
import { SectionHeading } from "@/components/ui/page-heading";
import { HUES } from "@/components/ui/hue";
import { Award } from "lucide-react";

type BadgeShelfProps = {
  earned: EarnedBadge[];
  locked: LockedBadge[];
  t: TFunction;
  locale: Locale;
};

// The dashboard's badges, across every course: earned ones in full colour,
// newest first, then the ones still to earn, greyed out with how close the
// learner is. Nothing at all until an admin has made a badge.
export function BadgeShelf({ earned, locked, t, locale }: BadgeShelfProps) {
  if (earned.length === 0 && locked.length === 0) return null;

  return (
    <section className="flex flex-col gap-4">
      <SectionHeading
        icon={Award}
        hue={HUES.goldenOchre}
        action={
        <Text variant="small">
          {t("badges.earned_of", "{{earned}} of {{total}} earned", {
            earned: earned.length,
            total: earned.length + locked.length,
          })}
        </Text>
        }
      >
        {t("badges.your_badges", "Your badges")}
      </SectionHeading>

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {earned.map((badge) => (
          <li key={badge.id}>
            <BadgeTile badge={badge} awardedAt={badge.awardedAt} t={t} locale={locale} />
          </li>
        ))}
        {locked.map((badge) => (
          <li key={badge.id}>
            <BadgeTile badge={badge} progress={badge.progress} t={t} locale={locale} />
          </li>
        ))}
      </ul>
    </section>
  );
}
