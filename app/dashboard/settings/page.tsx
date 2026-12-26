import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  Eye,
  IdCard,
  KeyRound,
  Lock,
  Mail,
  Sprout,
  UserRound,
} from "lucide-react";
import { requireRegisteredProfile } from "@/lib/dal";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import {
  PageTitle,
  PageSubtitle,
  SectionHeading,
} from "@/components/ui/page-heading";
import { NameForm } from "@/components/settings/name-form";
import { SoundSetting } from "@/components/settings/sound-setting";
import { VisibilityToggle } from "@/components/ui/visibility-toggle";
import {
  setFollowedEmails,
  setOvertakenEmails,
  setProfileVisible,
} from "@/lib/actions/profile";
import {
  NativeLanguageAnswer,
  SpellingAnswer,
} from "@/components/profile/profile-answers";
import { StickerCard, STICKER_PILL } from "@/components/ui/sticker-card";
import { TextLink } from "@/components/ui/text-link";
import { HUES } from "@/components/ui/hue";
import { getTranslator } from "@/lib/i18n/server";
import { Text } from "@/components/ui/text";

export const metadata: Metadata = {
  title: "Account settings — Donguri",
};

// Private cache scope, like loadCourseHome on the course page: the session
// read checks token expiry against `Date.now()`, which Cache Components only
// allows inside a cache scope during a (runtime) prerender.
async function loadProfile() {
  "use cache: private";
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });

  return requireRegisteredProfile();
}

export default async function SettingsPage() {
  const profile = await loadProfile();
  const { t } = await getTranslator();
  const onOff = {
    on: t("settings_page.on", "On"),
    off: t("settings_page.off", "Off"),
  };

  return (
    <div className="flex flex-col gap-8">
      <div>
        <Breadcrumbs
          items={[
            {
              href: "/dashboard",
              label: t("breadcrumbs.dashboard", "Dashboard"),
            },
            { label: t("settings_page.title", "Account settings") },
          ]}
        />
        <PageTitle>{t("settings_page.heading", "Account settings")}</PageTitle>
        <PageSubtitle>
          {t(
            "settings_page.subtitle",
            "Manage the details tied to your account.",
          )}
        </PageSubtitle>
      </div>

      <div className="flex flex-col gap-4">
        <SectionHeading icon={UserRound} hue={HUES.goldenOchre}>
          {t("settings_page.account_section", "Your account")}
        </SectionHeading>
        <div className="grid gap-5 md:grid-cols-2">
          <StickerCard
            hue={HUES.goldenOchre}
            icon={KeyRound}
            title={t("settings_page.account_title", "Account")}
          >
            <dl className="flex flex-col">
              {[
                {
                  label: t("settings_page.username_label", "Username"),
                  value: `@${profile.username}`,
                },
                {
                  label: t("settings_page.email_label", "Email"),
                  value: profile.email,
                },
              ].map((row) => (
                <div
                  key={row.label}
                  className="flex items-center justify-between gap-4 border-b-2 border-dashed border-(--sticker-line) py-2.5 first:pt-0"
                >
                  <dt className="text-sm font-semibold text-sumi-soft">
                    {row.label}
                  </dt>
                  <dd className="min-w-0 truncate text-sm font-bold text-sumi">
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
            <Text variant="small">
              {t(
                "settings_page.security_description",
                "Send yourself a password reset link by email.",
              )}
            </Text>
            <Link href="/forgot-password" className={STICKER_PILL}>
              <Lock aria-hidden className="h-4 w-4" strokeWidth={2.5} />
              {t("settings_page.change_password", "Change password")}
            </Link>
          </StickerCard>

          <StickerCard
            hue={HUES.tangerine}
            icon={IdCard}
            title={t("settings_page.name_title", "Your name")}
            description={t(
              "settings_page.name_description",
              "Only used to greet you — the leaderboards show your username.",
            )}
          >
            <NameForm
              firstName={profile.first_name ?? ""}
              lastName={profile.last_name ?? ""}
            />
          </StickerCard>
        </div>
      </div>

      <div className="flex flex-col gap-4">
        <SectionHeading icon={Bell} hue={HUES.raspberry}>
          {t("settings_page.privacy_section", "Privacy and emails")}
        </SectionHeading>
        <div className="grid gap-5 md:grid-cols-2">
          <StickerCard
            hue={HUES.jadeGreen}
            icon={Eye}
            title={t(
              "settings_page.profile_visibility_title",
              "Public profile",
            )}
            description={t(
              "settings_page.profile_visibility_description",
              "Other learners can see your username, XP, when you were last active and your badges. Hide it to keep it to yourself.",
            )}
            aside={
              <VisibilityToggle
                active={!profile.profile_hidden}
                toggleAction={setProfileVisible}
                label={t(
                  "settings_page.profile_visibility_label",
                  "your profile",
                )}
              />
            }
          >
            <Link href={`/user/${profile.username}`} className={STICKER_PILL}>
              {t("settings_page.view_profile", "View your profile")}
              <ArrowRight aria-hidden className="h-4 w-4" strokeWidth={2.5} />
            </Link>
          </StickerCard>

          {/* The "Manage notifications" link in every email lands here. */}
          <StickerCard
            id="notifications"
            className="scroll-mt-24"
            hue={HUES.raspberry}
            icon={Mail}
            title={t(
              "settings_page.notifications_title",
              "Email notifications",
            )}
          >
            <div className="flex flex-col">
              {[
                {
                  title: t(
                    "settings_page.overtaken_title",
                    "Leaderboard crown",
                  ),
                  description: t(
                    "settings_page.overtaken_description",
                    "Email me when someone takes my #1 spot on the weekly leaderboard. At most once a day.",
                  ),
                  active: profile.email_overtaken,
                  action: setOvertakenEmails,
                  label: t(
                    "settings_page.overtaken_label",
                    "leaderboard crown emails",
                  ),
                },
                {
                  title: t("settings_page.followed_title", "New followers"),
                  description: t(
                    "settings_page.followed_description",
                    "Email me when someone starts following me.",
                  ),
                  active: profile.email_followed,
                  action: setFollowedEmails,
                  label: t(
                    "settings_page.followed_label",
                    "new follower emails",
                  ),
                },
              ].map((row) => (
                <div
                  key={row.label}
                  className="flex items-start justify-between gap-4 border-t-2 border-dashed border-(--sticker-line) py-3 first:border-t-0 first:pt-0 last:pb-0"
                >
                  <div>
                    <p className="font-nunito text-sm font-extrabold text-sumi">
                      {row.title}
                    </p>
                    <Text variant="small" className="mt-0.5">
                      {row.description}
                    </Text>
                  </div>
                  <VisibilityToggle
                    active={row.active}
                    toggleAction={row.action}
                    label={row.label}
                    statusLabels={onOff}
                  />
                </div>
              ))}
            </div>
          </StickerCard>
        </div>
      </div>

      <div className="flex flex-col gap-4">
        <SectionHeading
          icon={Sprout}
          hue={HUES.jadeGreen}
          action={
            <Text variant="small">
              <TextLink href="/dashboard/profile">
                {t(
                  "settings_page.more_on_profile",
                  "More about you on your profile",
                )}
              </TextLink>
            </Text>
          }
        >
          {t("settings_page.learning_section", "Learning")}
        </SectionHeading>
        <div className="grid gap-5 md:grid-cols-2">
          <NativeLanguageAnswer initial={profile.native_language} />
          <SpellingAnswer initial={profile.spelling_preference} />
          <SoundSetting />
        </div>
      </div>
    </div>
  );
}
