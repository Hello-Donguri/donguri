import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { requireRegisteredProfile } from "@/lib/dal";
import { ProfileForm } from "@/components/profile/profile-form";
import { ProfileWardrobe } from "@/components/donguri/profile-wardrobe";
import { XpCounter } from "@/components/xp/xp-counter";
import { LearningReasonSetting } from "@/components/settings/learning-reason-field";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { PageTitle } from "@/components/ui/page-heading";
import { getWardrobe } from "@/lib/avatar";
import { getTranslator } from "@/lib/i18n/server";
import { Text } from "@/components/ui/text";

export const metadata: Metadata = {
  title: "Profile — Donguri",
};

// Private cache scope, like loadCourseHome on the course page: the session
// read checks token expiry against `Date.now()`, which Cache Components only
// allows inside a cache scope during a (runtime) prerender. Profile edits
// revalidate this path (see lib/actions/profile.ts), which clears it.
async function loadProfile() {
  "use cache: private";
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });

  const profile = await requireRegisteredProfile();
  return { profile, wardrobe: await getWardrobe(profile.id) };
}

export default async function ProfilePage() {
  const { profile, wardrobe } = await loadProfile();
  const { t } = await getTranslator();

  const donguriConfigText = profile.donguriConfig ? JSON.stringify(profile.donguriConfig, null, 2) : "";
  return (
    <div className="flex flex-col gap-8">
      <div>
        <Breadcrumbs
          items={[
            { href: "/dashboard", label: t("breadcrumbs.dashboard", "Dashboard") },
            { label: t("profile_page.title", "Profile") },
          ]}
        />
        <PageTitle>{t("profile_page.heading", "Your profile")}</PageTitle>
      </div>

      <ProfileWardrobe wardrobe={wardrobe} />

      <div className="flex items-center justify-between gap-4 rounded-2xl border border-card-border bg-washi-soft p-6">
        <div>
          <Text variant="title" as="h2">{t("profile_page.xp_title", "Experience points")}</Text>
          <Text variant="small" className="mt-1">
            {t(
              "profile_page.xp_description",
              "+1 XP per correct quiz answer, +5 for a perfect quiz, and a growing bonus for every consecutive day you keep your streak going (+0.5 more each day you do a quiz — day 2 is +0.5, day 3 is +1, and so on). Level up to upgrade your Donguri character — unlocking new outfits, and more content to come.",
            )}
          </Text>
        </div>
        <XpCounter value={profile.xp} />
      </div>

      <div className="flex flex-col gap-4 rounded-2xl border border-card-border bg-washi-soft p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Text variant="title" as="h2">{t("profile_page.reason_title", "Why you're learning")}</Text>
          <Text variant="small" className="mt-1">
            {t("profile_page.reason_description", "Your main reason for learning. Change it whenever it changes.")}
          </Text>
        </div>
        <div className="sm:w-64 sm:shrink-0">
          <LearningReasonSetting initial={profile.learning_reasons} />
        </div>
      </div>

      <div className="max-w-lg rounded-2xl border border-card-border bg-washi-soft p-8">
        <ProfileForm donguriConfigText={donguriConfigText} />
      </div>
    </div>
  );
}
