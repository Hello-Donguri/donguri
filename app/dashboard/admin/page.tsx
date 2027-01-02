import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminProfile } from "@/lib/dal";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { PageTitle, PageSubtitle } from "@/components/ui/page-heading";
import { getTranslator } from "@/lib/i18n/server";
import { Text } from "@/components/ui/text";

export const metadata: Metadata = {
  title: "Admin — Donguri",
};

export default async function AdminHubPage() {
  await requireAdminProfile();
  const { t } = await getTranslator();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Breadcrumbs
          items={[
            { href: "/dashboard", label: t("breadcrumbs.dashboard", "Dashboard") },
            { label: t("admin_hub.title", "Admin") },
          ]}
        />
        <PageTitle>{t("admin_hub.title", "Admin")}</PageTitle>
        <PageSubtitle>{t("admin_hub.subtitle", "Manage users and course content.")}</PageSubtitle>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Link
          href="/dashboard/admin/analytics"
          className="rounded-2xl border border-card-border bg-washi-soft p-6 transition hover:border-ai/40"
        >
          <Text variant="title" as="h2">{t("admin_analytics.title", "Analytics")}</Text>
          <Text variant="small" className="mt-1">
            {t(
              "admin_hub.analytics_subtitle",
              "Who's active, time studied, sign-ups, live decks and the hardest words.",
            )}
          </Text>
        </Link>
        <Link
          href="/dashboard/admin/users"
          className="rounded-2xl border border-card-border bg-washi-soft p-6 transition hover:border-ai/40"
        >
          <Text variant="title" as="h2">{t("admin_hub.users_title", "Users")}</Text>
          <Text variant="small" className="mt-1">
            {t("admin_hub.users_subtitle", "See everyone with an account, and make someone a tester.")}
          </Text>
        </Link>
        <Link
          href="/dashboard/admin/reset-password"
          className="rounded-2xl border border-card-border bg-washi-soft p-6 transition hover:border-ai/40"
        >
          <Text variant="title" as="h2">
            {t("admin_hub.reset_password_title", "Reset a user's password")}
          </Text>
          <Text variant="small" className="mt-1">
            {t("admin_hub.reset_password_subtitle", "Set a new password for any account by email.")}
          </Text>
        </Link>
        <Link
          href="/dashboard/admin/courses"
          className="rounded-2xl border border-card-border bg-washi-soft p-6 transition hover:border-ai/40"
        >
          <Text variant="title" as="h2">
            {t("admin_hub.manage_content_title", "Manage course content")}
          </Text>
          <Text variant="small" className="mt-1">
            {t(
              "admin_hub.manage_content_subtitle",
              "Create categories, add words, and copy categories between courses.",
            )}
          </Text>
        </Link>
        <Link
          href="/dashboard/admin/word-categories"
          className="rounded-2xl border border-card-border bg-washi-soft p-6 transition hover:border-ai/40"
        >
          <Text variant="title" as="h2">
            {t("admin_hub.manage_categories_title", "Manage word categories")}
          </Text>
          <Text variant="small" className="mt-1">
            {t(
              "admin_hub.manage_categories_subtitle",
              "Create and colour the topic tags words can be assigned, independent of deck.",
            )}
          </Text>
        </Link>
        <Link
          href="/dashboard/admin/badges"
          className="rounded-2xl border border-card-border bg-washi-soft p-6 transition hover:border-ai/40"
        >
          <Text variant="title" as="h2">{t("admin_hub.badges_title", "Manage badges")}</Text>
          <Text variant="small" className="mt-1">
            {t(
              "admin_hub.badges_subtitle",
              "Create badges learners earn for milestones like words learnt or a long streak.",
            )}
          </Text>
        </Link>
        <Link
          href="/dashboard/admin/recording-flags"
          className="rounded-2xl border border-card-border bg-washi-soft p-6 transition hover:border-ai/40"
        >
          <Text variant="title" as="h2">
            {t("admin_recording_flags.title", "Flagged for recording")}
          </Text>
          <Text variant="small" className="mt-1">
            {t(
              "admin_hub.recording_flags_subtitle",
              "Words and sentences flagged as reading oddly while recording audio, to fix or remove.",
            )}
          </Text>
        </Link>
        <Link
          href="/dashboard/admin/audio"
          className="rounded-2xl border border-card-border bg-washi-soft p-6 transition hover:border-ai/40"
        >
          <Text variant="title" as="h2">{t("admin_audio.title", "Audio")}</Text>
          <Text variant="small" className="mt-1">
            {t(
              "admin_hub.audio_subtitle",
              "Every recording, searchable by who recorded it — play them back or remove one.",
            )}
          </Text>
        </Link>
        <Link
          href="/dashboard/admin/avatar"
          className="rounded-2xl border border-card-border bg-washi-soft p-6 transition hover:border-ai/40"
        >
          <Text variant="title" as="h2">{t("admin_hub.avatar_title", "Avatar and levels")}</Text>
          <Text variant="small" className="mt-1">
            {t(
              "admin_hub.avatar_subtitle",
              "Set the XP for each level, and add the clothing learners dress their Donguri in.",
            )}
          </Text>
        </Link>
        <Link
          href="/dashboard/admin/world"
          className="rounded-2xl border border-card-border bg-washi-soft p-6 transition hover:border-ai/40"
        >
          <Text variant="title" as="h2">{t("admin_hub.world_title", "Manage the world map")}</Text>
          <Text variant="small" className="mt-1">
            {t(
              "admin_hub.world_subtitle",
              "Set up countries, their slides and the items learners pick for their room.",
            )}
          </Text>
        </Link>
      </div>
    </div>
  );
}
