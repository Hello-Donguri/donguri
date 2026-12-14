import type { Metadata } from "next";
import { getAvatarItems, getAvatarLevels, type AvatarItemView } from "@/lib/avatar";
import { imageUrl } from "@/lib/bunny";
import { requireAdminProfile } from "@/lib/dal";
import { AvatarAdmin } from "@/components/admin/avatar-admin";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { PageTitle, PageSubtitle } from "@/components/ui/page-heading";
import { getTranslator } from "@/lib/i18n/server";

export const metadata: Metadata = {
  title: "Avatar — Donguri",
};

// Levels and Donguri's clothing (see components/admin/avatar-admin.tsx).
export default async function AdminAvatarPage() {
  await requireAdminProfile();
  const [levels, items, { t }] = await Promise.all([getAvatarLevels(), getAvatarItems(), getTranslator()]);
  const views: AvatarItemView[] = items.map(({ imageKey, ...item }) => ({ ...item, image: imageUrl(imageKey) }));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Breadcrumbs
          items={[
            { href: "/dashboard", label: t("breadcrumbs.dashboard", "Dashboard") },
            { href: "/dashboard/admin", label: t("admin_hub.title", "Admin") },
            { label: t("admin_avatar.title", "Avatar") },
          ]}
        />
        <PageTitle>{t("admin_avatar.title", "Avatar")}</PageTitle>
        <PageSubtitle>
          {t(
            "admin_avatar.subtitle",
            "Set the XP for each level, and add the clothing learners choose for their Donguri as they level up.",
          )}
        </PageSubtitle>
      </div>
      <AvatarAdmin levels={levels} items={views} />
    </div>
  );
}
