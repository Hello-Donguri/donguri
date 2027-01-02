import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { requireAdminProfile } from "@/lib/dal";
import {
  ANALYTICS_RANGES,
  getAnalytics,
  parseRange,
  type Breakdown,
  type StudyMode,
} from "@/lib/admin-analytics";
import { AnalyticsChart, type ChartSeries } from "@/components/admin/analytics-chart";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { PageTitle, PageSubtitle } from "@/components/ui/page-heading";
import { getTranslator } from "@/lib/i18n/server";
import { cn } from "@/lib/utils";
import { Text } from "@/components/ui/text";

export const metadata: Metadata = {
  title: "Analytics — Donguri",
};

// Courses whose decks start folded away — not the focus for now.
const COLLAPSED_COURSES = new Set(["yue-for-en", "fr-for-en"]);

type PageProps = {
  searchParams: Promise<{ range?: string; staff?: string }>;
};

// How learners use the app, from its own tables: who's active, how long
// they study and on what, sign-ups, each deck's state and use, and the
// words learners find hardest. Admins only.
export default async function AdminAnalyticsPage({ searchParams }: PageProps) {
  await requireAdminProfile();
  const params = await searchParams;
  const range = parseRange(params.range);
  const includeStaff = params.staff === "1";
  const [data, { t, locale }] = await Promise.all([getAnalytics(range, includeStaff), getTranslator()]);

  const number = new Intl.NumberFormat(locale);
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 });
  const share = (part: number, whole: number) => (whole > 0 ? percent.format(part / whole) : "—");
  const min = t("admin_analytics.unit_min", "min");
  const asTime = (minutes: number) =>
    minutes >= 120
      ? t("admin_analytics.hours", "{{n}} h", { n: number.format(Math.round(minutes / 6) / 10) })
      : `${number.format(minutes)} ${min}`;

  const href = (next: { range?: number; staff?: boolean }) => {
    const query = new URLSearchParams();
    const r = next.range ?? range;
    if (r !== 30) query.set("range", String(r));
    if (next.staff ?? includeStaff) query.set("staff", "1");
    const search = query.toString();
    return `/dashboard/admin/analytics${search ? `?${search}` : ""}`;
  };

  const modeLabel = (mode: StudyMode) => {
    switch (mode) {
      case "learn":
        return t("admin_analytics.mode_learn", "Learn");
      case "test":
        return t("admin_analytics.mode_test", "Test");
      case "review":
        return t("admin_analytics.mode_review", "Review");
      case "challenge":
        return t("admin_analytics.mode_challenge", "Daily challenge");
    }
  };
  const modes: { key: StudyMode; className: string }[] = [
    { key: "learn", className: "bg-chart-vocab" },
    { key: "test", className: "bg-chart-grammar" },
    { key: "review", className: "bg-chart-review" },
    { key: "challenge", className: "bg-chart-challenge" },
  ];
  const minuteSeries: ChartSeries[] = modes.map((mode) => ({ ...mode, label: modeLabel(mode.key) }));


  const reasonLabel = (key: string | null) => {
    switch (key) {
      case "friends":
        return t("learning_reason.friends", "Make new friends");
      case "travel":
        return t("learning_reason.travel", "Travel");
      case "work":
        return t("learning_reason.work", "Work and business");
      case "study":
        return t("learning_reason.study", "School or exams");
      case "living_abroad":
        return t("learning_reason.living_abroad", "Living abroad");
      case "culture":
        return t("learning_reason.culture", "Films, music and games");
      case "family":
        return t("learning_reason.family", "Family or a partner");
      case "fun":
        return t("learning_reason.fun", "Just for fun");
      case "other":
        return t("learning_reason.other", "Something else");
      default:
        return t("admin_analytics.not_asked", "Not answered");
    }
  };
  const languageLabel = (key: string | null) => {
    switch (key) {
      case "en":
        return t("native_language.en", "English");
      case "ja":
        return t("native_language.ja", "Japanese (日本語)");
      case "other":
        return t("native_language.other", "Other");
      default:
        return t("admin_analytics.not_asked", "Not answered");
    }
  };
  const levelLabel = (key: string | null) => {
    switch (key) {
      case "beginner":
        return t("courses_page.level_beginner", "Beginner");
      case "intermediate":
        return t("courses_page.level_intermediate", "Intermediate");
      case "advanced":
        return t("courses_page.level_advanced", "Advanced");
      default:
        return t("admin_analytics.not_asked", "Not answered");
    }
  };

  const { today, period, totals } = data;
  const totalModeMinutes = Object.values(data.minutesByMode).reduce((a, b) => a + b, 0);
  const deckCourses = [...new Set(data.decks.map((deck) => deck.courseSlug))];

  return (
    <div className="flex flex-col gap-8">
      <div>
        <Breadcrumbs
          items={[
            { href: "/dashboard", label: t("breadcrumbs.dashboard", "Dashboard") },
            { href: "/dashboard/admin", label: t("admin_hub.title", "Admin") },
            { label: t("admin_analytics.title", "Analytics") },
          ]}
        />
        <PageTitle>{t("admin_analytics.title", "Analytics")}</PageTitle>
        <PageSubtitle>
          {t(
            "admin_analytics.subtitle",
            "How learners use Donguri, from the app's own records. Days are UTC days.",
          )}
        </PageSubtitle>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <nav className="flex rounded-full border border-card-border bg-washi-soft p-1 text-sm" aria-label={t("admin_analytics.range_label", "Time range")}>
            {ANALYTICS_RANGES.map((r) => (
              <Link
                key={r}
                href={href({ range: r })}
                aria-current={r === range ? "page" : undefined}
                className={cn(
                  "rounded-full px-3 py-1 font-medium transition",
                  r === range ? "bg-matcha text-washi" : "text-sumi-soft hover:text-sumi",
                )}
              >
                {t("admin_analytics.range_days", "{{n}} days", { n: r })}
              </Link>
            ))}
          </nav>
          <Link
            href={href({ staff: !includeStaff })}
            className="rounded-full border border-card-border px-3 py-1.5 text-sm text-sumi-soft transition hover:text-sumi"
          >
            {includeStaff
              ? t("admin_analytics.staff_included", "Including admins and testers · Leave them out")
              : t("admin_analytics.staff_excluded", "Admins and testers left out · Include them")}
          </Link>
        </div>
      </div>

      {/* Today */}
      <Section title={t("admin_analytics.today", "Today")}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label={t("admin_analytics.minutes_studied", "Time studied")} value={asTime(today.minutes)} />
          <Stat label={t("admin_analytics.active_learners", "Active learners")} value={number.format(today.activeLearners)} />
          <Stat label={t("admin_analytics.new_accounts", "New accounts")} value={number.format(today.signUps)} />
          <Stat label={t("admin_analytics.reviews_answered", "Reviews answered")} value={number.format(today.reviews)} />
        </div>
      </Section>

      {/* The range */}
      <Section title={t("admin_analytics.last_days", "Last {{n}} days", { n: range })}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat
            label={t("admin_analytics.active_learners", "Active learners")}
            value={number.format(period.activeLearners)}
            note={t("admin_analytics.of_which_guests", "{{n}} without an account", { n: number.format(period.activeGuests) })}
          />
          <Stat
            label={t("admin_analytics.came_back", "Came back")}
            value={share(period.returning, period.activeLearners)}
            note={t("admin_analytics.came_back_note", "{{n}} studied on 2 or more days", { n: number.format(period.returning) })}
          />
          <Stat
            label={t("admin_analytics.minutes_studied", "Time studied")}
            value={asTime(period.minutes)}
            note={t("admin_analytics.per_learner", "{{value}} per active learner", {
              value: period.activeLearners > 0 ? `${number.format(Math.round(period.minutes / period.activeLearners))} ${min}` : "—",
            })}
          />
          <Stat
            label={t("admin_analytics.new_accounts", "New accounts")}
            value={number.format(period.signUps)}
            note={t("admin_analytics.guests_started", "{{n}} tried it as a guest", { n: number.format(period.guests) })}
          />
          <Stat
            label={t("admin_analytics.reviews_answered", "Reviews answered")}
            value={number.format(period.reviews)}
            note={t("admin_analytics.accuracy", "{{value}} right", {
              value: period.reviewAccuracy === null ? "—" : percent.format(period.reviewAccuracy),
            })}
          />
          <Stat label={t("admin_analytics.words_started", "Words started")} value={number.format(period.wordsStarted)} />
          <Stat label={t("admin_analytics.challenges_done", "Daily challenges done")} value={number.format(period.challenges)} />
          <Stat
            label={t("admin_analytics.xp_earned", "XP earned")}
            value={number.format(period.xp)}
            note={t("admin_analytics.badges_awarded", "{{n}} badges awarded", { n: number.format(period.badges) })}
          />
        </div>
      </Section>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="lg:col-span-2">
          <AnalyticsChart
            title={t("admin_analytics.chart_minutes", "Time studied each day")}
            total={asTime(period.minutes)}
            unit={min}
            series={minuteSeries}
            points={data.daily.map((point) => ({ day: point.day, values: point.minutes }))}
          />
        </div>
        <AnalyticsChart
          title={t("admin_analytics.chart_active", "Active learners each day")}
          total={number.format(period.activeLearners)}
          series={[{ key: "active", label: t("admin_analytics.active_learners", "Active learners"), className: "bg-matcha" }]}
          points={data.daily.map((point) => ({ day: point.day, values: { active: point.activeLearners } }))}
        />
        <AnalyticsChart
          title={t("admin_analytics.chart_signups", "Sign-ups each day")}
          total={number.format(period.signUps + period.guests)}
          series={[
            { key: "accounts", label: t("admin_analytics.new_accounts", "New accounts"), className: "bg-chart-vocab" },
            { key: "guests", label: t("admin_analytics.guests", "Guests"), className: "bg-chart-grammar" },
          ]}
          points={data.daily.map((point) => ({
            day: point.day,
            values: { accounts: point.signUps, guests: point.guests },
          }))}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Where the time goes */}
        <Card title={t("admin_analytics.time_by_activity", "Where the time goes")}>
          <BarList
            rows={modes.map((mode) => ({
              label: modeLabel(mode.key),
              value: data.minutesByMode[mode.key],
              display: `${asTime(data.minutesByMode[mode.key])} · ${share(data.minutesByMode[mode.key], totalModeMinutes)}`,
              className: mode.className,
            }))}
          />
        </Card>

        {/* Stickiness and accounts */}
        <Card title={t("admin_analytics.audience", "Audience")}>
          <dl className="grid grid-cols-3 gap-3 text-center">
            <Mini label={t("admin_analytics.dau", "Today")} value={number.format(data.dau)} />
            <Mini label={t("admin_analytics.wau", "Last 7 days")} value={number.format(data.wau)} />
            <Mini label={t("admin_analytics.mau", "Last 30 days")} value={number.format(data.mau)} />
          </dl>
          <Text variant="caption" className="mt-2">
            {t(
              "admin_analytics.stickiness",
              "Active learners. {{value}} of this month's learners studied today.",
              { value: share(data.dau, data.mau) },
            )}
          </Text>
          <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-card-border pt-4 text-center sm:grid-cols-4">
            <Mini label={t("admin_analytics.accounts", "Accounts")} value={number.format(totals.accounts)} />
            <Mini
              label={t("admin_analytics.members", "Members")}
              value={number.format(totals.members)}
              note={t("admin_analytics.trialing", "{{n}} on a trial", { n: number.format(totals.trialing) })}
            />
            <Mini label={t("admin_analytics.guests", "Guests")} value={number.format(totals.guests)} />
            <Mini label={t("admin_analytics.staff", "Admins and testers")} value={number.format(totals.staff)} />
          </dl>
        </Card>
      </div>

      {/* Courses */}
      <Section title={t("admin_analytics.courses", "Courses")}>
        <Table
          head={[
            t("admin_analytics.col_course", "Course"),
            t("admin_analytics.col_enrolled", "Enrolled"),
            t("admin_analytics.col_active_range", "Active in range"),
            t("admin_analytics.col_left", "Left"),
          ]}
        >
          {data.courses.map((course) => (
            <tr key={course.slug} className="border-t border-card-border">
              <td className="py-2 pr-3">
                <Link href={`/dashboard/admin/courses/${course.slug}`} className="font-medium text-sumi hover:underline">
                  {course.title}
                </Link>
              </td>
              <Num>{number.format(course.enrolled)}</Num>
              <Num>
                {number.format(course.activeLearners)}
                <span className="ml-1 text-xs text-sumi-soft">{share(course.activeLearners, course.enrolled)}</span>
              </Num>
              <Num>{number.format(course.left)}</Num>
            </tr>
          ))}
        </Table>
      </Section>

      {/* Decks */}
      <Section title={t("admin_analytics.live_decks", "Live decks")}>
        {deckCourses.length === 0 && (
          <Empty>{t("admin_analytics.no_live_decks", "No decks are live yet.")}</Empty>
        )}
        {deckCourses.map((slug) => {
          const decks = data.decks.filter((deck) => deck.courseSlug === slug);
          return (
            <details key={slug} open={!COLLAPSED_COURSES.has(slug)} className="group mt-3 first:mt-0">
              <summary className="mb-2 flex cursor-pointer list-none items-center gap-2 font-semibold text-sumi [&::-webkit-details-marker]:hidden">
                <ChevronRight className="h-4 w-4 text-sumi-soft transition group-open:rotate-90" aria-hidden="true" />
                {decks[0].courseTitle}
                <span className="text-sm font-normal text-sumi-soft">
                  {t("admin_analytics.deck_count", "{{n}} decks", { n: number.format(decks.length) })}
                </span>
              </summary>
              <Table
                head={[
                  t("admin_analytics.col_deck", "Deck"),
                  t("admin_analytics.col_words", "Words"),
                  t("admin_analytics.col_recorded", "Recorded"),
                  t("admin_analytics.col_learners_on", "Learners using it"),
                  t("admin_analytics.col_studied", "Studied in range"),
                  t("admin_analytics.col_time", "Time in range"),
                  t("admin_analytics.col_words_started", "Words started"),
                ]}
              >
                {decks.map((deck) => (
                  <tr key={deck.id} className="border-t border-card-border">
                    <td className="py-2 pr-3">
                      <Link
                        href={`/dashboard/admin/courses/${deck.courseSlug}/categories/${deck.id}`}
                        className="font-medium text-sumi hover:underline"
                      >
                        {deck.title}
                      </Link>
                    </td>
                    <Num>{number.format(deck.words)}</Num>
                    <Num>{share(deck.recorded, deck.words)}</Num>
                    <Num>{number.format(deck.learnersOn)}</Num>
                    <Num>{number.format(deck.learnersStudied)}</Num>
                    <Num>{deck.minutes > 0 ? asTime(deck.minutes) : "—"}</Num>
                    <Num>{number.format(deck.wordsStarted)}</Num>
                  </tr>
                ))}
              </Table>
            </details>
          );
        })}
      </Section>

      <div className="grid gap-8 lg:grid-cols-2">
        {/* Most active learners */}
        <Section title={t("admin_analytics.top_learners", "Most active learners")}>
          {data.topLearners.length === 0 ? (
            <Empty>{t("admin_analytics.nobody_studied", "Nobody has studied in this range yet.")}</Empty>
          ) : (
            <Table
              head={[
                t("admin_analytics.col_learner", "Learner"),
                t("admin_analytics.col_time", "Time in range"),
                t("admin_analytics.col_days", "Days"),
                t("admin_analytics.col_xp", "XP"),
              ]}
            >
              {data.topLearners.map((learner) => (
                <tr key={learner.id} className="border-t border-card-border">
                  <td className="max-w-48 truncate py-2 pr-3 text-sumi">
                    {learner.isGuest ? (
                      <span className="text-sumi-soft">{t("admin_analytics.a_guest", "A guest")}</span>
                    ) : (
                      learner.name
                    )}
                  </td>
                  <Num>{asTime(learner.minutes)}</Num>
                  <Num>{number.format(learner.activeDays)}</Num>
                  <Num>{number.format(learner.xp)}</Num>
                </tr>
              ))}
            </Table>
          )}
        </Section>

        {/* Hardest words */}
        <Section title={t("admin_analytics.hard_words", "Hardest words in review")}>
          {data.hardWords.length === 0 ? (
            <Empty>
              {t("admin_analytics.no_hard_words", "No word has been reviewed 5 times in this range yet.")}
            </Empty>
          ) : (
            <Table
              head={[
                t("admin_analytics.col_word", "Word"),
                t("admin_analytics.col_deck", "Deck"),
                t("admin_analytics.col_answers", "Answers"),
                t("admin_analytics.col_right", "Right"),
              ]}
            >
              {data.hardWords.map((word) => (
                <tr key={word.id} className="border-t border-card-border">
                  <td className="py-2 pr-3">
                    <span className="font-medium text-sumi">{word.term}</span>
                    <span className="ml-2 text-xs text-sumi-soft">{word.translation}</span>
                  </td>
                  <td className="max-w-32 truncate py-2 pr-3 text-sumi-soft">{word.deckTitle}</td>
                  <Num>{number.format(word.answers)}</Num>
                  <Num>{percent.format(word.accuracy)}</Num>
                </tr>
              ))}
            </Table>
          )}
        </Section>
      </div>

      {/* Daily challenge targets */}
      <Section title={t("admin_analytics.challenge_words", "Daily challenge words that rarely get used")}>
        {data.challengeWords.length === 0 ? (
          <Empty>
            {t("admin_analytics.no_challenge_words", "No word has been a daily challenge target twice in this range yet.")}
          </Empty>
        ) : (
          <Table
            head={[
              t("admin_analytics.col_word", "Word"),
              t("admin_analytics.col_targeted", "Set"),
              t("admin_analytics.col_used", "Used"),
              t("admin_analytics.col_used_well", "Used well"),
              t("admin_analytics.col_skipped", "Skipped"),
              t("admin_analytics.col_avg_score", "Avg score"),
            ]}
          >
            {data.challengeWords.map((word) => (
              <tr key={word.term} className="border-t border-card-border">
                <td className="py-2 pr-3">
                  <span className="font-medium text-sumi">{word.term}</span>
                  {word.translation && <span className="ml-2 text-xs text-sumi-soft">{word.translation}</span>}
                </td>
                <Num>{number.format(word.targeted)}</Num>
                <Num>{percent.format(word.used / word.targeted)}</Num>
                <Num>{number.format(word.usedWell)}</Num>
                <Num>{number.format(word.skipped)}</Num>
                <Num>{word.averageScore === null ? "—" : word.averageScore.toFixed(1)}</Num>
              </tr>
            ))}
          </Table>
        )}
      </Section>

      {/* Who's learning */}
      <Section title={t("admin_analytics.who", "Who's learning")}>
        <div className="grid gap-4 lg:grid-cols-3">
          <Card title={t("admin_analytics.reasons", "Why they're learning")}>
            {breakdown(data.reasons, reasonLabel)}
          </Card>
          <Card title={t("admin_analytics.native_languages", "Native language")}>
            {breakdown(data.nativeLanguages, languageLabel)}
          </Card>
          <Card title={t("admin_analytics.levels", "Level chosen on enrolling")}>
            {breakdown(data.levels, levelLabel)}
          </Card>
        </div>
      </Section>
    </div>
  );

  function breakdown(rows: Breakdown, label: (key: string | null) => string) {
    const total = rows.reduce((sum, row) => sum + row.count, 0);
    if (total === 0) return <Empty>{t("admin_analytics.no_data", "Nothing yet.")}</Empty>;
    return (
      <BarList
        rows={rows.map((row) => ({
          label: label(row.key),
          value: row.count,
          display: `${number.format(row.count)} · ${share(row.count, total)}`,
          className: "bg-matcha",
        }))}
      />
    );
  }
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <Text variant="section" className="mb-3">{title}</Text>
      {children}
    </section>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-card-border bg-washi-soft p-4 sm:p-5">
      <Text variant="title" className="mb-3">{title}</Text>
      {children}
    </section>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-2xl border border-card-border bg-washi-soft p-4">
      <Text variant="small">{label}</Text>
      <Text variant="lead" tone="default" className="mt-1 text-2xl font-extrabold tabular-nums">{value}</Text>
      {note && <Text variant="caption" className="mt-1">{note}</Text>}
    </div>
  );
}

