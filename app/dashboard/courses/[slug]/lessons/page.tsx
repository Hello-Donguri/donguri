import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { LessonGrid } from "@/components/lessons/lesson-grid";
import { LessonDevTools } from "@/components/lessons/lesson-dev-tools";
import { HUES, hueVars } from "@/components/ui/hue";
import { PageSubtitle, PageTitle } from "@/components/ui/page-heading";
import { getCourseHome, getCourseTitle, requireProfile } from "@/lib/dal";
import { getTranslator } from "@/lib/i18n/server";
import { getCourseLessons } from "@/lib/lessons";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  return { title: `Lessons — ${await getCourseTitle(slug)}` };
}

// The course's hand-built lessons (see lib/lessons.ts), all open, in any
// order — reached from the course page's lesson card.
export default async function LessonsPage({ params }: PageProps) {
  const { slug } = await params;
  const [{ course }, lessons, { t, locale }, profile] = await Promise.all([
    getCourseHome(slug),
    getCourseLessons(slug),
    getTranslator(),
    requireProfile(),
  ]);
  const done = lessons.filter((lesson) => lesson.completed).length;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link
            href={`/dashboard/courses/${slug}`}
            prefetch
            className="group mb-2 inline-flex items-center gap-1.5 text-sm font-medium text-sumi-soft transition hover:text-sumi"
          >
            <ArrowLeft aria-hidden className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" />
            {t("test_session.back_to_course", "Back to course")}
          </Link>
          <PageTitle>{t("lessons_page.title", "Lessons")}</PageTitle>
          <PageSubtitle>
            {t(
              "course_home.lesson_explain",
              "Lessons take a closer look at trickier topics, with explanations, examples and quick tests.",
            )}
          </PageSubtitle>
        </div>
        {lessons.length > 0 && (
          <span
            style={hueVars(done === lessons.length ? HUES.jadeGreen : HUES.oceanBlue)}
            className="sticker -rotate-2 self-start rounded-full px-3.5 py-1 font-nunito text-sm font-black sm:self-auto"
          >
            {t("lessons_page.progress", "{{done}} of {{total}} done", { done, total: lessons.length })}
          </span>
        )}
      </div>

      {lessons.length === 0 ? (
        <div
          style={hueVars(HUES.oceanBlue)}
          className="flex flex-col items-center gap-3 rounded-4xl border-2 border-dashed border-(--sticker-line) bg-(--sticker-wash) px-6 py-12 text-center"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/lesson-reader.svg" alt="" className="h-28 w-auto" />
          <p className="font-nunito text-lg font-black text-sumi">
            {t("course_home.lesson_none_title", "Lessons coming soon")}
          </p>
        </div>
      ) : (
        <LessonGrid
          lessons={lessons}
          hrefFor={(lessonId) => `/dashboard/courses/${slug}/lessons/${lessonId}`}
          locale={locale}
          sourceLanguage={course.sourceLanguage}
          t={t}
        />
      )}

      {profile.role === "admin" && (
        <LessonDevTools
          courseSlug={slug}
          lessons={lessons.filter((lesson) => lesson.completed).map(({ id, title }) => ({ id, title }))}
        />
      )}
    </div>
  );
}
