import Link from "next/link";
import { ArrowRight, Flame } from "lucide-react";
import { enrollInCourse } from "@/lib/actions/courses";
import { COURSE_LEVELS, type AvailableCourse, type EnrolledCourseSummary } from "@/lib/definitions";
import type { TFunction } from "@/lib/i18n/translate";
import { FakeButton } from "@/components/ui/fake-button";
import { Text } from "@/components/ui/text";
import { HUES, hueVars } from "@/components/ui/hue";

// Each course card's hue, in turn — the home page's sticker hues (see
// components/ui/hue.ts), so neighbouring cards differ.
const CARD_HUES = [
  HUES.jadeGreen,
  HUES.oceanBlue,
  HUES.raspberry,
  HUES.lavender,
  HUES.tangerine,
  HUES.goldenOchre,
];

// English fallbacks for the level picker's labels.
const LEVEL_LABELS = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" };

// The character on a course card's chip — what the course teaches.
const LANGUAGE_GLYPHS: Record<string, string> = { yue: "粵", en: "英", fr: "仏" };

// The home page's comic-style card (the routine steps in
// components/landing/hero.tsx): a wash of the card's hue, a thick hue
// border and a hard offset shadow.
const CARD_CLASS =
  "relative flex min-h-60 flex-col overflow-hidden rounded-3xl border-2 border-(--sticker-line) bg-(--sticker-wash) p-5 shadow-[3px_4px_0_0_var(--sticker-line)] sm:p-6";
const CARD_HOVER_CLASS =
  "group transition duration-200 ease-out hover:-translate-y-1 hover:border-(--sticker-line-strong) hover:shadow-[4px_6px_0_0_var(--sticker-line-strong)]";

type CourseCardProps = { index: number; t: TFunction } & (
  | { course: EnrolledCourseSummary; enrolled: true }
  | { course: AvailableCourse; enrolled: false }
);

// A course on the dashboard or the course catalogue. Enrolled: the whole
// card links to the course, with progress and streak. Not enrolled: an
// "Enroll" button (a real form submit, so the card itself isn't a link) —
// "Re-enroll" for a course they left, whose progress is waiting for them.
// `index` picks the card's colours, so neighbouring cards differ.
export function CourseCard(props: CourseCardProps) {
  const { course, index, t } = props;
  const style = hueVars(CARD_HUES[index % CARD_HUES.length]);

  const top = (
    <>
      <div className="flex items-center justify-between gap-3">
        <div className="sticker flex h-11 w-11 shrink-0 -rotate-6 items-center justify-center rounded-2xl font-nunito text-2xl leading-none font-black transition-transform group-hover:rotate-0">
          {LANGUAGE_GLYPHS[course.targetLanguage] ?? course.title.charAt(0)}
        </div>

        {props.enrolled && props.course.currentStreak > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-(--sticker-band) px-2.5 py-1 font-nunito text-xs font-black text-(--sticker-ink) dark:text-(--sticker)">
            <Flame aria-hidden className="h-3.5 w-3.5 fill-kin text-kin" />
            {t("dashboard_home.streak_days", "{{count}}-day streak", {
              count: props.course.currentStreak,
            })}
          </span>
        )}
      </div>

      <Text variant="h1" as="h3" className="mt-4 leading-tight font-black text-(--sticker-ink) sm:text-3xl dark:text-(--sticker)">
        {course.title}
      </Text>
      {course.description && (
        <Text variant="small" className="mt-2 leading-relaxed font-medium">{course.description}</Text>
      )}
    </>
  );

  if (!props.enrolled) {
    return (
      <div className={CARD_CLASS} style={style}>
        {top}
        <form action={enrollInCourse.bind(null, course.id)} className="mt-auto pt-5">
          {/* Sets how Charles Duck talks to them in the daily challenge.
              Starts on the level they had before, for a course they left. */}
          <fieldset className="mb-4">
            <legend className="mb-2 text-xs font-semibold text-sumi-soft">
              {t("courses_page.level_label", "Your level")}
            </legend>
            <div className="flex flex-wrap gap-2">
              {COURSE_LEVELS.map((level) => (
                <label
                  key={level}
                  // Like the home page's level picker: the chosen level a
                  // solid sticker, the rest on a wash of the card's hue.
                  className="cursor-pointer rounded-full border-2 border-(--sticker-line) bg-raised px-3.5 py-1.5 font-nunito text-xs font-black text-(--sticker-ink) transition hover:bg-(--sticker-band) has-checked:border-(--sticker-ink) has-checked:bg-(--sticker) has-checked:text-white has-checked:shadow-[2px_3px_0_0_var(--sticker-ink)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--sticker) dark:text-(--sticker) dark:has-checked:text-white"
                >
                  <input
                    type="radio"
                    name="level"
                    value={level}
                    defaultChecked={level === (props.course.previousLevel ?? "beginner")}
                    className="sr-only"
                  />
                  {t(`courses_page.level_${level}`, LEVEL_LABELS[level])}
                </label>
              ))}
            </div>
          </fieldset>
          {props.course.previouslyEnrolled && (
            <Text variant="caption" className="mb-3 font-semibold text-sumi-soft">
              {t("courses_page.progress_saved", "Your progress is saved.")}
            </Text>
          )}
          <button
            type="submit"
            className="sticker group inline-flex h-11 cursor-pointer items-center gap-2 rounded-full px-4 font-nunito text-sm font-black transition-[gap,translate] hover:-translate-y-0.5 hover:gap-3"
          >
            {props.course.previouslyEnrolled
              ? t("courses_page.re_enroll", "Re-enroll")
              : t("courses_page.enroll_free", "Enroll — free")}
            <ArrowRight aria-hidden className="h-4 w-4 shrink-0" strokeWidth={2.75} />
          </button>
        </form>
      </div>
    );
  }

  const enrolledCourse = props.course;
  const percent =
    enrolledCourse.totalWords > 0
      ? Math.round((enrolledCourse.knownWords / enrolledCourse.totalWords) * 100)
      : 0;

  return (
    <Link
      href={`/dashboard/courses/${course.slug}`}
      prefetch
      className={`${CARD_CLASS} ${CARD_HOVER_CLASS}`}
      style={style}
    >
      {top}

      <div className="mt-auto pt-5">
        <div className="flex items-baseline justify-between gap-3 text-xs font-semibold text-sumi-soft">
          <span>
            {t("dashboard_home.words_known", "{{known}} / {{total}} words known", {
              known: enrolledCourse.knownWords,
              total: enrolledCourse.totalWords,
            })}
          </span>
          <span className="tabular-nums">{percent}%</span>
        </div>
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={enrolledCourse.totalWords}
          aria-valuenow={enrolledCourse.knownWords}
          aria-label={course.title}
          className="mt-1.5 h-3 overflow-hidden rounded-full bg-sumi/10"
        >
          <span
            className="block h-full rounded-full bg-(--sticker) shadow-[1px_2px_0_0_var(--sticker-ink)]"
            style={{ width: `${percent}%` }}
          />
        </div>

        <div className="mt-4">
          <FakeButton>{t("courses_page.continue", "Continue")}</FakeButton>
        </div>
      </div>
    </Link>
  );
}
