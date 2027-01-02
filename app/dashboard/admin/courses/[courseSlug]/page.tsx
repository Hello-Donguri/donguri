import type { Metadata } from "next";
import { requireAdminProfile, getAdminCategoryOverview, getCourseDuplicateWords } from "@/lib/dal";
import { AdminDeckGrid } from "@/components/admin/admin-deck-grid";
import { DuplicateWords } from "@/components/admin/duplicate-words";
import { AdminWordSearch } from "@/components/admin/admin-word-search";
import { CourseRecording } from "@/components/admin/course-recording";
import { BatchWordImages } from "@/components/admin/batch-word-images";
import { CourseLessons } from "@/components/admin/course-lessons";
import { getAdminCourseLessons } from "@/lib/lessons";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import Link from "next/link";
import { Plus } from "lucide-react";
import { PageTitle } from "@/components/ui/page-heading";
import { HUES, hueVars } from "@/components/ui/hue";
import { STICKER_PILL } from "@/components/ui/sticker-card";
import { getTranslator } from "@/lib/i18n/server";
import { Text } from "@/components/ui/text";

type PageProps = {
  params: Promise<{ courseSlug: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { courseSlug } = await params;
  const { course } = await getAdminCategoryOverview(courseSlug);
  return { title: `Decks — ${course.title}` };
}

export default async function AdminCourseCategoriesPage({ params }: PageProps) {
  await requireAdminProfile();
  const { courseSlug } = await params;
  const [{ course, categories }, duplicates, { t }] = await Promise.all([
    getAdminCategoryOverview(courseSlug),
    getCourseDuplicateWords(courseSlug),
    getTranslator(),
  ]);
  const lessons = await getAdminCourseLessons(course.id);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-4">
        <Breadcrumbs
            items={[
              { href: "/dashboard", label: t("breadcrumbs.dashboard", "Dashboard") },
              { href: "/dashboard/admin", label: t("admin_hub.title", "Admin") },
              { href: "/dashboard/admin/courses", label: t("admin_courses.title", "Course content") },
              { label: course.title },
            ]}
        />
        {/* The course, as the deck page's header: a golden sticker card,
            the deck count as a tilted chip, and what can be done with it. */}
        <section
          style={hueVars(HUES.goldenOchre)}
          className="flex flex-col gap-4 rounded-4xl border-2 border-(--sticker-line) bg-raised p-5 shadow-[4px_6px_0_0_var(--sticker-line)] sm:flex-row sm:items-center sm:justify-between sm:p-6"
        >
          <div className="min-w-0">
            <PageTitle className="font-nunito font-black">{course.title}</PageTitle>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="sticker -rotate-2 rounded-full px-3 py-0.5 font-nunito text-xs font-black">
                {t("admin_course_decks.deck_count", "{{count}} decks", { count: categories.length })}
              </span>
              <span className="text-sm text-sumi-soft">
                {t("admin_course_decks.subtitle", "Decks in this course.")}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <BatchWordImages
              courseSlug={courseSlug}
              decks={categories.map((category) => ({ id: category.id, title: category.title }))}
            />
            <Link
              href={`/dashboard/admin/courses/${courseSlug}/categories/new`}
              style={hueVars(HUES.jadeGreen)}
              className={STICKER_PILL}
            >
              <Plus aria-hidden className="h-4 w-4" strokeWidth={2.5} />
              {t("admin_course_decks.new_deck", "New deck")}
            </Link>
          </div>
        </section>
      </div>

      <CourseLessons
        courseId={course.id}
        coursePath={`/dashboard/admin/courses/${courseSlug}`}
        lessons={lessons}
      />

      {categories.length === 0 && (
        <Text variant="body" tone="muted">{t("admin_course_decks.no_decks", "No decks yet.")}</Text>
      )}

      {categories.length > 0 && <AdminWordSearch courseSlug={courseSlug} />}

      {categories.length > 0 && <CourseRecording courseSlug={courseSlug} courseTitle={course.title} />}

      {categories.length > 0 && <DuplicateWords groups={duplicates} courseSlug={courseSlug} />}

      <AdminDeckGrid categories={categories} courseSlug={courseSlug} />
    </div>
  );
}
