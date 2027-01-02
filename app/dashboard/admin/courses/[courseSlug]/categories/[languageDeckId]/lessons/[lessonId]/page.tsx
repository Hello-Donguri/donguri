import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LessonBuilder } from "@/components/admin/lesson-builder";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { PageTitle } from "@/components/ui/page-heading";
import { getTranslator } from "@/lib/i18n/server";
import { getAdminLesson } from "@/lib/lessons";

type PageProps = {
  params: Promise<{ courseSlug: string; languageDeckId: string; lessonId: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { lessonId } = await params;
  const lesson = await getAdminLesson(lessonId);
  return { title: `${lesson?.draft.title ?? "Lesson"} — Donguri` };
}

// The lesson builder (see LessonBuilder), for one of a deck's lessons.
export default async function AdminLessonPage({ params }: PageProps) {
  const { courseSlug, languageDeckId, lessonId } = await params;
  const deckPath = `/dashboard/admin/courses/${courseSlug}/categories/${languageDeckId}`;
  const [lesson, { t }] = await Promise.all([getAdminLesson(lessonId), getTranslator()]);
  if (!lesson || lesson.deck.id !== languageDeckId || lesson.course.slug !== courseSlug) {
    redirect(deckPath);
  }

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        items={[
          { href: "/dashboard", label: t("breadcrumbs.dashboard", "Dashboard") },
          { href: "/dashboard/admin", label: t("admin_hub.title", "Admin") },
          { href: "/dashboard/admin/courses", label: t("admin_courses.title", "Course content") },
          { href: `/dashboard/admin/courses/${courseSlug}`, label: lesson.course.title },
          { href: deckPath, label: lesson.deck.title },
          { label: lesson.draft.title },
        ]}
      />
      <PageTitle className="font-nunito font-black">
        {t("admin_lessons.builder_title", "Lesson builder")}
      </PageTitle>
      <LessonBuilder
        lessonId={lesson.id}
        initial={lesson.draft}
        initialAudioUrls={lesson.audioUrls}
        initialReviewWords={lesson.reviewWords}
        course={lesson.course}
      />
    </div>
  );
}
