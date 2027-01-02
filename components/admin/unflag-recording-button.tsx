"use client";

import { useTransition } from "react";
import { FlagOff } from "lucide-react";
import { setRecordingFlag } from "@/lib/actions/recording-flags";
import { useTranslations } from "@/components/i18n/locale-provider";
import type { RecordingTarget } from "@/lib/definitions";

// Takes a word or sentence off the "Flagged for recording" list, back into
// recording sessions (see setRecordingFlag, which refreshes the list).
export function UnflagRecordingButton({ target, id }: { target: RecordingTarget; id: string }) {
  const t = useTranslations();
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          await setRecordingFlag(target, id, false);
        })
      }
      className="inline-flex items-center gap-1.5 rounded-full border border-card-border bg-washi px-3 py-1.5 text-xs font-semibold text-sumi-soft transition hover:border-ai/40 hover:text-sumi disabled:opacity-60"
    >
      <FlagOff aria-hidden className="h-3.5 w-3.5" />
      {pending ? t("admin_recording_flags.unflagging", "Unflagging…") : t("admin_recording_flags.unflag", "Unflag")}
    </button>
  );
}
