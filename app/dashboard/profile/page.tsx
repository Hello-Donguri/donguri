import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { requireRegisteredProfile } from "@/lib/dal";
import { ProfileForm } from "@/components/profile/profile-form";
import { ProfileWardrobe } from "@/components/donguri/profile-wardrobe";
import { XpCounter } from "@/components/xp/xp-counter";
import { ProfileAnswers } from "@/components/profile/profile-answers";
import { DevModeOnly } from "@/components/dashboard/dev-mode-only";
import { HUES } from "@/components/ui/hue";
import { StickerCard } from "@/components/ui/sticker-card";
import { Sparkles, Sprout } from "lucide-react";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import {
  PageSubtitle,
  PageTitle,
  SectionHeading,
} from "@/components/ui/page-heading";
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

  const donguriConfigText = profile.donguriConfig
    ? JSON.stringify(profile.donguriConfig, null, 2)
    : "";
  return (
    <div className="flex flex-col gap-8">
      <div>
        <Breadcrumbs
          items={[
            {
              href: "/dashboard",
              label: t("breadcrumbs.dashboard", "Dashboard"),
            },
            { label: t("profile_page.title", "Profile") },
          ]}
        />
        <PageTitle>{t("profile_page.heading", "Your profile")}</PageTitle>
        <PageSubtitle>
          {t(
            "profile_page.subtitle",
            "Everything you told us when you joined. Tap to change any of it.",
          )}
        </PageSubtitle>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <ProfileWardrobe
          wardrobe={wardrobe}
          name={profile.full_name}
          username={profile.username}
          email={profile.email}
        />

        {/* XP, as a lavender sticker card like the dashboard's XP stat. */}
        <StickerCard
          wash
          hue={HUES.lavender}
          icon={Sparkles}
          title={t("profile_page.xp_title", "Experience points")}
        >
          <XpCounter value={profile.xp} className="self-start" />
          <Text variant="small">
            {t(
              "profile_page.xp_description",
              "+1 XP per correct quiz answer, +5 for a perfect quiz, and a growing bonus for every consecutive day you keep your streak going (+0.5 more each day you do a quiz — day 2 is +0.5, day 3 is +1, and so on). Level up to upgrade your Donguri character — unlocking new outfits, and more content to come.",
            )}
          </Text>
        </StickerCard>
      </div>

      <div className="flex flex-col gap-4">
        <SectionHeading icon={Sprout} hue={HUES.jadeGreen}>
          {t("profile_page.answers_heading", "About you")}
        </SectionHeading>
        <ProfileAnswers
          reasons={profile.learning_reasons}
          level={profile.toeic_level}
          times={profile.study_times}
          language={profile.native_language}
          spelling={profile.spelling_preference}
          prefecture={profile.prefecture}
        />
      </div>

      {/* The raw avatar config — a developer tool, so admins in dev mode
          only. */}
      {profile.role === "admin" && (
        <DevModeOnly>
          <div className="max-w-lg rounded-4xl border-2 border-dashed border-card-border bg-washi-soft p-6">
            <ProfileForm donguriConfigText={donguriConfigText} />
          </div>
        </DevModeOnly>
      )}
    </div>
  );
}
