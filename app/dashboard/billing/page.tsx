import type { Metadata } from "next";
import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  CreditCard,
  Languages,
  MessageCircle,
  Repeat2,
  Sparkles,
} from "lucide-react";
import { cacheLife } from "next/cache";
import { requireRegisteredProfile } from "@/lib/dal";
import { getMembershipDisplayPrice } from "@/lib/billing";
import { openBillingPortal, startCheckout } from "@/lib/actions/billing";
import { getTranslator } from "@/lib/i18n/server";
import { PageTitle, PageSubtitle } from "@/components/ui/page-heading";
import { BillingActionButton } from "@/components/billing/billing-action-button";
import DonguriMascot from "@/components/icons/DonguriMascot";
import { HUES, hueVars } from "@/components/ui/hue";
import { ProBadge } from "@/components/ui/pro-badge";
import { WelcomeConfetti } from "@/components/billing/welcome-confetti";
import { cn } from "@/lib/utils";
import { Text } from "@/components/ui/text";

export const metadata: Metadata = {
  title: "Membership — Donguri",
};

type PageProps = {
  searchParams: Promise<{ checkout?: string }>;
};

// Private cache scope, like loadCourseHome on the course page: the session
// read checks token expiry against `Date.now()`, which Cache Components only
// allows inside a cache scope during a (runtime) prerender. Arriving back
// from Checkout or the Customer Portal is a full page load, so this never
// serves a stale subscription after a change made on Stripe.
async function loadBilling() {
  "use cache: private";
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });

  const [profile, price] = await Promise.all([
    requireRegisteredProfile(),
    getMembershipDisplayPrice(),
  ]);
  return { profile, price };
}

