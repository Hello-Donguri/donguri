import type { Metadata } from "next";
import { getRecordingFlags, requireAdminProfile } from "@/lib/dal";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { PageTitle, PageSubtitle } from "@/components/ui/page-heading";
import { RecordingFlagList } from "@/components/admin/recording-flag-list";
import { getTranslator } from "@/lib/i18n/server";
import { Text } from "@/components/ui/text";

export const metadata: Metadata = {
  title: "Flagged for recording — Donguri",
};

// Words and example sentences flagged as reading oddly while recording a
// deck's audio (see the Flag button in RecordDeckAudio), newest first. Each
// links to its word's edit page to rewrite or remove it; unflagging puts it
// back into recording sessions.
export default async function RecordingFlagsPage() {
  await requireAdminProfile();
  const [flags, { t }] = await Promise.all([getRecordingFlags(), getTranslator()]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Breadcrumbs
          items={[
            { href: "/dashboard", label: t("breadcrumbs.dashboard", "Dashboard") },
            { href: "/dashboard/admin", label: t("admin_hub.title", "Admin") },
            { label: t("admin_recording_flags.title", "Flagged for recording") },
          ]}
        />
        <PageTitle>{t("admin_recording_flags.title", "Flagged for recording")}</PageTitle>
        <PageSubtitle>
          {t(
            "admin_recording_flags.subtitle",
            "Words and sentences flagged while recording audio. They're skipped in recording sessions until you unflag them — edit the word to fix or remove them.",
          )}
        </PageSubtitle>
      </div>

      {flags.length === 0 ? (
        <Text variant="small" className="rounded-2xl border border-card-border bg-washi-soft p-8 text-center">
          {t("admin_recording_flags.empty", "Nothing's flagged.")}
        </Text>
      ) : (
        <RecordingFlagList flags={flags} t={t} />
      )}
    </div>
  );
}
