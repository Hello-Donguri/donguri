"use client";

import { useEffect, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { Check, Flame, Share2 } from "lucide-react";
import {
  claimStreakCelebration,
  devCurrentStreak,
  devResetStreakCelebration,
} from "@/lib/actions/streak";
import { useDevMode } from "@/components/dashboard/dev-mode-context";
import { useTranslations } from "@/components/i18n/locale-provider";
import { hueVars } from "@/components/ui/hue";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { streakMessage, streakTier } from "@/lib/streak-messages";

// How long the celebration stays up before it goes by itself (a tap, or
// Escape, closes it sooner).
const DURATION_MS = 3200;
// When the count ticks over from yesterday's to today's.
const FLIP_MS = 650;

// The sparks that fly out of the flame as the count ticks over — fixed
// angles, not random, so render stays pure.
const SPARKS = [0, 45, 90, 135, 180, 225, 270, 315].map((angle, index) => ({
  x: Math.cos((angle * Math.PI) / 180) * (index % 2 ? 62 : 78),
  y: Math.sin((angle * Math.PI) / 180) * (index % 2 ? 62 : 78),
  // Every other spark in gold; the rest in the streak's own colour.
  gold: index % 2 === 1,
}));

// The celebration: a tangerine sticker card that springs in, the flame
// bursting with sparks as the count ticks over from yesterday's to
// today's, this week's seven days with today's popping in, and a bar
// running down until it goes by itself, about three seconds on.
export function StreakCelebrationModal({
  streak,
  courseSlug,
  preview = false,
  onDone,
}: {
  streak: number;
  courseSlug: string;
  // A dev preview: the share picture is drawn at this count, not the real one.
  preview?: boolean;
  onDone: () => void;
}) {
  const t = useTranslations();
  const [count, setCount] = useState(Math.max(streak - 1, 0));
  const [open, setOpen] = useState(true);
  // Touched, hovered or focused: it stays until closed, so there's time
  // to share it.
  const [held, setHeld] = useState(false);
  const share = useShareCard(courseSlug, preview ? streak : null);
  const { title, body } = streakMessage(streak, t);
  // Where today falls in this week's run of seven (7 on each full week).
  const weekDay = ((streak - 1) % 7) + 1;
  const fullWeek = streak % 7 === 0;
  const tier = streakTier(streak);

  useEffect(() => {
    const flip = setTimeout(() => setCount(streak), FLIP_MS);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(flip);
      window.removeEventListener("keydown", onKey);
    };
  }, [streak]);

  useEffect(() => {
    if (held) return;
    const close = setTimeout(() => setOpen(false), DURATION_MS);
    return () => clearTimeout(close);
  }, [held]);

  return createPortal(
    <MotionConfig reducedMotion="user">
      <AnimatePresence onExitComplete={onDone}>
        {open && (
          <motion.div
            key="streak"
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-[60] flex cursor-pointer items-center justify-center bg-sumi/55 p-4"
          >
            <motion.div
              initial={{ scale: 0.6, rotate: -6, y: 40 }}
              animate={{ scale: 1, rotate: -1, y: 0 }}
              exit={{ scale: 0.85, y: 20, opacity: 0 }}
              transition={{ type: "spring", stiffness: 320, damping: 18 }}
              style={hueVars(tier.hue)}
              onClick={(event) => event.stopPropagation()}
              onPointerEnter={() => setHeld(true)}
              onPointerDown={() => setHeld(true)}
              onFocus={() => setHeld(true)}
              className="relative w-full max-w-sm cursor-default overflow-hidden rounded-4xl border-2 border-(--sticker-line-strong) bg-raised px-6 pt-8 pb-6 text-center shadow-[4px_6px_0_0_var(--sticker-line-strong)]"
            >
              {/* The flame, with sparks bursting out as the count ticks. */}
              <div className="relative mx-auto flex h-28 w-28 items-center justify-center">
                {SPARKS.map((spark, index) => (
                  <motion.span
                    key={index}
                    aria-hidden
                    initial={{ x: 0, y: 0, scale: 0, opacity: 0 }}
                    animate={{
                      x: spark.x,
                      y: spark.y,
                      scale: [0, 1.2, 0.6],
                      opacity: [0, 1, 0],
                    }}
                    transition={{
                      duration: 0.75,
                      delay: FLIP_MS / 1000,
                      ease: "easeOut",
                    }}
                    className="absolute h-3 w-3 rounded-full"
                    style={{ backgroundColor: spark.gold ? tier.spark : tier.hue }}
                  />
                ))}
                <motion.span
                  initial={{ scale: 0, rotate: -25 }}
                  animate={{
                    scale: [0, 1, 1, 1.18, 1],
                    rotate: [-25, 4, 0, -6, 0],
                  }}
                  transition={{
                    duration: 1.1,
                    times: [0, 0.35, 0.55, 0.7, 1],
                    delay: 0.1,
                  }}
                  className="sticker flex h-24 w-24 items-center justify-center rounded-full"
                >
                  <motion.span
                    animate={{
                      scaleY: [1, 1.08, 0.96, 1.05, 1],
                      rotate: [0, -3, 3, -2, 0],
                    }}
                    transition={{
                      duration: 1.2,
                      repeat: Infinity,
                      ease: "easeInOut",
                    }}
                    className="flex"
                  >
                    <Flame
                      aria-hidden
                      className="h-12 w-12"
                      fill="currentColor"
                      strokeWidth={1.5}
                    />
                  </motion.span>
                </motion.span>
              </div>

              {/* The count, ticking over from yesterday's. */}
              <div className="mt-3 flex items-end justify-center gap-2">
                <span className="relative inline-flex h-16 min-w-[1ch] justify-center overflow-hidden font-nunito text-6xl leading-none font-black tabular-nums text-(--sticker-ink) dark:text-(--sticker)">
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span
                      key={count}
                      initial={{ y: "100%", opacity: 0 }}
                      animate={{ y: "0%", opacity: 1 }}
                      exit={{ y: "-100%", opacity: 0 }}
                      transition={{
                        type: "spring",
                        stiffness: 420,
                        damping: 22,
                      }}
                      className="block pt-1"
                    >
                      {count}
                    </motion.span>
                  </AnimatePresence>
                </span>
                <span className="pb-2 font-nunito text-lg font-extrabold text-(--sticker-ink) dark:text-(--sticker)">
                  {t("streak_celebration.day_streak", "day streak")}
                </span>
              </div>

              <Text variant="h2" as="p" className="mt-3 font-nunito font-black">
                {title}
              </Text>
              <Text variant="body" tone="muted" className="mt-1 text-pretty">
                {body}
              </Text>

              {/* This week: a dot a day, today's popping in. */}
              <ol aria-hidden className="mt-5 flex justify-center gap-2">
                {Array.from({ length: 7 }, (_, index) => {
                  const today = index === weekDay - 1;
                  const done = index < weekDay;
                  return (
                    <motion.li
                      key={index}
                      initial={today ? { scale: 0 } : false}
                      animate={
                        fullWeek && done
                          ? { scale: [1, 1, 1.25, 1], y: [0, 0, -6, 0] }
                          : { scale: 1 }
                      }
                      transition={
                        fullWeek && done
                          ? {
                              duration: 0.6,
                              delay: FLIP_MS / 1000 + 0.15 + index * 0.06,
                            }
                          : {
                              type: "spring",
                              stiffness: 500,
                              damping: 14,
                              delay: FLIP_MS / 1000,
                            }
                      }
                      className={cn(
                        "flex h-8 w-8 items-center justify-center rounded-full",
                        done
                          ? "sticker"
                          : "border-2 border-dashed border-(--sticker-line) bg-(--sticker-wash)",
                        today && !fullWeek && "ring-4 ring-(--sticker-band)",
                      )}
                    >
                      {done && <Check className="h-4 w-4" strokeWidth={3.5} />}
                    </motion.li>
                  );
                })}
              </ol>

              {/* Share it (a story-sized picture), or carry on. */}
              <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
                <button
                  type="button"
                  onClick={share.share}
                  disabled={!share.ready}
                  className="sticker inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 font-nunito text-sm font-extrabold transition hover:-translate-y-0.5 disabled:opacity-60 disabled:hover:translate-y-0"
                >
                  <Share2 aria-hidden className="h-4 w-4" strokeWidth={2.5} />
                  {share.failed
                    ? t("streak_celebration.share_failed", "Couldn't make the picture")
                    : share.ready
                      ? t("streak_celebration.share", "Share to Instagram")
                      : t("streak_celebration.share_preparing", "Getting it ready…")}
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="inline-flex h-11 items-center justify-center rounded-full border-2 border-(--sticker-line) bg-(--sticker-wash) px-5 font-nunito text-sm font-extrabold text-(--sticker-ink) transition hover:-translate-y-0.5 dark:text-(--sticker)"
                >
                  {t("streak_celebration.keep_going", "Keep going")}
                </button>
              </div>
              {share.note && (
                <Text variant="caption" className="mt-2 text-pretty">
                  {share.note}
                </Text>
              )}

              {/* Time left before it goes by itself — gone once it's held. */}
              {!held && (
                <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-(--sticker-wash)">
                  <motion.div
                    initial={{ width: "100%" }}
                    animate={{ width: "0%" }}
                    transition={{ duration: DURATION_MS / 1000, ease: "linear" }}
                    className="h-full rounded-full bg-(--sticker)"
                  />
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>,
    document.body,
  );
}

// The streak's story-sized picture (app/api/streak-card), fetched as the
// celebration opens so sharing can happen straight from the tap (iOS only
// opens the share sheet from a tap, not after a wait). Shared as a file
// where the browser can — Instagram is in the sheet on phones — otherwise
// saved, to add to a story from the photos.
function useShareCard(courseSlug: string, previewDays: number | null) {
  const t = useTranslations();
  const [file, setFile] = useState<File | null>(null);
  const [failed, setFailed] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const query = new URLSearchParams({ course: courseSlug });
    if (previewDays !== null) query.set("days", String(previewDays));
    fetch(`/api/streak-card?${query}`, { cache: "no-store" })
      .then((response) => {
        // A redirect (to sign in, say) lands on a page, not the picture.
        if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) {
          throw new Error(String(response.status));
        }
        return response.blob();
      })
      .then((blob) => {
        if (active) setFile(new File([blob], "donguri-streak.png", { type: "image/png" }));
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [courseSlug, previewDays]);

  const save = (toSave: File) => {
    const url = URL.createObjectURL(toSave);
    const link = document.createElement("a");
    link.href = url;
    link.download = toSave.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setNote(
      t(
        "streak_celebration.share_saved",
        "Saved! Add it to your Instagram story from your photos.",
      ),
    );
  };

  const share = async () => {
    if (!file) return;
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
      } catch (error) {
        // Closing the share sheet isn't a failure.
        if (!(error instanceof DOMException && error.name === "AbortError")) save(file);
      }
      return;
    }
    save(file);
  };

  return { ready: file !== null, failed, note, share };
}

// Asks once whether the streak has gone up today and not been celebrated
// yet (see claimStreakCelebration), and if so shows it. Only on the course
// page — so it greets the learner back on the dashboard after the activity
// that put the day on the streak, rather than interrupting its results —
// and at most once a day.
export function StreakCelebration({ courseSlug }: { courseSlug: string }) {
  const [streak, setStreak] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    claimStreakCelebration(courseSlug)
      .then((result) => {
        if (active && result) setStreak(result.streak);
      })
      .catch((error) => console.error("Couldn't check the streak:", error));
    return () => {
      active = false;
    };
  }, [courseSlug]);

  if (streak === null) return null;
  return (
    <StreakCelebrationModal
      streak={streak}
      courseSlug={courseSlug}
      onDone={() => setStreak(null)}
    />
  );
}

