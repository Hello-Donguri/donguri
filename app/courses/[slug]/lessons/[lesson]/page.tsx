import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { LanguageSelector } from "@/components/i18n/language-selector";
import { PublicLesson } from "@/components/vocab/public-lesson";
import { AddToReviewButton } from "@/components/vocab/add-to-review-button";
import { getLessonQueueStatus, getPublicLesson } from "@/lib/dal";
import { getTranslator } from "@/lib/i18n/server";

type PageProps = {
  params: Promise<{ slug: string; lesson: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug, lesson: lessonParam } = await params;
  const lesson = await getPublicLesson(slug, lessonParam);
  if (!lesson) return {};
  return {
    title: `${lesson.word.term} — ${lesson.course.title}`,
    description: lesson.word.translation,
  };
}

// Shareable view of any live word's lesson, at its term's slug (e.g.
// /courses/en-for-ja/lessons/water — see getCourseLessonSlugs); a link by
// word id redirects there — outside /dashboard so
// proxy.ts doesn't redirect to /login, like the public deck page. Signed-in
// learners can add the word to their review queue from here (see
// AddToReviewButton); everyone else is asked to sign in first.
export default async function PublicLessonPage({ params }: PageProps) {
  const { slug, lesson: lessonParam } = await params;

  const [lesson, { t }] = await Promise.all([getPublicLesson(slug, lessonParam), getTranslator()]);

  if (!lesson) {
    notFound();
  }
  if (lessonParam !== lesson.slug && decodeURIComponent(lessonParam) !== lesson.slug) {
    permanentRedirect(`/courses/${slug}/lessons/${encodeURIComponent(lesson.slug)}`);
  }

  const wordId = lesson.word.id;
  const lessonPath = `/courses/${slug}/lessons/${encodeURIComponent(lesson.slug)}`;
  const status = await getLessonQueueStatus(wordId);

  const signedIn = status !== "signed_out";

  return (
    <div className="flex min-h-screen flex-col bg-washi">
      <header className="border-b border-header-border bg-header">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-5 sm:px-6">
          <Logo wordmarkClassName="sr-only sm:not-sr-only" />

          <nav className="flex items-center gap-2">
            <LanguageSelector />
            {signedIn ? (
              <Button href={`/dashboard/courses/${slug}`} size="sm">
                {t("public_deck.open_in_dashboard", "Open in dashboard")}
              </Button>
            ) : (
              <>
                <Button
                  href={`/login?next=${encodeURIComponent(lessonPath)}`}
                  variant="outline"
                  size="sm"
                  className="px-3.5 sm:px-4"
                >
                  {t("nav.log_in", "Log in")}
                </Button>
                <Button href="/signup" size="sm" className="px-3.5 sm:px-4">
                  {t("nav.sign_up", "Sign up")}
                </Button>
              </>
            )}
            <ThemeToggle />
          </nav>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold uppercase tracking-[0.1em] text-sumi-soft">
            {lesson.course.title}
          </p>
          {lesson.deckId && (
            <Link
              href={`/courses/${slug}/decks/${lesson.deckId}`}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-sumi-soft transition hover:text-sumi"
            >
              <ArrowLeft aria-hidden className="h-4 w-4" />
              {lesson.word.deckTitle}
            </Link>
          )}
        </div>

        <div className="flex justify-center">
          <AddToReviewButton courseSlug={slug} wordId={wordId} lessonPath={lessonPath} status={status} />
        </div>

        <PublicLesson word={lesson.word} />
      </main>
    </div>
  );
}
