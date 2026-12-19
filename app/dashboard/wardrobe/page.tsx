import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { requireRegisteredProfile } from "@/lib/dal";
import { WardrobeStudio } from "@/components/donguri/wardrobe-studio";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { PageTitle } from "@/components/ui/page-heading";
import { getAvatarItems, getLevelThresholds, getWardrobe } from "@/lib/avatar";
import { xpRangeForLevel } from "@/lib/levels";
import { getTranslator } from "@/lib/i18n/server";
import { Text } from "@/components/ui/text";

export const metadata: Metadata = {
  title: "Wardrobe — Donguri",
};

// Private cache scope, like the profile page's loadProfile. Wardrobe changes
// revalidate this path (see lib/actions/donguri.ts).
async function loadWardrobePage() {
  "use cache: private";
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });

  const profile = await requireRegisteredProfile();
  const [wardrobe, thresholds, items] = await Promise.all([
    getWardrobe(profile.id),
    getLevelThresholds(),
    getAvatarItems(),
  ]);
  const range = xpRangeForLevel(wardrobe.level, thresholds);
  return {
    isAdmin: profile.role === "admin",
    wardrobe,
    totalItems: items.filter((item) => item.active).length,
    progress: { xp: profile.xp, min: range.min, max: range.max },
  };
}

export default async function Page() {
  const { isAdmin, wardrobe, totalItems, progress } = await loadWardrobePage();
  const { t } = await getTranslator();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Breadcrumbs
          items={[
            { href: "/dashboard", label: t("breadcrumbs.dashboard", "Dashboard") },
            { label: t("wardrobe_page.title", "Wardrobe") },
          ]}
        />
        <PageTitle>{t("wardrobe_page.heading", "Donguri's wardrobe")}</PageTitle>
        <Text variant="body" tone="muted" className="mt-1">{t("wardrobe_page.tagline", "Little acorn. Big personality.")}</Text>
      </div>

      <WardrobeStudio wardrobe={wardrobe} totalItems={totalItems} progress={progress} isAdmin={isAdmin} />
    </div>
  );
}
