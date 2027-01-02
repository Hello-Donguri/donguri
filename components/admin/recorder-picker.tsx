"use client";

import { useEffect, useState, useTransition } from "react";
import { Check, Loader2, Plus, UserRound, X } from "lucide-react";
import { addVoiceRecorder, listVoiceRecorders, type VoiceRecorderOption } from "@/lib/actions/voice-recorders";
import { useTranslations } from "@/components/i18n/locale-provider";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "record-deck-audio-recorder";

// "Recorded by" in the recording window (see RecordDeckAudio): the names
// already used, as chips to pick from, and "Add someone" to type a new
// one in place. The pick is remembered on this browser per voice, so the
// same person doesn't have to choose themselves every time. Optional —
// nothing picked records without a name.
export function RecorderPicker({
  voice,
  value,
  onChange,
  disabled,
}: {
  voice: string;
  value: VoiceRecorderOption | null;
  onChange: (recorder: VoiceRecorderOption | null) => void;
  disabled?: boolean;
}) {
  const t = useTranslations();
  const [recorders, setRecorders] = useState<VoiceRecorderOption[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const storageKey = `${STORAGE_KEY}-${voice}`;

  // The list, and the last person picked for this voice if they're on it.
  useEffect(() => {
    let cancelled = false;
    void listVoiceRecorders().then((list) => {
      if (cancelled) return;
      setRecorders(list);
      if (value) return;
      let remembered: string | null = null;
      try {
        remembered = window.localStorage.getItem(storageKey);
      } catch {}
      const match = list.find((recorder) => recorder.id === remembered);
      if (match) onChange(match);
    });
    return () => {
      cancelled = true;
    };
    // Loaded once, when the window first shows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = (recorder: VoiceRecorderOption | null) => {
    onChange(recorder);
    try {
      if (recorder) window.localStorage.setItem(storageKey, recorder.id);
      else window.localStorage.removeItem(storageKey);
    } catch {}
  };

  const add = () =>
    startSaving(async () => {
      setError(null);
      const result = await addVoiceRecorder(name);
      if ("error" in result) {
        setError(result.error);
        return;
      }
      setRecorders((list) =>
        list?.some((recorder) => recorder.id === result.recorder.id)
          ? list
          : [...(list ?? []), result.recorder].sort((a, b) => a.name.localeCompare(b.name)),
      );
      pick(result.recorder);
      setName("");
      setAdding(false);
    });

  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs" role="group" aria-label={t("recorder.label", "Recorded by")}>
      <span className="flex items-center gap-1 font-semibold text-sumi-soft">
        <UserRound aria-hidden className="h-3.5 w-3.5" />
        {t("recorder.label", "Recorded by")}
      </span>
      {recorders === null ? (
        <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin text-sumi-soft" />
      ) : (
        recorders.map((recorder) => {
          const on = value?.id === recorder.id;
          return (
            <button
              key={recorder.id}
              type="button"
              aria-pressed={on}
              disabled={disabled}
              onClick={() => pick(on ? null : recorder)}
              className={cn(
                "flex items-center gap-1 rounded-full border px-2.5 py-1 font-semibold transition disabled:opacity-60",
                on ? "border-sumi bg-sumi text-washi" : "border-sumi/15 text-sumi hover:bg-sumi/5",
              )}
            >
              {on && <Check aria-hidden className="h-3 w-3" strokeWidth={3} />}
              {recorder.name}
            </button>
          );
        })
      )}
      {adding ? (
        <form
          className="flex items-center gap-1"
          onSubmit={(event) => {
            event.preventDefault();
            add();
          }}
        >
          <input
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              // Escape gives up on the name, rather than closing the window.
              if (event.key === "Escape") {
                event.preventDefault();
                setAdding(false);
              }
            }}
            maxLength={60}
            placeholder={t("recorder.name_placeholder", "Their name")}
            aria-label={t("recorder.name_label", "New recorder's name")}
            className="h-7 w-32 rounded-full border border-sumi/20 bg-washi px-2.5 text-xs text-sumi outline-none focus:border-ai"
          />
          <button
            type="submit"
            disabled={saving || !name.trim()}
            className="flex h-7 items-center gap-1 rounded-full bg-sumi px-2.5 font-semibold text-washi disabled:opacity-50"
          >
            {saving ? <Loader2 aria-hidden className="h-3 w-3 animate-spin" /> : <Check aria-hidden className="h-3 w-3" />}
            {t("recorder.add", "Add")}
          </button>
          <button
            type="button"
            onClick={() => {
              setAdding(false);
              setError(null);
            }}
            aria-label={t("common.cancel", "Cancel")}
            className="flex h-7 w-7 items-center justify-center rounded-full text-sumi-soft hover:bg-sumi/5"
          >
            <X aria-hidden className="h-3.5 w-3.5" />
          </button>
        </form>
      ) : (
        <button
          type="button"
          disabled={disabled}
          onClick={() => setAdding(true)}
          className="flex items-center gap-1 rounded-full border border-dashed border-sumi/25 px-2.5 py-1 font-semibold text-sumi-soft transition hover:border-sumi/40 hover:text-sumi disabled:opacity-60"
        >
          <Plus aria-hidden className="h-3 w-3" />
          {t("recorder.add_someone", "Add someone")}
        </button>
      )}
      {error && <span className="font-semibold text-shu-dark">{error}</span>}
    </div>
  );
}
