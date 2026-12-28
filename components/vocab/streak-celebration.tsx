"use client";

import { useEffect, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { Check, Flame } from "lucide-react";
import {
  claimStreakCelebration,
  devCurrentStreak,
  devResetStreakCelebration,
} from "@/lib/actions/streak";
import { useDevMode } from "@/components/dashboard/dev-mode-context";
import { useTranslations } from "@/components/i18n/locale-provider";
import { HUES, hueVars } from "@/components/ui/hue";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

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

// The streak's colour, by how long it's run: tangerine for the first week,
// then a new colour as it reaches a week, four weeks, three months, six
// months — and gold for a year or more, the most special of all.
const STREAK_TIERS = [
  { from: 365, hue: HUES.goldenOchre, spark: HUES.tangerine },
  { from: 180, hue: HUES.jadeGreen, spark: HUES.goldenOchre },
  { from: 90, hue: HUES.oceanBlue, spark: HUES.goldenOchre },
  { from: 28, hue: HUES.lavender, spark: HUES.goldenOchre },
  { from: 7, hue: HUES.raspberry, spark: HUES.goldenOchre },
  { from: 0, hue: HUES.tangerine, spark: HUES.goldenOchre },
] as const;

function streakTier(streak: number) {
  return STREAK_TIERS.find((tier) => streak >= tier.from)!;
}

type Translate = ReturnType<typeof useTranslations>;

// What to say: day one starts it, a week is a big deal (and every week
// after), and so are four weeks, a month, three, six and nine months and a
// year; any other day keeps it going.
function streakMessage(
  streak: number,
  t: Translate,
): { title: string; body: string } {
  if (streak === 1) {
    return {
      title: t("streak_celebration.first_title", "Your streak has started!"),
      body: t(
        "streak_celebration.first_body",
        "Day one done, come back tomorrow to make it two.",
      ),
    };
  }
  // The first week, day by day, counting down to a full week.
  const firstWeek: Record<number, { title: string; body: string }> = {
    2: {
      title: t("streak_celebration.day2_title", "Two days in a row!"),
      body: t("streak_celebration.day2_body", "You're on your way. Five more days to a full week streak!"),
    },
    3: {
      title: t("streak_celebration.day3_title", "Three days in a row!"),
      body: t("streak_celebration.day3_body", "Nearly halfway to a week. Keep it going!"),
    },
    4: {
      title: t("streak_celebration.day4_title", "Four days in a row!"),
      body: t("streak_celebration.day4_body", "Over halfway to a week streak. Don't stop now!"),
    },
    5: {
      title: t("streak_celebration.day5_title", "Five days in a row!"),
      body: t("streak_celebration.day5_body", "Just two more days to a full week. You've got this!"),
    },
    6: {
      title: t("streak_celebration.day6_title", "Six days in a row!"),
      body: t("streak_celebration.day6_body", "One more day and you'll have a whole week. See you tomorrow!"),
    },
  };
  if (firstWeek[streak]) return firstWeek[streak];
  if (streak === 7) {
    return {
      title: t("streak_celebration.week_title", "One whole week!"),
      body: t(
        "streak_celebration.week_body",
        "Well done for learning every day for a week. Keep going!",
      ),
    };
  }
  if (streak === 28) {
    return {
      title: t("streak_celebration.four_weeks_title", "Four weeks strong!"),
      body: t(
        "streak_celebration.four_weeks_body",
        "Four weeks of learning every day. It's a real habit now, keep going!",
      ),
    };
  }
  if (streak === 90) {
    return {
      title: t("streak_celebration.three_months_title", "Three months!"),
      body: t(
        "streak_celebration.three_months_body",
        "90 days in a row. Think how far you've come since day one!",
      ),
    };
  }
  if (streak === 180) {
    return {
      title: t("streak_celebration.six_months_title", "Half a year!"),
      body: t(
        "streak_celebration.six_months_body",
        "Six months of learning every single day. Incredible dedication!",
      ),
    };
  }
  if (streak === 270) {
    return {
      title: t("streak_celebration.nine_months_title", "Nine months!"),
      body: t(
        "streak_celebration.nine_months_body",
        "270 days in a row. A whole year is in sight!",
      ),
    };
  }
  if (streak === 365) {
    return {
      title: t("streak_celebration.year_title", "One whole year!"),
      body: t(
        "streak_celebration.year_body",
        "365 days of learning in a row. You're a Donguri legend, thank you for learning with us!",
      ),
    };
  }
  if (streak === 30) {
    return {
      title: t("streak_celebration.month_title", "A whole month!"),
      body: t(
        "streak_celebration.month_body",
        "30 days of learning in a row. Amazing work, keep it up!",
      ),
    };
  }
  if (streak % 7 === 0) {
    return {
      title: t("streak_celebration.weeks_title", "{{count}} weeks in a row!", {
        count: streak / 7,
      }),
      body: t(
        "streak_celebration.weeks_body",
        "That's real dedication, keep it going!",
      ),
    };
  }
  return {
    title: t("streak_celebration.days_title", "{{count}} days in a row!", {
      count: streak,
    }),
    body: t("streak_celebration.days_body", "Keep it going, see you tomorrow!"),
  };
}

// The celebration: a tangerine sticker card that springs in, the flame
// bursting with sparks as the count ticks over from yesterday's to
// today's, this week's seven days with today's popping in, and a bar
// running down until it goes by itself, about three seconds on.
export function StreakCelebrationModal({
  streak,
  onDone,
}: {
  streak: number;
  onDone: () => void;
}) {
  const t = useTranslations();
  const [count, setCount] = useState(Math.max(streak - 1, 0));
  const [open, setOpen] = useState(true);
  const { title, body } = streakMessage(streak, t);
  // Where today falls in this week's run of seven (7 on each full week).
  const weekDay = ((streak - 1) % 7) + 1;
  const fullWeek = streak % 7 === 0;
  const tier = streakTier(streak);

  useEffect(() => {
    const flip = setTimeout(() => setCount(streak), FLIP_MS);
    const close = setTimeout(() => setOpen(false), DURATION_MS);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" || event.key === "Enter") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(flip);
      clearTimeout(close);
      window.removeEventListener("keydown", onKey);
    };
  }, [streak]);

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
              className="relative w-full max-w-sm overflow-hidden rounded-4xl border-2 border-(--sticker-line-strong) bg-raised px-6 pt-8 pb-6 text-center shadow-[4px_6px_0_0_var(--sticker-line-strong)]"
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

              {/* Time left before it goes by itself. */}
              <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-(--sticker-wash)">
                <motion.div
                  initial={{ width: "100%" }}
                  animate={{ width: "0%" }}
                  transition={{ duration: DURATION_MS / 1000, ease: "linear" }}
                  className="h-full rounded-full bg-(--sticker)"
                />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>,
    document.body,
  );
}

// Asks once whether the streak has gone up today and not been celebrated
// yet (see claimStreakCelebration), and if so shows it. On the course page
// and each activity's finished screen — learn, test, review and the daily
// challenge's report — so it comes up right after the activity that put the
// day on the streak, and at most once a day wherever it's asked. `ready`
// holds the check back until the activity's answers have saved.
export function StreakCelebration({
  courseSlug,
  ready = true,
}: {
  courseSlug: string;
  ready?: boolean;
}) {
  const [streak, setStreak] = useState<number | null>(null);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    claimStreakCelebration(courseSlug)
      .then((result) => {
        if (active && result) setStreak(result.streak);
      })
      .catch((error) => console.error("Couldn't check the streak:", error));
    return () => {
      active = false;
    };
  }, [courseSlug, ready]);

  if (streak === null) return null;
  return (
    <StreakCelebrationModal streak={streak} onDone={() => setStreak(null)} />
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
              "Reset. It'll show again on the next page or finished activity.",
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
          onDone={() => setPreview(null)}
        />
      )}
    </div>
  );
}