// Where free accounts come to become members (see lib/access.ts — the
// learn page's limit screen and the locked daily challenge link here), and
// where members manage billing. Reachable without a subscription, like
// profile and settings; guests are sent to sign up first.
export default async function BillingPage({ searchParams }: PageProps) {
  const [{ profile, price }, { t, locale }] = await Promise.all([
    loadBilling(),
    getTranslator(),
  ]);

  const subscription = profile.subscription;
  const status = subscription?.status ?? null;
  const priceLabel = `${new Intl.NumberFormat(locale, {
    style: "currency",
    currency: price.currency.toUpperCase(),
  }).format(
    price.amount,
  )}/${price.interval === "month" ? t("billing.per_month", "month") : price.interval}`;
  const formatDate = (date: Date | null) =>
    date
      ? new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(date)
      : "";
  // Had a membership before (now ended) — welcomed back rather than
  // pitched to.
  const returning = Boolean(subscription?.status);

  // Each in its own sticker hue, like the home page's feature cards.
  const features = [
    {
      icon: BookOpen,
      hue: HUES.oceanBlue,
      title: t("billing.feature_courses", "Every course, deck and lesson"),
    },
    {
      icon: MessageCircle,
      hue: HUES.jadeGreen,
      title: t(
        "billing.feature_challenge",
        "Daily chat challenges with Charles Duck",
      ),
    },
    {
      icon: Languages,
      hue: HUES.raspberry,
      title: t(
        "billing.feature_feedback",
        "Feedback on your English in Japanese and English",
      ),
    },
    {
      icon: Repeat2,
      hue: HUES.goldenOchre,
      title: t(
        "billing.feature_reviews",
        "Spaced-repetition reviews so words stick",
      ),
    },
  ];

  const pastDue = status === "past_due";

  return (
    <div className="flex flex-col gap-8">
      {profile.hasAccess && !subscription && (
        <div>
          <PageTitle>{t("billing.heading", "Membership")}</PageTitle>
          <PageSubtitle>
            {t(
              "billing.subtitle",
              "Your Donguri membership, payment details and invoices.",
            )}
          </PageSubtitle>
        </div>
      )}

      <Suspense fallback={null}>
        <CheckoutNotice
          searchParams={searchParams}
          hasAccess={profile.hasAccess}
          isTrial={status === "trialing"}
        />
      </Suspense>

      {profile.hasAccess && subscription ? (
        <section
          style={hueVars(pastDue ? HUES.raspberry : HUES.jadeGreen)}
          className="w-full max-w-4xl overflow-hidden rounded-4xl border-2 border-(--sticker-line) bg-raised shadow-[4px_6px_0_0_var(--sticker-line)]"
        >
          {/* The band: Donguri with a big PRO sticker, the plan and its state. */}
          <div className="relative border-b-2 border-(--sticker-line) bg-(--sticker-wash) px-6 py-8 sm:px-10">
            <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-7">
              <span
                style={hueVars(HUES.goldenOchre)}
                className="relative flex h-24 w-24 shrink-0 -rotate-6 items-center justify-center rounded-3xl border-2 border-(--sticker-line) bg-(--sticker-wash) p-3 shadow-[3px_4px_0_0_var(--sticker-line)] sm:h-28 sm:w-28"
              >
                <DonguriMascot
                  className="profile-bob h-full w-auto"
                  aria-hidden
                />
                <ProBadge
                  size="lg"
                  className="absolute -top-3 -right-4 rotate-12"
                />
              </span>

              <div className="flex min-w-0 flex-col items-start gap-2">
                <span className="sticker -rotate-2 rounded-full px-3 py-0.5 font-nunito text-xs font-black tracking-[0.14em] uppercase">
                  {t("billing.plan_name", "Donguri Membership")}
                </span>
                <PageTitle className="font-nunito font-black text-balance">
                  {pastDue
                    ? t("billing.pro_title_past_due", "Keep your Pro going")
                    : status === "trialing"
                      ? t("billing.pro_title_trial", "You're trying Donguri Pro")
                      : t("billing.pro_title", "You're a Donguri Pro")}
                </PageTitle>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-nunito text-base font-extrabold text-(--sticker-ink) dark:text-(--sticker)">
                    {priceLabel}
                  </span>
                  <StatusBadge
                    status={status}
                    cancelling={subscription.cancelAtPeriodEnd}
                    t={t}
                  />
                </div>
              </div>
            </div>

            {/* Charles peeks up from the bottom corner of the band. */}
            <Image
              src="/images/charles-profile.svg"
              alt=""
              width={1254}
              height={1254}
              className="absolute right-6 -bottom-0.5 hidden h-24 w-auto -scale-x-100 md:block"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[1fr_20rem]">
            {/* What the membership unlocks, each ticked off. */}
            <div className="flex flex-col gap-4 px-6 py-7 sm:px-10">
              <Text variant="h3" as="h2" className="font-nunito font-black">
                {t("billing.unlocked_heading", "Everything's unlocked")}
              </Text>
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {features.map((feature, index) => (
                  <li
                    key={feature.title}
                    style={hueVars(feature.hue)}
                    className="relative flex items-center gap-3 rounded-2xl border-2 border-(--sticker-line) bg-(--sticker-wash) p-3.5 font-nunito text-sm leading-tight font-extrabold text-sumi"
                  >
                    <span
                      className={cn(
                        "sticker flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                        index % 2 ? "rotate-6" : "-rotate-6",
                      )}
                    >
                      <feature.icon
                        aria-hidden
                        className="h-5 w-5"
                        strokeWidth={2.5}
                      />
                    </span>
                    <span className="flex-1">{feature.title}</span>
                    <span
                      style={hueVars(HUES.jadeGreen)}
                      className="sticker flex h-6 w-6 shrink-0 rotate-6 items-center justify-center rounded-full shadow-none"
                    >
                      <Check
                        aria-hidden
                        className="h-3.5 w-3.5"
                        strokeWidth={3.5}
                      />
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {/* The plan: when it renews (or ends), and Stripe's portal. */}
            <div className="flex flex-col gap-4 border-t-2 border-dashed border-(--sticker-line) px-6 py-7 sm:px-10 lg:border-t-0 lg:border-l-2 lg:px-7">
              <Text variant="h3" as="h2" className="font-nunito font-black">
                {t("billing.your_plan", "Your plan")}
              </Text>
              <div className="flex items-start gap-3 rounded-2xl border-2 border-(--sticker-line) bg-(--sticker-wash) px-4 py-3.5 text-sm text-sumi">
                <span className="sticker flex h-8 w-8 shrink-0 -rotate-6 items-center justify-center rounded-lg">
                  <CalendarDays
                    aria-hidden
                    className="h-4 w-4"
                    strokeWidth={2.5}
                  />
                </span>
                <Text variant="small" tone="inherit" className="self-center">
                  {status === "trialing"
                    ? subscription.cancelAtPeriodEnd
                      ? t(
                          "billing.trial_cancelling",
                          "Your free trial ends on {{date}} and won't renew. You won't be charged.",
                          {
                            date: formatDate(subscription.trialEnd),
                          },
                        )
                      : t(
                          "billing.trial_active",
                          "Your free trial ends on {{date}}. After that you'll be charged {{price}} unless you cancel before then.",
                          {
                            date: formatDate(subscription.trialEnd),
                            price: priceLabel,
                          },
                        )
                    : pastDue
                      ? t(
                          "billing.past_due",
                          "Your last payment didn't go through. Please update your payment method to keep your access.",
                        )
                      : subscription.cancelAtPeriodEnd
                        ? t(
                            "billing.cancelling",
                            "Your membership ends on {{date}} and won't renew.",
                            {
                              date: formatDate(subscription.currentPeriodEnd),
                            },
                          )
                        : t(
                            "billing.renews",
                            "Your membership renews on {{date}}.",
                            {
                              date: formatDate(subscription.currentPeriodEnd),
                            },
                          )}
                </Text>
              </div>

              <BillingActionButton
                action={openBillingPortal}
                hue={pastDue ? HUES.raspberry : HUES.oceanBlue}
                fullWidth
                pendingText={t("billing.opening", "Opening…")}
              >
                <CreditCard aria-hidden className="h-4 w-4" strokeWidth={2.5} />
                {pastDue
                  ? t("billing.update_payment", "Update payment method")
                  : t("billing.manage", "Manage billing")}
              </BillingActionButton>
              <Text variant="caption">
                {t(
                  "billing.portal_hint",
                  "Update your card, download invoices or cancel on Stripe's secure page.",
                )}
              </Text>
            </div>
          </div>
        </section>
      ) : profile.hasAccess ? (
        <div
          style={hueVars(HUES.goldenOchre)}
          className="flex max-w-2xl items-center gap-4 rounded-4xl border-2 border-(--sticker-line) bg-(--sticker-wash) px-5 py-4 shadow-[3px_4px_0_0_var(--sticker-line)]"
        >
          <span className="sticker flex h-10 w-10 shrink-0 -rotate-6 items-center justify-center rounded-xl">
            <Sparkles aria-hidden className="h-5 w-5" strokeWidth={2.5} />
          </span>
          <Text variant="small" tone="default" className="font-semibold">
            {profile.role === "tester"
              ? t(
                  "billing.tester_access",
                  "You have full access as a tester — no membership needed.",
                )
              : t(
                  "billing.admin_access",
                  "You have full access as an admin — no membership needed.",
                )}
          </Text>
        </div>
      ) : (
        <section
          style={hueVars(HUES.goldenOchre)}
          className="mx-auto w-full max-w-4xl overflow-hidden rounded-4xl border-2 border-(--sticker-line) bg-raised shadow-[4px_6px_0_0_var(--sticker-line)]"
        >
          <div className="relative border-b-2 border-(--sticker-line) bg-(--sticker-wash) px-6 pt-10 pb-10 sm:px-10">
            <div className="relative z-10 mx-auto flex max-w-xl flex-col items-center text-center">
              <DonguriMascot
                className="profile-bob mb-4 h-24 w-auto sm:h-28"
                aria-hidden
              />
              <span className="sticker -rotate-2 rounded-full px-3.5 py-1 font-nunito text-xs font-black tracking-[0.14em] uppercase">
                {t("billing.plan_name", "Donguri Membership")}
              </span>

              <Text
                variant="display"
                className="mt-5 font-nunito leading-[1.06] font-black text-balance"
              >
                {returning
                  ? t("billing.resubscribe_title", "Pick up where you left off")
                  : t("billing.join_title", "Get Donguri Pro")}
              </Text>

              <Text variant="lead" className="mt-4 max-w-xl text-pretty">
                {returning
                  ? t(
                      "billing.resubscribe_body",
                      "Your membership has ended. Resubscribe to get back to your courses — your progress is saved.",
                    )
                  : t(
                      "billing.join_body",
                      "Learn every word and grammar point, and chat with Charles Duck every day. {{price}}, and you can cancel anytime.",
                      {
                        price: priceLabel,
                      },
                    )}
              </Text>
            </div>

            {/* Charles peeks up from the bottom corner of the band. */}
            <Image
              src="/images/charles-profile.svg"
              alt=""
              width={1254}
              height={1254}
              className="absolute right-5 -bottom-0.5 hidden h-24 w-auto -scale-x-100 lg:block"
            />
            <Image
              src="/images/donguri-peering.webp"
              alt=""
              width={434}
              height={834}
              className="absolute left-8 -bottom-4 hidden h-32 w-auto -rotate-6 lg:block"
            />
          </div>

          <ul className="grid grid-cols-1 gap-3 px-6 pt-7 sm:grid-cols-2 sm:px-10">
            {features.map((feature, index) => (
              <li
                key={feature.title}
                style={hueVars(feature.hue)}
                className="flex items-center gap-3 rounded-2xl border-2 border-(--sticker-line) bg-(--sticker-wash) p-4 font-nunito text-base leading-tight font-extrabold text-sumi"
              >
                <span
                  className={cn(
                    "sticker flex h-11 w-11 shrink-0 items-center justify-center rounded-xl",
                    index % 2 ? "rotate-6" : "-rotate-6",
                  )}
                >
                  <feature.icon
                    aria-hidden
                    className="h-5 w-5"
                    strokeWidth={2.5}
                  />
                </span>
                {feature.title}
              </li>
            ))}
          </ul>

          <div className="mt-7 flex flex-col items-center border-t-2 border-dashed border-(--sticker-line) px-6 pt-7 pb-8 sm:px-10">
            <div className="w-full sm:w-auto">
              <BillingActionButton
                action={startCheckout}
                hue={HUES.jadeGreen}
                size="lg"
                fullWidth
                pendingText={t(
                  "billing.redirecting",
                  "Taking you to secure checkout…",
                )}
              >
                {t("billing.subscribe", "Subscribe for {{price}}", {
                  price: priceLabel,
                })}
              </BillingActionButton>
            </div>

            <ul className="mt-5 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm font-semibold text-sumi-soft">
              {[
                t("home.hero.point_cancel", "Cancel anytime"),
                t("home.hero.point_japanese", "Explained in Japanese"),
                t("billing.point_stripe", "Secure payment with Stripe"),
              ].map((point) => (
                <li key={point} className="inline-flex items-center gap-1.5">
                  <span
                    style={hueVars(HUES.jadeGreen)}
                    className="sticker flex h-5 w-5 items-center justify-center rounded-md shadow-none"
                  >
                    <Check aria-hidden className="h-3 w-3" strokeWidth={3.5} />
                  </span>
                  {point}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </div>
  );
}

// The membership's state as a small tilted sticker chip: a trial gold,
// a failed payment raspberry, cancelling tangerine, active green.
function StatusBadge({
  status,
  cancelling,
  t,
}: {
  status: string | null;
  cancelling: boolean;
  t: Awaited<ReturnType<typeof getTranslator>>["t"];
}) {
  const [label, hue] =
    status === "trialing"
      ? [t("billing.status_trial", "Free trial"), HUES.goldenOchre]
      : status === "past_due"
        ? [t("billing.status_past_due", "Payment failed"), HUES.raspberry]
        : cancelling
          ? [t("billing.status_cancelling", "Cancelling"), HUES.tangerine]
          : [t("billing.status_active", "Active"), HUES.jadeGreen];

  return (
    <span
      style={hueVars(hue)}
      className="sticker rotate-2 rounded-full px-3.5 py-1 font-nunito text-xs font-black"
    >
      {label}
    </span>
  );
}

// The one-off banners after Stripe Checkout (?checkout=success from
// /dashboard/billing/return, which has already synced; ?checkout=cancelled
// from Checkout's cancel link). Reads the URL behind its own Suspense
// boundary so the rest of the page doesn't wait on it.
async function CheckoutNotice({
  searchParams,
  hasAccess,
  isTrial,
}: {
  searchParams: PageProps["searchParams"];
  hasAccess: boolean;
  isTrial: boolean;
}) {
  const [{ checkout }, { t }] = await Promise.all([
    searchParams,
    getTranslator(),
  ]);
  const justStarted = checkout === "success" && hasAccess;

  return (
    <>
      {justStarted && (
        <div
          style={hueVars(HUES.goldenOchre)}
          className="relative flex max-w-4xl flex-col gap-4 overflow-hidden rounded-4xl border-2 border-(--sticker-line) bg-(--sticker-wash) p-5 shadow-[3px_4px_0_0_var(--sticker-line)] sm:flex-row sm:items-center sm:p-6"
        >
          <WelcomeConfetti />
          <span className="relative shrink-0 self-start sm:self-center">
            <DonguriMascot
              className="profile-bob h-16 w-auto"
              aria-hidden
            />
            <ProBadge className="absolute -top-1 -right-3 rotate-12" />
          </span>
          <div className="relative flex-1">
            <Text variant="h3" as="p" className="font-nunito font-black">
              {isTrial
                ? t("billing.welcome_trial", "Your free trial has started 🎉")
                : t("billing.welcome_pro", "Welcome to Donguri Pro 🎉")}
            </Text>
            <Text variant="small">
              {t(
                "billing.welcome_body",
                "Everything is unlocked — let's get learning.",
              )}
            </Text>
          </div>
          <Link
            href="/dashboard"
            style={hueVars(HUES.jadeGreen)}
            className="sticker relative inline-flex h-11 items-center gap-1.5 self-start rounded-full px-5 font-nunito text-sm font-extrabold transition hover:-translate-y-0.5 sm:self-auto"
          >
            {t("billing.start_learning", "Start learning")}
            <ArrowRight aria-hidden className="h-4 w-4" strokeWidth={2.5} />
          </Link>
        </div>
      )}

      {checkout === "cancelled" && !hasAccess && (
        <Text
          variant="small"
          style={hueVars(HUES.oceanBlue)}
          className="max-w-2xl rounded-2xl border-2 border-dashed border-(--sticker-line) bg-(--sticker-wash) px-5 py-3 font-semibold"
        >
          {t(
            "billing.checkout_cancelled",
            "Checkout was cancelled — nothing was charged.",
          )}
        </Text>
      )}
    </>
  );
}
