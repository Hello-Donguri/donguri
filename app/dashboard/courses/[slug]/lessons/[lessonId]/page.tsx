import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, BookOpenText, Sparkles } from "lucide-react";
import { LessonPlayer } from "@/components/lessons/lesson-player";
import { HUES, hueVars } from "@/components/ui/hue";
import { getTranslator } from "@/lib/i18n/server";
import { lessonTitleFor, splitLeadHeading } from "@/lib/lesson-types";
import { getLearnerLesson } from "@/lib/lessons";

type PageProps = {
  params: Promise<{ slug: string; lessonId: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug, lessonId } = await params;
  const lesson = await getLearnerLesson(slug, lessonId);
  return { title: `${lesson.title} — ${lesson.course.title}` };
}

// One of the course's hand-built lessons (see LessonPlayer), opened from
// its Lessons page or the course page's "Next lesson".
export default async function LessonPage({ params }: PageProps) {
  const { slug, lessonId } = await params;
  const [lesson, { t, locale }] = await Promise.all([getLearnerLesson(slug, lessonId), getTranslator()]);
  const lessonsHref = `/dashboard/courses/${slug}/lessons`;
  // An opening title block that repeats the lesson's title isn't shown
  // twice: its Japanese line goes under the title here instead.
  // Otherwise the lesson's title in the other language, if it has one.
  const lead = splitLeadHeading(lesson.title, lesson.blocks);
  const { blocks } = lead;
  const title = lessonTitleFor(lesson, locale);
  const subtitle = lead.subtitle || (title === lesson.title ? lesson.titleSource : lesson.title);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      {/* No breadcrumb — just a quiet way back out, like the review page. */}
      <div className="flex justify-start">
        <Link
          href={lessonsHref}
          prefetch
          className="group inline-flex items-center gap-1.5 text-sm font-medium text-sumi-soft transition hover:text-sumi"
        >
          <ArrowLeft aria-hidden className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" />
          {t("lessons_page.back", "All lessons")}
        </Link>
      </div>

      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span
            style={hueVars(HUES.oceanBlue)}
            className="sticker inline-flex -rotate-2 items-center gap-1.5 rounded-full px-3 py-0.5 font-nunito text-xs font-black"
          >
            <BookOpenText aria-hidden className="h-3.5 w-3.5" strokeWidth={2.5} />
            {t("lessons_page.lesson_n", "Lesson {{n}}", { n: lesson.number })}
          </span>
          <span
            style={hueVars(HUES.goldenOchre)}
            className="inline-flex items-center gap-1 rounded-full border-2 border-(--sticker-line) bg-(--sticker-wash) px-3 py-0.5 font-nunito text-xs font-extrabold text-(--sticker-ink) dark:text-(--sticker)"
          >
            <Sparkles aria-hidden className="h-3.5 w-3.5" />
            {t("lesson_player.xp_chip", "{{xp}} XP", { xp: lesson.xpReward })}
          </span>
        </div>
        <div>
          <h1 className="font-nunito text-3xl leading-tight font-black text-sumi sm:text-4xl">{title}</h1>
          {subtitle && <p className="mt-1 font-nunito text-lg font-bold text-sumi-soft">{subtitle}</p>}
        </div>
      </header>

      <LessonPlayer
        lesson={{ ...lesson, blocks }}
        courseSlug={slug}
        nextHref={lesson.nextLessonId ? `${lessonsHref}/${lesson.nextLessonId}` : null}
      />
    </div>
  );
}
