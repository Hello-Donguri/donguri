"use client";

import { ReactNode } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowDown, ArrowUp, Check, Minus, Sparkles } from "lucide-react";
import {
  SCORE_KEYS,
  type ConversationPlan,
  type ConversationReport,
  type SavedSentenceView,
} from "@/lib/conversation-types";
import { BilingualText } from "@/components/vocab/bilingual-text";
import { useTranslations } from "@/components/i18n/locale-provider";
import { cn } from "@/lib/utils";
import { CharlesAvatar, SaveSentenceButton, useScoreLabels } from "@/components/vocab/conversation/conversation-parts";

// The end-of-conversation report card: XP, how it went, which of today's
// words came up, up to three corrections to keep, the four scores against
// their recent average, and one thing to try next time.
export function ConversationReportCard({
  courseSlug,
  plan,
  report,
  onSaved,
  again,
}: {
  courseSlug: string;
  plan: ConversationPlan;
  report: ConversationReport;
  onSaved: (sentence: SavedSentenceView) => void;
  // Admins: a button to start another conversation today.
  again: ReactNode;
}) {
  const t = useTranslations();
  const scoreLabel = useScoreLabels();
  const used = report.targets.filter((target) => target.used).length;

  return (
    <motion.section
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 260, damping: 24 }}
      className="flex flex-col gap-6 rounded-3xl border border-matcha/30 bg-washi p-6 shadow-sm sm:p-8"
    >
      <div className="flex flex-wrap items-start gap-4">
        <CharlesAvatar className="h-14 w-14" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-matcha-dark">
            {t("conversation.report_label", "Today's chat")}
          </p>
          <h2 className="font-nunito text-2xl font-bold text-sumi">
            {t("conversation.report_title", "Nice chatting!")}
          </h2>
          {report.overall && <BilingualText en={report.overall} ja={report.overallJa} className="text-sumi-soft" />}
        </div>
        <div className="flex flex-col items-center rounded-2xl bg-matcha-soft px-5 py-3 text-matcha-dark">
          <span className="font-nunito text-3xl font-bold tabular-nums">+{report.xpEarned}</span>
          <span className="text-xs font-semibold uppercase tracking-wide">XP</span>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <h3 className="font-semibold text-sumi">
            {t("conversation.report_words", "Today's words · {{used}} of {{total}} used", {
              used,
              total: report.targets.length,
            })}
          </h3>
          <ul className="mt-2 flex flex-col gap-2">
            {report.targets.map((status) => {
              const target = plan.targets.find((entry) => entry.wordId === status.wordId);
              if (!target) return null;
              return (
                <li key={status.wordId} className="flex gap-3 rounded-2xl border border-card-border bg-washi-soft px-3 py-2.5">
                  <span
                    className={cn(
                      "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
                      status.used && status.correct
                        ? "bg-matcha text-washi"
                        : status.used
                          ? "bg-kin text-washi"
                          : "border-2 border-card-border text-sumi-soft",
                    )}
                    aria-hidden
                  >
                    {status.used ? <Check className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
                  </span>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="font-semibold text-sumi">
                      {target.term} <span className="font-normal text-sumi-soft">· {target.translation}</span>
                    </span>
                    {status.note && <BilingualText en={status.note} ja={status.noteJa} className="text-sm text-sumi-soft" />}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>

        <div>
          <h3 className="font-semibold text-sumi">{t("conversation.report_scores", "How it went")}</h3>
          <dl className="mt-2 flex flex-col gap-3">
            {SCORE_KEYS.map((key) => {
              const value = report.scores[key];
              const before = report.previousScores?.[key];
              const change = before === undefined ? 0 : value - before;
              return (
                <div key={key}>
                  <div className="flex items-baseline justify-between text-sm">
                    <dt className="text-sumi">{scoreLabel(key)}</dt>
                    <dd className="flex items-center gap-1.5 tabular-nums text-sumi">
                      {before !== undefined && Math.abs(change) >= 0.5 && (
                        <span className={cn("flex items-center text-xs", change > 0 ? "text-matcha-dark" : "text-sumi-soft")}>
                          {change > 0 ? <ArrowUp aria-hidden className="h-3 w-3" /> : <ArrowDown aria-hidden className="h-3 w-3" />}
                          {t("conversation.vs_usual", "{{n}} vs usual", { n: Math.abs(change).toFixed(1) })}
                        </span>
                      )}
                      <span className="font-semibold">{value.toFixed(1)}</span>
                      <span className="text-xs text-sumi-soft">/10</span>
                    </dd>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-sumi/10">
                    <div className="h-full rounded-full bg-matcha" style={{ width: `${value * 10}%` }} />
                  </div>
                </div>
              );
            })}
          </dl>
          {report.helpUsed > 0 && (
            <p className="mt-3 text-xs text-sumi-soft">
              {t("conversation.help_used", "You used {{n}} steps of help.", { n: report.helpUsed })}
            </p>
          )}
        </div>
      </div>

      {report.corrections.length > 0 && (
        <div>
          <h3 className="font-semibold text-sumi">{t("conversation.report_corrections", "To keep")}</h3>
          <ul className="mt-2 grid gap-3 md:grid-cols-2">
            {report.corrections.map((correction) => (
              <li key={correction.said} className="flex flex-col gap-2 rounded-2xl border border-card-border p-4">
                <p className="text-sm text-sumi-soft">
                  <span className="text-[11px] font-semibold uppercase tracking-wide">{t("conversation.you_said", "You said")}</span>
                  <span className="block text-sumi line-through decoration-shu/50">{correction.said}</span>
                </p>
                <div className="rounded-xl bg-matcha-soft px-3 py-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-matcha-dark">
                    {t("conversation.more_natural", "More natural")}
                  </span>
                  <p lang={plan.targetLanguage} className="font-medium text-sumi">
                    {correction.better}
                  </p>
                  {correction.betterRomanization && <p className="text-xs text-sumi-soft">{correction.betterRomanization}</p>}
                  {correction.betterTranslation && <p className="text-xs text-sumi-soft">{correction.betterTranslation}</p>}
                </div>
                <BilingualText en={correction.why} ja={correction.whyJa} className="text-sm text-sumi" />
                <SaveSentenceButton
                  className="-ml-2 self-start"
                  courseSlug={courseSlug}
                  sentence={{
                    text: correction.better,
                    romanization: correction.betterRomanization,
                    translation: correction.betterTranslation,
                    note: correction.why,
                  }}
                  onSaved={onSaved}
                />
              </li>
            ))}
          </ul>
        </div>
      )}

      {report.focus.text && (
        <div className="flex gap-3 rounded-2xl border border-kin/30 bg-kin/10 p-4">
          <Sparkles aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-kin" />
          <div>
            <p className="text-sm font-semibold text-sumi">
              {t("conversation.next_time", "Next time")}
              {report.focus.key && ` · ${scoreLabel(report.focus.key)}`}
            </p>
            <BilingualText en={report.focus.text} ja={report.focus.textJa} className="text-sm text-sumi" />
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Link
          href={`/dashboard/courses/${courseSlug}`}
          className="inline-flex h-11 items-center rounded-full bg-ai px-6 font-medium text-washi transition hover:bg-ai-dark"
        >
          {t("daily_challenge.back_to_course", "Back to course")}
        </Link>
        <p className="text-sm text-sumi-soft">
          {t("conversation.come_back", "Charles will be back with a new chat tomorrow.")}
        </p>
        {again}
      </div>
    </motion.section>
  );
}
