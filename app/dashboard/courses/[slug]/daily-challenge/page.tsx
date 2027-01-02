import type { Metadata } from "next";
import Link from "next/link";
import { cacheLife } from "next/cache";
import { ArrowLeft } from "lucide-react";
import { getCourseHome, getCourseTitle, hasDailyChallengeCap, requireMember } from "@/lib/dal";
import { getConversationPage } from "@/lib/conversation";
import { ConversationChallenge } from "@/components/vocab/conversation/conversation-challenge";
import { getTranslator } from "@/lib/i18n/server";
import { Text } from "@/components/ui/text";
import { HUES, hueVars } from "@/components/ui/hue";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  return { title: `Daily challenge — ${await getCourseTitle(slug)}` };
}

// Private cache scope, like loadCourseHome on the course page: the session
// read and "today in UTC" both read the clock, which Cache Components only
// allows inside a cache scope during a (runtime) prerender. Every change to
// the chat revalidates this path.
async function loadConversation(slug: string) {
  "use cache: private";
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });

  // Members only — guests are sent to sign up, free accounts to the
  // membership page.
  const [{ course }, profile] = await Promise.all([getCourseHome(slug), requireMember()]);
  const data = await getConversationPage(profile.id, course.id);
  return { ...data, unlimited: !hasDailyChallengeCap(profile) };
}

// The daily challenge: one chat a day with Charles Duck, built from the
// words the learner has learnt (see lib/conversation.ts).
export default async function DailyChallengePage({ params }: PageProps) {
  const { slug } = await params;
  const [data, { t }] = await Promise.all([loadConversation(slug), getTranslator()]);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      {/* The chat is saved as it goes, so leaving never loses anything. */}
      <div className="flex justify-start">
        <Link
          href={`/dashboard/courses/${slug}`}
          prefetch
          className="group inline-flex items-center gap-1.5 text-sm font-medium text-sumi-soft transition hover:text-sumi"
        >
          <ArrowLeft aria-hidden className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" />
          {t("daily_challenge.back_to_course", "Back to course")}
        </Link>
      </div>
      <ConversationChallenge
        courseSlug={slug}
        initial={data.conversation}
        preview={data.preview}
        facts={data.facts}
        saved={data.saved}
        unlimited={data.unlimited}
        heading={
          <div className="flex items-center gap-4">
            <span
              style={hueVars(HUES.tangerine)}
              className="sticker flex h-14 w-14 shrink-0 -rotate-6 items-center justify-center rounded-2xl text-3xl font-black leading-none"
            >
              話
            </span>
            <div className="flex flex-col gap-0.5">
              <Text variant="h1" className="font-nunito font-black sm:text-3xl">
                {t("conversation.title", "Chat with Charles")}
              </Text>
              <Text variant="small">
                {t("conversation.subtitle", "Today's conversation, built from the words you've learnt.")}
              </Text>
            </div>
          </div>
        }
      />
    </div>
  );
}
