import { Suspense } from "react";
import { cacheLife } from "next/cache";
import { Logo } from "@/components/logo";
import { HeaderActions } from "@/components/dashboard/header-actions";
import { DevModeProvider } from "@/components/dashboard/dev-mode-context";
import { ReviewDueNotifier } from "@/components/vocab/review-due-notifier";
import { Toaster } from "@/components/ui/toast";
import { GuestBanner } from "@/components/access/guest-banner";
import { SpellingPreferencePrompt } from "@/components/settings/spelling-preference-field";
import { getCourseStreaks, getLearningAllowance, getProfile, getTotalStudySeconds, requireProfile } from "@/lib/dal";
import { connection } from "next/server";
import { getOutfit } from "@/lib/avatar";
import { LevelsProvider } from "@/components/levels/levels-provider";
import { DEFAULT_COURSE_HREF } from "@/lib/default-course";
import { isSubscribed } from "@/lib/billing-status";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <LevelsProvider>
    <DevModeProvider>
      <div className="min-h-screen bg-washi">
        <header className="relative z-50 border-b border-header-border bg-header">
          <div className="mx-auto flex max-w-360 items-center justify-between px-4 py-3 sm:px-6 sm:py-4">
            <Suspense fallback={<Logo wordmarkClassName="sr-only md:not-sr-only" />}>
              <DashboardLogo />
            </Suspense>
            {/* The session reads live behind their own boundary so they don't
                hold up the page below — on a full page load the page's data
                streams in parallel with the header's instead of after it. */}
            <Suspense fallback={<div className="h-10" />}>
              <DashboardHeaderActions />
            </Suspense>
          </div>
        </header>
        <Suspense fallback={null}>
          <DashboardGuestBanner />
        </Suspense>
        <main className="mx-auto max-w-360 px-4 py-6 sm:px-6 sm:py-10">{children}</main>
        <Suspense fallback={null}>
          <DashboardSpellingPrompt />
        </Suspense>
        <ReviewDueNotifier />
        <Toaster />
      </div>
    </DevModeProvider>
    </LevelsProvider>
  );
}

// Private cache scope, like loadCourseHome on the course page: the session
// read inside Supabase's getSession() checks token expiry against
// `Date.now()`, which Cache Components only allows inside a cache scope
// during a (runtime) prerender. XP-awarding actions revalidate the
// "/dashboard" layout, which clears this outright.
async function loadHeader() {
  "use cache: private";
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });

  const profile = await requireProfile();
  const [streaks, studySeconds, outfit] = await Promise.all([
    getCourseStreaks(),
    // Signed-up learners only — guests don't see their time.
    profile.is_guest ? null : getTotalStudySeconds(profile.id),
    getOutfit(profile.id),
  ]);

  return {
    profile: {
      fullName: profile.full_name,
      email: profile.email,
      role: profile.role,
      isGuest: profile.is_guest,
    },
    isPro: isSubscribed(profile.subscription),
    outfit,
    streaks,
    xp: profile.xp,
    studySeconds,
  };
}

// Signed up: back to English for Japanese speakers. Guests: the home page.
async function DashboardLogo() {
  const { profile, isPro } = await loadHeader();

  return (
    <Logo
      href={profile.isGuest ? "/" : DEFAULT_COURSE_HREF}
      wordmarkClassName="sr-only md:not-sr-only"
      pro={isPro}
      admin={profile.role === "admin"}
    />
  );
}

async function DashboardHeaderActions() {
  const { profile, outfit, streaks, xp, studySeconds } = await loadHeader();

  return (
    <HeaderActions
      studySeconds={studySeconds}
      profile={profile}
      outfit={outfit}
      streaks={streaks}
      xp={xp}
    />
  );
}

// Everyone who signed up before they were asked UK or US spelling is
// asked once, on whichever dashboard page they open next (see
// SpellingPreferencePrompt). Guests aren't: they're asked on the sign-up
// form, with their username. Read fresh, like the guest banner, so it's
// gone as soon as they've answered.
async function DashboardSpellingPrompt() {
  await connection();
  const profile = await getProfile();
  if (!profile || profile.is_guest || profile.spelling_preference) return null;
  return <SpellingPreferencePrompt />;
}

// Guests (see lib/access.ts) are reminded on every page that their progress
// only lasts until they sign up. Read fresh, not from loadHeader's cache —
// learning a word doesn't revalidate anything, and the "nearly out" warning
// has to show as soon as they're down to their last free item.
async function DashboardGuestBanner() {
  // Request time: the session read checks token expiry against Date.now().
  await connection();
  const profile = await getProfile();
  if (!profile?.is_guest) return null;
  const allowance = await getLearningAllowance();
  return <GuestBanner itemsUsed={allowance.used.vocab + allowance.used.grammar} />;
}
