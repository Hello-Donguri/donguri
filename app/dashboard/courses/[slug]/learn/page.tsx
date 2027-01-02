import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { getCourseHome, getCourseTitle, getLearnQueueForCourse, getLearningAllowance } from "@/lib/dal";
import { getMembershipPriceLabel } from "@/lib/billing";
import { LimitReached } from "@/components/access/limit-reached";
import { LearnSession } from "@/components/vocab/learn-session";
import { FreshSession } from "@/components/vocab/fresh-session";
import { EnterShortcut } from "@/components/vocab/enter-shortcut";
import { Button } from "@/components/ui/button";
import { getTranslator } from "@/lib/i18n/server";
import { Text } from "@/components/ui/text";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  return { title: `Learn — ${await getCourseTitle(slug)}` };
}

export default async function LearnPage({ params }: PageProps) {
  // Request time, not a prerender: the session read checks token expiry
  // against `Date.now()`, which Cache Components rejects outside a cache
  // scope. Unlike the course page this isn't a private cache — a session's
  // queue must always be fresh.
  await connection();
  const { slug } = await params;

  // getCourseHome checks they're enrolled; nothing it returns is shown.
  const [, { words, limitReached }, { t, locale }] = await Promise.all([
    getCourseHome(slug),
    getLearnQueueForCourse(slug),
    getTranslator(),
  ]);

  if (limitReached) {
    const [allowance, priceLabel] = await Promise.all([
      getLearningAllowance(),
      getMembershipPriceLabel(locale, t("billing.per_month", "month")),
    ]);

    return (
      <div className="flex flex-col gap-6">
        <LimitReached allowance={allowance} courseSlug={slug} priceLabel={priceLabel} t={t} />
      </div>
    );
  }

  if (words.length === 0) {
    return (
      <div className="flex flex-col gap-6">

        <div className="flex flex-col items-center gap-3 rounded-2xl border border-card-border bg-washi-soft px-6 py-24 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-ai-soft text-xl font-semibold text-ai-dark">
            ✓
          </span>
          <Text variant="h2" as="h1" className="font-semibold">
            {t("learn_page.done", "You've learnt everything in your active decks")}
          </Text>
          <Text variant="small" className="max-w-sm">
            {t(
              "learn_page.done_subtitle",
              "Activate more decks on the course page, or head over to Test yourself to keep these fresh.",
            )}
          </Text>
          <EnterShortcut href={`/dashboard/courses/${slug}/test`} />
          <Button href={`/dashboard/courses/${slug}/test`} className="mt-2">
            {t("learn_session.test_yourself", "Test yourself")}
          </Button>
          <Link
            href={`/dashboard/courses/${slug}`}
            prefetch
            className="text-sm font-medium text-sumi-soft transition hover:text-sumi"
          >
            {t("learn_session.back_to_course", "Back to course")}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <FreshSession>
        <LearnSession
          key={words.map((word) => word.id).join(",")}
          words={words}
          courseSlug={slug}
        />
      </FreshSession>
    </div>
  );
}
