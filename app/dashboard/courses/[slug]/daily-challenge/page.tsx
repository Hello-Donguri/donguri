import type { Metadata } from "next";
import Link from "next/link";
import { cacheLife } from "next/cache";
import {
  getCourseHome,
  getCourseTitle,
  getDailyChallenge,
  getDailyChallengeResults,
  hasDailyChallengeCap,
  requireMember,
} from "@/lib/dal";
import { getConversationPage } from "@/lib/conversation";
import { ConversationChallenge } from "@/components/vocab/conversation/conversation-challenge";
import { cn } from "@/lib/utils";
import { DailyChallenge } from "@/components/vocab/daily-challenge-chat";
import { firstNameOf, getChallengeOpener } from "@/lib/daily-challenge-opener";
import { getDailyChallengeReview } from "@/lib/daily-challenge-review";
import { DailyChallengeSummary } from "@/components/vocab/daily-challenge-summary";
import {
  ChallengeBackLink,
  ChallengeLeaveGuardProvider,
} from "@/components/vocab/challenge-leave-guard";
import { getTranslator } from "@/lib/i18n/server";
import { Button } from "@/components/ui/button";
import { getOutfit } from "@/lib/avatar";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ v?: string }>;
};

// While the conversation (version 2) is on trial, admins and testers get
// tabs to switch between it and the original challenge, opening on the
// conversation; everyone else only sees the original. Set to false (or delete the tabs) once it's decided.
const SHOW_VERSION_TABS = true;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  return { title: `Daily challenge — ${await getCourseTitle(slug)}` };
}

// Private cache scope, like loadCourseHome on the course page: the session
// read and "today in UTC" both read the clock, which Cache Components only
// allows inside a cache scope during a (runtime) prerender. A finished
// attempt revalidates this path, which clears it outright, so the next
// target always shows up.
async function loadDailyChallenge(slug: string) {
  "use cache: private";
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });

  const [{ course, level }, challenge, results, profile] = await Promise.all([
    getCourseHome(slug),
    getDailyChallenge(slug),
    getDailyChallengeResults(slug),
    // Members only — guests are sent to sign up, free accounts to the
    // membership page.
    requireMember(),
  ]);
  const outfit = await getOutfit(profile.id);

  return {
    targetLanguage: course.targetLanguage,
    level,
    challenge,
    results,
    outfit,
    firstName: firstNameOf(profile.full_name),
  };
}

// The conversation's data, cached privately like loadDailyChallenge; every
// change to the chat revalidates this path.
async function loadConversation(slug: string) {
  "use cache: private";
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });

  const [{ course }, profile] = await Promise.all([getCourseHome(slug), requireMember()]);
  const data = await getConversationPage(profile.id, course.id);
  return { ...data, unlimited: !hasDailyChallengeCap(profile) };
}