// Dev mode only: preview the celebration at day 1, day 7 or tomorrow's
// count, and forget that today's was shown so the real one comes up again
// (the streak itself isn't touched).
export function StreakDevTools({ courseSlug }: { courseSlug: string }) {
  const { enabled } = useDevMode();
  const [preview, setPreview] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();
  const [note, setNote] = useState<string | null>(null);

  if (!enabled) return null;

  const button =
    "rounded-full border-2 border-dashed border-kin bg-washi px-3 py-1 text-xs font-bold text-sumi transition hover:bg-washi-soft disabled:opacity-50";

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl border-2 border-dashed border-kin bg-kin/10 px-4 py-3 text-xs">
      <span className="font-bold text-sumi">Streak celebration (dev)</span>
      <button type="button" className={button} onClick={() => setPreview(1)}>
        Day 1
      </button>
      <button type="button" className={button} onClick={() => setPreview(7)}>
        Day 7
      </button>
      {[2, 3, 4, 5, 6, 28, 30, 90, 180, 270, 365].map((day) => (
        <button key={day} type="button" className={button} onClick={() => setPreview(day)}>
          Day {day}
        </button>
      ))}
      <button
        type="button"
        className={button}
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setPreview((await devCurrentStreak(courseSlug)) + 1);
          })
        }
      >
        Streak +1
      </button>
      <button
        type="button"
        className={button}
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            await devResetStreakCelebration(courseSlug);
            setNote(
              "Reset. It'll show again next time the course page loads.",
            );
          })
        }
      >
        Reset today&apos;s celebration
      </button>
      {note && <span className="text-sumi-soft">{note}</span>}
      {preview !== null && (
        <StreakCelebrationModal
          streak={preview}
          courseSlug={courseSlug}
          preview
          onDone={() => setPreview(null)}
        />
      )}
    </div>
  );
}
