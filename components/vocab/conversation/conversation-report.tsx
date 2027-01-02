"use client";

import { ReactNode } from "react";
import Link from "next/link";
import { MotionConfig, motion, type Variants } from "framer-motion";
import { ArrowDown, ArrowUp, Check, Minus, Sparkles } from "lucide-react";
import { HUES, hueVars } from "@/components/ui/hue";
import {
  SCORE_KEYS,
  type ConversationPlan,
  type ConversationReport,
  type SavedSentenceView,
} from "@/lib/conversation-types";
import { BilingualText } from "@/components/vocab/bilingual-text";
import { useTranslations } from "@/components/i18n/locale-provider";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { CharlesAvatar, SaveSentenceButton, useScoreLabels } from "@/components/vocab/conversation/conversation-parts";
import { Text } from "@/components/ui/text";

// The report card drops in from the top with a little bounce, then its
// parts follow one after another, the score bars fill and the XP pops.
// Still for anyone who's asked for less motion (MotionConfig).
const CARD_IN: Variants = {
  hidden: { opacity: 0, y: -90, rotate: -1.5 },
  show: {
    opacity: 1,
    y: 0,
    rotate: 0,
    transition: { type: "spring", stiffness: 190, damping: 17, staggerChildren: 0.09, delayChildren: 0.2 },
  },
};
const PART_IN: Variants = {
  hidden: { opacity: 0, y: -18 },
  show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 280, damping: 22 } },
};
const XP_IN: Variants = {
  hidden: { opacity: 0, scale: 0.4, rotate: -20 },
  show: { opacity: 1, scale: 1, rotate: 4, transition: { type: "spring", stiffness: 320, damping: 12, delay: 0.35 } },
};

// Each score's bar in its own hue.
const SCORE_HUES = [HUES.oceanBlue, HUES.raspberry, HUES.jadeGreen, HUES.tangerine];
// The corrections' cards, a hue each in turn.
const CORRECTION_HUES = [HUES.tangerine, HUES.oceanBlue, HUES.raspberry];

