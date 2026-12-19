import Link from "next/link";
import { MessageSquareText, Pencil, Type } from "lucide-react";
import { UnflagRecordingButton } from "@/components/admin/unflag-recording-button";
import { RemoveFlaggedButton } from "@/components/admin/remove-flagged-button";
import type { RecordingFlag } from "@/lib/dal";
import type { getTranslator } from "@/lib/i18n/server";
import { Text } from "@/components/ui/text";

// Words and example sentences flagged while recording (see setRecordingFlag),
// each with a link to edit its word and buttons to unflag or delete it. On the admin
// "Flagged for recording" page, with the course and deck each is from; on a
// deck's admin page (`showDeck` off), just that deck's.
export function RecordingFlagList({
  flags,
  t,
  showDeck = true,
}: {
  flags: RecordingFlag[];
  t: Awaited<ReturnType<typeof getTranslator>>["t"];
  showDeck?: boolean;
}) {
  return (
    <ul className="flex flex-col gap-2">
      {flags.map((flag) => (
        <li
          key={`${flag.target}:${flag.id}`}
          className="flex flex-col gap-3 rounded-2xl border border-card-border bg-washi-soft p-4 sm:flex-row sm:items-center"
        >
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-sumi-soft uppercase">
              {flag.target === "word" ? (
                <Type aria-hidden className="h-3.5 w-3.5" />
              ) : (
                <MessageSquareText aria-hidden className="h-3.5 w-3.5" />
              )}
              {flag.target === "word"
                ? t("record_audio.word", "Word")
                : t("record_audio.sentence", "Example sentence")}
              <span className="font-medium normal-case tracking-normal">
                {showDeck && <> · {flag.course.title} · {flag.deck.title}</>}
                {flag.target === "example" && <> · {flag.word.term}</>}
              </span>
            </span>
            <Text variant="body" className="font-semibold">{flag.text}</Text>
            <Text variant="small">{flag.context}</Text>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Link
              href={`/dashboard/admin/courses/${flag.course.slug}/categories/${flag.deck.id}/words/${flag.word.id}/edit`}
              className="inline-flex items-center gap-1.5 rounded-full border border-card-border bg-washi px-3 py-1.5 text-xs font-semibold text-sumi transition hover:border-ai/40"
            >
              <Pencil aria-hidden className="h-3.5 w-3.5" />
              {t("admin_recording_flags.edit_word", "Edit word")}
            </Link>
            <UnflagRecordingButton target={flag.target} id={flag.id} />
            <RemoveFlaggedButton target={flag.target} id={flag.id} text={flag.text} />
          </div>
        </li>
      ))}
    </ul>
  );
}
