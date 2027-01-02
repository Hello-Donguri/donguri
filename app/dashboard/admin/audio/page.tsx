import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "lucide-react";
import { AudioRecordingList } from "@/components/admin/audio-recording-list";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import { HUES, hueVars } from "@/components/ui/hue";
import { PageSubtitle, PageTitle } from "@/components/ui/page-heading";
import { Text } from "@/components/ui/text";
import {
  AUDIO_PAGE_SIZE,
  getAdminRecordings,
  getRecorderSummary,
  type AudioFilters,
} from "@/lib/admin-audio";
import { requireAdminProfile } from "@/lib/dal";
import { getTranslator } from "@/lib/i18n/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Audio — Donguri",
};

type PageProps = {
  searchParams: Promise<{ recorder?: string; voice?: string; target?: string; q?: string; page?: string }>;
};

const SELECT =
  "h-10 rounded-xl border-2 border-card-border bg-washi px-3 text-sm font-semibold text-sumi outline-none focus:border-(--sticker-line-strong)";

// Every pronunciation recording in the app — words and example sentences,
// both voices — to find by who recorded it, the voice, or what's said,
// play back, and remove (see AudioRecordingList).
export default async function AdminAudioPage({ searchParams }: PageProps) {
  await requireAdminProfile();
  const params = await searchParams;
  const filters: AudioFilters = {
    recorder: params.recorder ?? "",
    voice: params.voice === "female" || params.voice === "male" ? params.voice : "",
    target: params.target === "word" || params.target === "example" ? params.target : "",
    q: (params.q ?? "").slice(0, 100),
    page: Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1),
  };
  const [{ recordings, total }, recorders, { t }] = await Promise.all([
    getAdminRecordings(filters),
    getRecorderSummary(),
    getTranslator(),
  ]);
  const pages = Math.max(1, Math.ceil(total / AUDIO_PAGE_SIZE));
  const all = recorders.reduce((sum, recorder) => sum + recorder.count, 0);

  // This page's URL with some filters changed (and back to page 1, unless
  // the page is what's changing).
  const hrefWith = (changes: Partial<Record<keyof AudioFilters, string | number>>) => {
    const next = new URLSearchParams();
    const merged = { ...filters, page: 1, ...changes };
    for (const [key, value] of Object.entries(merged)) {
      if (value && !(key === "page" && value === 1)) next.set(key, String(value));
    }
    const query = next.toString();
    return `/dashboard/admin/audio${query ? `?${query}` : ""}`;
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Breadcrumbs
          items={[
            { href: "/dashboard", label: t("breadcrumbs.dashboard", "Dashboard") },
            { href: "/dashboard/admin", label: t("admin_hub.title", "Admin") },
            { label: t("admin_audio.title", "Audio") },
          ]}
        />
        <PageTitle>{t("admin_audio.title", "Audio")}</PageTitle>
        <PageSubtitle>
          {t(
            "admin_audio.subtitle",
            "Every word and sentence recording. Find them by who recorded them, play them back, or remove one to record it again.",
          )}
        </PageSubtitle>
      </div>

      {/* Who recorded what: a chip each, to show just theirs. */}
      <div className="flex flex-wrap gap-2">
        {[{ id: "", name: t("admin_audio.everyone", "Everyone"), count: all }, ...recorders.map((recorder) => ({
          id: recorder.id ?? "unknown",
          name: recorder.name ?? t("admin_audio.unknown", "Unknown"),
          count: recorder.count,
        }))].map((chip) => {
          const active = filters.recorder === chip.id;
          return (
            <Link
              key={chip.id || "all"}
              href={hrefWith({ recorder: chip.id })}
              style={hueVars(chip.id === "unknown" ? HUES.goldenOchre : HUES.lavender)}
              className={cn(
                "inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 font-nunito text-sm font-extrabold transition hover:-translate-y-0.5",
                active
                  ? "sticker"
                  : "border-2 border-(--sticker-line) bg-raised text-(--sticker-ink) hover:bg-(--sticker-wash) dark:text-(--sticker)",
              )}
            >
              {chip.name}
              <span className={cn("rounded-full px-1.5 text-xs font-black", active ? "bg-white/25" : "bg-(--sticker-wash)")}>
                {chip.count}
              </span>
            </Link>
          );
        })}
      </div>

      {/* Search and narrow down — a plain GET form, so the URL says what's shown. */}
      <form
        action="/dashboard/admin/audio"
        style={hueVars(HUES.lavender)}
        className="flex flex-wrap items-end gap-2 rounded-3xl border-2 border-(--sticker-line) bg-(--sticker-wash) p-3"
      >
        {filters.recorder && <input type="hidden" name="recorder" value={filters.recorder} />}
        <label className="relative min-w-48 flex-1">
          <span className="sr-only">{t("admin_audio.search", "Search words and sentences")}</span>
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-sumi-soft" />
          <input
            name="q"
            defaultValue={filters.q}
            placeholder={t("admin_audio.search", "Search words and sentences")}
            className="h-10 w-full rounded-xl border-2 border-card-border bg-washi pr-3 pl-9 text-sm text-sumi outline-none focus:border-(--sticker-line-strong)"
          />
        </label>
        <select name="voice" defaultValue={filters.voice} className={SELECT} aria-label={t("admin_audio.voice", "Voice")}>
          <option value="">{t("admin_audio.any_voice", "Either voice")}</option>
          <option value="female">{t("admin_audio.voice_female", "Female")}</option>
          <option value="male">{t("admin_audio.voice_male", "Male")}</option>
        </select>
        <select name="target" defaultValue={filters.target} className={SELECT} aria-label={t("admin_audio.kind", "Kind")}>
          <option value="">{t("admin_audio.any_kind", "Words and sentences")}</option>
          <option value="word">{t("admin_audio.words", "Words")}</option>
          <option value="example">{t("admin_audio.sentences", "Sentences")}</option>
        </select>
        <Button type="submit">{t("admin_audio.apply", "Search")}</Button>
      </form>

      <Text variant="small">
        {t("admin_audio.count", "{{total}} recordings", { total })}
        {pages > 1 && ` · ${t("admin_audio.page_of", "Page {{page}} of {{pages}}", { page: filters.page, pages })}`}
      </Text>

      {recordings.length === 0 ? (
        <Text variant="small" className="rounded-2xl border border-card-border bg-washi-soft p-8 text-center">
          {t("admin_audio.empty", "No recordings match.")}
        </Text>
      ) : (
        <AudioRecordingList key={JSON.stringify(filters)} recordings={recordings} />
      )}

      {pages > 1 && (
        <div className="flex items-center justify-center gap-2">
          {filters.page > 1 && (
            <Button href={hrefWith({ page: filters.page - 1 })} variant="secondary">
              {t("admin_audio.previous", "Previous")}
            </Button>
          )}
          {filters.page < pages && (
            <Button href={hrefWith({ page: filters.page + 1 })} variant="secondary">
              {t("admin_audio.next", "Next")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