function Mini({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div>
      <dd className="text-xl font-bold tabular-nums text-sumi">{value}</dd>
      <dt className="text-xs text-sumi-soft">{label}</dt>
      {note && <Text variant="micro">{note}</Text>}
    </div>
  );
}

// Horizontal bars, each against the largest — for "how much of each".
function BarList({ rows }: { rows: { label: string; value: number; display: string; className: string }[] }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  return (
    <ul className="flex flex-col gap-2.5">
      {rows.map((row) => (
        <li key={row.label}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="text-sumi">{row.label}</span>
            <span className="shrink-0 tabular-nums text-sumi-soft">{row.display}</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-sumi/5">
            {row.value > 0 && (
              <div className={cn("h-full rounded-full", row.className)} style={{ width: `${(row.value / max) * 100}%` }} />
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-card-border bg-washi-soft px-4">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-sumi-soft">
            {head.map((label, index) => (
              <th key={label} className={cn("py-2 pr-3 font-medium whitespace-nowrap", index > 0 && "text-right")}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function Num({ children }: { children: ReactNode }) {
  return <td className="py-2 pr-3 text-right tabular-nums text-sumi">{children}</td>;
}

function Empty({ children }: { children: ReactNode }) {
  return <Text variant="small" className="rounded-2xl border border-dashed border-card-border p-4">{children}</Text>;
}
