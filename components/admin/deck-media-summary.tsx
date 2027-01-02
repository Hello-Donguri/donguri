import { CheckCircle2, FileCheck2, MessageSquareText, Mic } from "lucide-react";
import { ReadinessRing, deckReadiness } from "@/components/admin/readiness-ring";
import type { TFunction } from "@/lib/i18n/translate";
import type { WordAudio } from "@/lib/definitions";
import { cn } from "@/lib/utils";
import { HUES, hueVars } from "@/components/ui/hue";
import { Text } from "@/components/ui/text";

// The admin deck page's media round-up: how close the deck is to complete
// (the same ring as its card on the course page — see deckReadiness), then
// how many of its words have an SVG picture, a female recording and a male
// recording, each with a bar and what's still missing — and how many have
// all three. Below those, the same for the words' example
// sentences' recordings, when the deck has any sentences.
export function DeckMediaSummary({
  words,
  sentences,
  t,
}: {
  words: { imageKey: string | null; audio: WordAudio | null }[];
  sentences: { total: number; female: number; male: number };
  t: TFunction;
}) {
  const total = words.length;
  const svgs = words.filter((word) => word.imageKey?.toLowerCase().endsWith(".svg")).length;
  const female = words.filter((word) => word.audio?.female).length;
  const male = words.filter((word) => word.audio?.male).length;
  const complete = words.filter(
    (word) => word.imageKey?.toLowerCase().endsWith(".svg") && word.audio?.female && word.audio?.male,
  ).length;
  const percent = deckReadiness({
    total,
    svgImages: svgs,
    femaleVoice: female,
    maleVoice: male,
    sentences: sentences.total,
    sentenceFemaleVoice: sentences.female,
    sentenceMaleVoice: sentences.male,
  });

  const stats = [
    { key: "female", label: t("admin_deck_media.female", "♀ Female voice"), Icon: Mic, count: female, total, hue: HUES.raspberry },
    { key: "male", label: t("admin_deck_media.male", "♂ Male voice"), Icon: Mic, count: male, total, hue: HUES.oceanBlue },
    { key: "svg", label: t("admin_deck_media.svg", "SVG images"), Icon: FileCheck2, count: svgs, total, hue: HUES.goldenOchre },
    ...(sentences.total > 0
      ? [
          { key: "sentence-female", label: t("admin_deck_media.sentence_female", "♀ Sentences"), Icon: MessageSquareText, count: sentences.female, total: sentences.total, hue: HUES.raspberry },
          { key: "sentence-male", label: t("admin_deck_media.sentence_male", "♂ Sentences"), Icon: MessageSquareText, count: sentences.male, total: sentences.total, hue: HUES.oceanBlue },
        ]
      : []),
  ];

  return (
    <section
      style={hueVars(HUES.jadeGreen)}
      className="rounded-4xl border-2 border-(--sticker-line) bg-raised p-5 shadow-[3px_4px_0_0_var(--sticker-line)] sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <ReadinessRing
            percent={percent}
            label={t("admin_course_decks.readiness_aria", "{{percent}}% ready", { percent })}
            size="lg"
          />
          <div>
            <Text variant="section">
              {t("admin_deck_media.title", "Media")}
            </Text>
            <Text variant="h3" as="p" className="font-nunito font-black">
              {percent === 100
                ? t("admin_deck_media.ready", "Ready to go live")
                : t("admin_deck_media.percent_complete", "{{percent}}% complete", { percent })}
            </Text>
          </div>
        </div>
        <Text variant="small" className="inline-flex items-center gap-1.5">
          <CheckCircle2 aria-hidden className={cn("h-4 w-4", complete === total ? "text-(--sticker)" : "text-sumi-soft/60")} />
          {t("admin_deck_media.complete", "{{count}} of {{total}} words have everything", { count: complete, total })}
        </Text>
      </div>

      <div
        className={cn(
          "mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2",
          stats.length > 3 ? "xl:grid-cols-5" : "lg:grid-cols-3",
        )}
      >
        {stats.map(({ key, label, Icon, count, total, hue }) => {
          const percent = total === 0 ? 0 : Math.round((count / total) * 100);
          const missing = total - count;
          return (
            <div
              key={key}
              style={hueVars(hue)}
              className="flex items-start gap-3 rounded-2xl border-2 border-(--sticker-line) bg-(--sticker-wash) p-3"
            >
              <span className="sticker flex h-9 w-9 shrink-0 -rotate-6 items-center justify-center rounded-xl">
                <Icon aria-hidden className="h-4 w-4" strokeWidth={2.5} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-nunito text-sm font-extrabold text-sumi">{label}</span>
                  <span className="text-sm tabular-nums text-sumi-soft">
                    <span className="font-semibold text-sumi">{count}</span> / {total}
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label={label}
                  aria-valuemin={0}
                  aria-valuemax={total}
                  aria-valuenow={count}
                  className="mt-1.5 h-2.5 overflow-hidden rounded-full border border-(--sticker-line) bg-raised"
                >
                  <div className="h-full rounded-full bg-(--sticker)" style={{ width: `${percent}%` }} />
                </div>
                <Text variant="caption" className="mt-1">
                  {missing === 0
                    ? t("admin_deck_media.all_done", "All done")
                    : key === "svg"
                      ? t("admin_deck_media.not_svg", "{{count}} not SVG · {{percent}}%", { count: missing, percent })
                      : t("admin_deck_media.missing", "{{count}} missing · {{percent}}%", { count: missing, percent })}
                </Text>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
