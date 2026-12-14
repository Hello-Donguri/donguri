import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminProfile } from "@/lib/dal";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { PageTitle, PageSubtitle } from "@/components/ui/page-heading";
import { getTranslator } from "@/lib/i18n/server";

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
          <h2 className="font-semibold text-sumi">{t("admin_analytics.title", "Analytics")}</h2>
          <p className="mt-1 text-sm text-sumi-soft">
            {t(
              "admin_hub.analytics_subtitle",
              "Who's active, time studied, sign-ups, live decks and the hardest words.",
            )}
          </p>
        </Link>
        <Link
          href="/dashboard/admin/users"
          className="rounded-2xl border border-card-border bg-washi-soft p-6 transition hover:border-ai/40"
        >
          <h2 className="font-semibold text-sumi">{t("admin_hub.users_title", "Users")}</h2>
          <p className="mt-1 text-sm text-sumi-soft">
            {t("admin_hub.users_subtitle", "See everyone with an account, and make someone a tester.")}
          </p>
        </Link>
        <Link
          href="/dashboard/admin/reset-password"
          className="rounded-2xl border border-card-border bg-washi-soft p-6 transition hover:border-ai/40"
        >
          <h2 className="font-semibold text-sumi">
            {t("admin_hub.reset_password_title", "Reset a user's password")}
          </h2>
          <p className="mt-1 text-sm text-sumi-soft">
            {t("admin_hub.reset_password_subtitle", "Set a new password for any account by email.")}
          </p>
        </Link>
        <Link
          href="/dashboard/admin/courses"
          className="rounded-2xl border border-card-border bg-washi-soft p-6 transition hover:border-ai/40"
        >
          <h2 className="font-semibold text-sumi">
            {t("admin_hub.manage_content_title", "Manage course content")}
          </h2>
          <p className="mt-1 text-sm text-sumi-soft">
            {t(
              "admin_hub.manage_content_subtitle",
              "Create categories, add words, and copy categories between courses.",
            )}
          </p>
        </Link>
        <Link
          href="/dashboard/admin/word-categories"
          className="rounded-2xl border border-card-border bg-washi-soft p-6 transition hover:border-ai/40"
        >
          <h2 className="font-semibold text-sumi">
            {t("admin_hub.manage_categories_title", "Manage word categories")}
          </h2>
          <p className="mt-1 text-sm text-sumi-soft">
            {t(
              "admin_hub.manage_categories_subtitle",
              "Create and colour the topic tags words can be assigned, independent of deck.",
            )}
          </p>
        </Link>
        <Link
          href="/dashboard/admin/badges"
          className="rounded-2xl border border-card-border bg-washi-soft p-6 transition hover:border-ai/40"
        >
          <h2 className="font-semibold text-sumi">{t("admin_hub.badges_title", "Manage badges")}</h2>
          <p className="mt-1 text-sm text-sumi-soft">
            {t(
              "admin_hub.badges_subtitle",
              "Create badges learners earn for milestones like words learnt or a long streak.",
            )}
          </p>
        </Link>
        <Link
          href="/dashboard/admin/recording-flags"
          className="rounded-2xl border border-card-border bg-washi-soft p-6 transition hover:border-ai/40"
        >
          <h2 className="font-semibold text-sumi">
            {t("admin_recording_flags.title", "Flagged for recording")}
          </h2>
          <p className="mt-1 text-sm text-sumi-soft">
            {t(
              "admin_hub.recording_flags_subtitle",
              "Words and sentences flagged as reading oddly while recording audio, to fix or remove.",
            )}
          </p>
        </Link>
        <Link
          href="/dashboard/admin/avatar"
          className="rounded-2xl border border-card-border bg-washi-soft p-6 transition hover:border-ai/40"
        >
          <h2 className="font-semibold text-sumi">{t("admin_hub.avatar_title", "Avatar and levels")}</h2>
          <p className="mt-1 text-sm text-sumi-soft">
            {t(
              "admin_hub.avatar_subtitle",
              "Set the XP for each level, and add the clothing learners dress their Donguri in.",
            )}
          </p>
        </Link>
        <Link
          href="/dashboard/admin/world"
          className="rounded-2xl border border-card-border bg-washi-soft p-6 transition hover:border-ai/40"
        >
          <h2 className="font-semibold text-sumi">{t("admin_hub.world_title", "Manage the world map")}</h2>
          <p className="mt-1 text-sm text-sumi-soft">
            {t(
              "admin_hub.world_subtitle",
              "Set up countries, their slides and the items learners pick for their room.",
            )}
          </p>
        </Link>
      </div>
    </div>
  );
}