export default async function DailyChallengePage({ params, searchParams }: PageProps) {
  const [{ slug }, { v }, profile] = await Promise.all([params, searchParams, requireMember()]);
  const canTest = SHOW_VERSION_TABS && (profile.role === "admin" || profile.role === "tester");
  // Testers land on the conversation; ?v=1 switches back to the original.
  const version = canTest && v !== "1" ? 2 : 1;
  const tabs = canTest ? <VersionTabs slug={slug} version={version} /> : null;

  if (version === 2) {
    const [data, { t }] = await Promise.all([loadConversation(slug), getTranslator()]);
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
        {tabs}
        <ConversationChallenge
          courseSlug={slug}
          initial={data.conversation}
          preview={data.preview}
          facts={data.facts}
          saved={data.saved}
          unlimited={data.unlimited}
          heading={
            <div className="flex items-center gap-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-matcha-soft text-3xl font-bold leading-none text-matcha-dark shadow-sm">
                話
              </span>
              <div className="flex flex-col gap-0.5">
                <h1 className="text-2xl font-bold text-sumi sm:text-3xl">
                  {t("conversation.title", "Chat with Charles")}
                </h1>
                <p className="text-sm text-sumi-soft">
                  {t("conversation.subtitle", "Today's conversation, built from the words you've learnt.")}
                </p>
              </div>
            </div>
          }
        />
      </div>
    );
  }

  const [
    { targetLanguage, level, challenge, results, outfit, firstName },
    { t },
  ] = await Promise.all([
    loadDailyChallenge(slug),
    getTranslator(),
  ]);

  // Not awaited: the page renders straight away and the opener streams into
  // the chat, which shows Charles typing until it arrives.
  const openerPromise = challenge.target
    ? getChallengeOpener(challenge.target, firstName)
    : null;
  const isDayComplete = challenge.attemptsToday >= challenge.maxAttemptsPerDay;

  return (
    <ChallengeLeaveGuardProvider>
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      {tabs}
      {/* No breadcrumb mid-challenge — just a quiet way back out, the same
          as the review page's. Mid-attempt it asks first, since leaving uses
          the attempt up (see ChallengeBackLink). */}
      <div className="flex justify-start">
        <ChallengeBackLink courseSlug={slug} />
      </div>

      <DailyChallenge
        courseSlug={slug}
        challenge={challenge}
        outfit={outfit}
        openerPromise={openerPromise}
        heading={
          <div className="flex items-center gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-matcha-soft text-3xl font-bold leading-none text-matcha-dark shadow-sm">
              挑
            </span>
            <div className="flex flex-col gap-0.5">
              <h1 className="text-2xl font-bold text-sumi sm:text-3xl">
                {t("daily_challenge.title", "Today's challenge")}
              </h1>
              <p className="text-sm text-sumi-soft">
                {t(
                  "daily_challenge.instructions",
                  "Chat with Charles Duck and use the target naturally in one of your replies.",
                )}
              </p>
            </div>
          </div>
        }
        emptyState={
          isDayComplete ? (
            <DailyChallengeSummary
              courseSlug={slug}
              results={results}
              maxAttemptsPerDay={challenge.maxAttemptsPerDay}
              outfit={outfit}
              reviewPromise={getDailyChallengeReview(results, targetLanguage, level)}
            />
          ) : (
            <div className="flex flex-col items-center gap-4 rounded-3xl border border-card-border bg-washi-soft px-6 py-16 text-center">
              <p className="max-w-sm text-sm text-sumi-soft">
                {t(
                  "daily_challenge.nothing_learnt",
                  "Learn some words first to unlock the daily challenge.",
                )}
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                <Button href={`/dashboard/courses/${slug}/learn`}>
                  {t("daily_challenge.start_learning", "Start learning")}
                </Button>
                <Button variant="secondary" href={`/dashboard/courses/${slug}`}>
                  {t("daily_challenge.back_to_course", "Back to course")}
                </Button>
              </div>
            </div>
          )
        }
      />
    </div>
    </ChallengeLeaveGuardProvider>
  );
}

// Testing only (see SHOW_VERSION_TABS): switch between the original
// challenge and the conversation.
async function VersionTabs({ slug, version }: { slug: string; version: 1 | 2 }) {
  const { t } = await getTranslator();
  const tab = (value: 1 | 2, label: string) => (
    <Link
      href={`/dashboard/courses/${slug}/daily-challenge?v=${value}`}
      aria-current={version === value ? "page" : undefined}
      className={cn(
        "rounded-full px-4 py-1.5 text-sm font-semibold transition",
        version === value ? "bg-sumi text-washi" : "text-sumi-soft hover:bg-sumi/5 hover:text-sumi",
      )}
    >
      {label}
    </Link>
  );
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-dashed border-card-border bg-washi-soft px-3 py-2">
      <span className="text-xs font-semibold uppercase tracking-wide text-sumi-soft">
        {t("conversation.version_label", "Version (testing)")}
      </span>
      <nav className="flex gap-1">
        {tab(1, t("conversation.version_classic", "Classic"))}
        {tab(2, t("conversation.version_new", "Conversation (new)"))}
      </nav>
    </div>
  );
}