const SECTION_TITLE = "font-nunito font-black";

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
    <MotionConfig reducedMotion="user">
      <motion.section
        variants={CARD_IN}
        initial="hidden"
        animate="show"
        style={hueVars(HUES.jadeGreen)}
        className="flex origin-top flex-col gap-7 rounded-4xl border-2 border-(--sticker-line) bg-raised p-5 shadow-[4px_6px_0_0_var(--sticker-line)] sm:p-8"
      >
        {/* Charles in a tilted frame, the title, and the XP as a sticker. */}
        <motion.div variants={PART_IN} className="flex flex-wrap items-start gap-4">
          <span
            style={hueVars(HUES.tangerine)}
            className="shrink-0 -rotate-3 rounded-full border-2 border-(--sticker-ink) bg-(--sticker-wash) p-1 shadow-[2px_3px_0_0_var(--sticker-ink)]"
          >
            <CharlesAvatar className="h-14 w-14 shadow-none ring-0 sm:h-16 sm:w-16" />
          </span>
          {/* Under Charles and the XP on a phone; between them from sm up. */}
          <div className="order-last flex min-w-0 basis-full flex-col items-start gap-2 sm:order-none sm:basis-0 sm:flex-1">
            <span
              style={hueVars(HUES.raspberry)}
              className="sticker -rotate-2 rounded-full px-3.5 py-0.5 font-nunito text-xs font-black tracking-[0.12em] uppercase"
            >
              {t("conversation.report_label", "Today's chat")}
            </span>
            <Text variant="h1" as="h2" className="font-nunito font-black">
              {t("conversation.report_title", "Nice chatting!")}
            </Text>
            {report.overall && <BilingualText en={report.overall} ja={report.overallJa} className="text-sumi-soft" />}
          </div>
          <motion.div
            variants={XP_IN}
            style={hueVars(HUES.goldenOchre)}
            className="sticker ml-auto flex flex-col items-center rounded-2xl px-5 py-2.5 sm:ml-0"
          >
            <span className="font-nunito text-3xl font-black tabular-nums">+{report.xpEarned}</span>
            <span className="font-nunito text-xs font-black tracking-[0.14em] uppercase">XP</span>
          </motion.div>
        </motion.div>

        <div className="grid gap-7 lg:grid-cols-2">
          <motion.div variants={PART_IN}>
            <Text variant="title" as="h3" className={SECTION_TITLE}>
              {t("conversation.report_words", "Today's words · {{used}} of {{total}} used", {
                used,
                total: report.targets.length,
              })}
            </Text>
            {/* Each word in its lesson's hue — vocab blue, grammar lavender. */}
            <ul className="mt-3 flex flex-col gap-3">
              {report.targets.map((status) => {
                const target = plan.targets.find((entry) => entry.wordId === status.wordId);
                if (!target) return null;
                return (
                  <li
                    key={status.wordId}
                    style={hueVars(target.kind === "grammar" ? HUES.lavender : HUES.oceanBlue)}
                    className="flex gap-3 rounded-3xl border-2 border-(--sticker-line) bg-(--sticker-wash) px-4 py-3 shadow-[2px_3px_0_0_var(--sticker-line)]"
                  >
                    <span
                      style={
                        status.used ? hueVars(status.correct ? HUES.jadeGreen : HUES.goldenOchre) : undefined
                      }
                      className={cn(
                        "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
                        status.used ? "sticker -rotate-6" : "border-2 border-dashed border-sumi/25 text-sumi-soft",
                      )}
                      aria-hidden
                    >
                      {status.used ? (
                        <Check className="h-4 w-4" strokeWidth={3} />
                      ) : (
                        <Minus className="h-4 w-4" />
                      )}
                    </span>
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="font-nunito text-lg font-black text-sumi">
                        {target.term}{" "}
                        <span className="font-sans text-base font-normal text-sumi-soft">· {target.translation}</span>
                      </span>
                      {status.note && (
                        <BilingualText en={status.note} ja={status.noteJa} className="text-sm text-sumi-soft" />
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </motion.div>

          <motion.div variants={PART_IN}>
            <Text variant="title" as="h3" className={SECTION_TITLE}>
              {t("conversation.report_scores", "How it went")}
            </Text>
            <dl className="mt-3 flex flex-col gap-4">
              {SCORE_KEYS.map((key, index) => {
                const value = report.scores[key];
                const before = report.previousScores?.[key];
                const change = before === undefined ? 0 : value - before;
                return (
                  <div key={key} style={hueVars(SCORE_HUES[index % SCORE_HUES.length])}>
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <dt className="font-semibold text-sumi">{scoreLabel(key)}</dt>
                      <dd className="flex items-center gap-1.5 tabular-nums text-sumi">
                        {before !== undefined && Math.abs(change) >= 0.5 && (
                          <span
                            className={cn(
                              "flex items-center rounded-full px-1.5 text-xs font-bold",
                              change > 0 ? "bg-(--sticker-band) text-(--sticker-ink) dark:text-(--sticker)" : "text-sumi-soft",
                            )}
                          >
                            {change > 0 ? (
                              <ArrowUp aria-hidden className="h-3 w-3" />
                            ) : (
                              <ArrowDown aria-hidden className="h-3 w-3" />
                            )}
                            {t("conversation.vs_usual", "{{n}} vs usual", { n: Math.abs(change).toFixed(1) })}
                          </span>
                        )}
                        <span className="font-nunito text-base font-black">{value.toFixed(1)}</span>
                        <span className="text-xs text-sumi-soft">/10</span>
                      </dd>
                    </div>
                    <div className="mt-1.5 h-3 overflow-hidden rounded-full border-2 border-(--sticker-line) bg-(--sticker-wash)">
                      <motion.div
                        className="h-full rounded-full bg-(--sticker)"
                        initial={{ width: 0 }}
                        animate={{ width: `${value * 10}%` }}
                        transition={{ type: "spring", stiffness: 70, damping: 16, delay: 0.5 + index * 0.1 }}
                      />
                    </div>
                  </div>
                );
              })}
            </dl>
            {report.helpUsed > 0 && (
              <Text variant="caption" className="mt-3">
                {t("conversation.help_used", "You used {{n}} steps of help.", { n: report.helpUsed })}
              </Text>
            )}
          </motion.div>
        </div>

        {report.corrections.length > 0 && (
          <motion.div variants={PART_IN}>
            <Text variant="title" as="h3" className={SECTION_TITLE}>
              {t("conversation.report_corrections", "To keep")}
            </Text>
            <ul className="mt-3 grid gap-4 md:grid-cols-2">
              {report.corrections.map((correction, index) => (
                <li
                  key={correction.said}
                  style={hueVars(CORRECTION_HUES[index % CORRECTION_HUES.length])}
                  className={cn(
                    "flex flex-col gap-3 rounded-3xl border-2 border-(--sticker-line) bg-raised p-4 shadow-[3px_4px_0_0_var(--sticker-line)]",
                    index % 2 === 0 ? "md:-rotate-[0.5deg]" : "md:rotate-[0.5deg]",
                  )}
                >
                  <div>
                    <span className="font-nunito text-[11px] font-black tracking-[0.12em] text-(--sticker-ink) uppercase dark:text-(--sticker)">
                      {t("conversation.you_said", "You said")}
                    </span>
                    <Text variant="body" className="text-sumi-soft line-through decoration-shu/60 decoration-2">
                      {correction.said}
                    </Text>
                  </div>
                  <div
                    style={hueVars(HUES.jadeGreen)}
                    className="flex flex-col items-start gap-1 rounded-2xl border-2 border-(--sticker-line) bg-(--sticker-wash) px-3.5 py-2.5"
                  >
                    <span className="sticker -rotate-2 rounded-full px-2.5 py-px font-nunito text-[10px] font-black tracking-[0.12em] uppercase">
                      {t("conversation.more_natural", "More natural")}
                    </span>
                    <Text variant="body" lang={plan.targetLanguage} className="font-nunito text-lg font-black">
                      {correction.better}
                    </Text>
                    {correction.betterRomanization && <Text variant="caption">{correction.betterRomanization}</Text>}
                    {correction.betterTranslation && <Text variant="caption">{correction.betterTranslation}</Text>}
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
          </motion.div>
        )}

        {report.focus.text && (
          <motion.div
            variants={PART_IN}
            style={hueVars(HUES.goldenOchre)}
            className="flex gap-3 rounded-3xl border-2 border-(--sticker-line) bg-(--sticker-wash) p-4 shadow-[3px_4px_0_0_var(--sticker-line)]"
          >
            <span className="sticker flex h-9 w-9 shrink-0 -rotate-6 items-center justify-center rounded-xl">
              <Sparkles aria-hidden className="h-4.5 w-4.5" strokeWidth={2.5} />
            </span>
            <div>
              <Text variant="title" as="h3" className={SECTION_TITLE}>
                {t("conversation.next_time", "Next time")}
                {report.focus.key && ` · ${scoreLabel(report.focus.key)}`}
              </Text>
              <BilingualText en={report.focus.text} ja={report.focus.textJa} className="text-sm text-sumi" />
            </div>
          </motion.div>
        )}

        <motion.div variants={PART_IN} className="flex flex-wrap items-center gap-3">
          <Link href={`/dashboard/courses/${courseSlug}`} className={buttonVariants()}>
            {t("daily_challenge.back_to_course", "Back to course")}
          </Link>
          <Text variant="small">
            {t("conversation.come_back", "Charles will be back with a new chat tomorrow.")}
          </Text>
          {again}
        </motion.div>
      </motion.section>
    </MotionConfig>
  );
}
