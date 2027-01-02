import type { ReactNode } from "react";
import Image from "next/image";
import {
  ArrowRight,
  BookOpen,
  ChartNoAxesColumnIncreasing,
  Clock,
  HandHeart,
  Library,
  MessageCircle,
  MessagesSquare,
  PencilLine,
  Repeat,
  type LucideIcon,
} from "lucide-react";
import { StartFreeButton } from "@/components/landing/start-free-button";
import { StickyStart } from "@/components/landing/sticky-start";
import { FallingLeaf } from "@/components/landing/falling-leaf";
import { cn } from "@/lib/utils";
import type { TFunction } from "@/lib/i18n/translate";
import IdleAcorn from "../icons/IdleAcorn";
import { HUES, hueVars } from "@/components/ui/hue";
import DuckOnThePhone from "@/components/icons/DuckOnPhone";
import { Text } from "@/components/ui/text";
import { HeroHills, HeroScene } from "@/components/landing/hero-scene";
import { getHeroLessonWord } from "@/lib/dal";

// The band the home page opens with, in the golden sticker hue, from under
// the header (which shares its colour, see app/page.tsx) down to rolling
// hills: the pitch and the button on the left, and Donguri and friends round
// a lesson signboard on the right, standing on the hills. Stacked on narrower
// screens, the scene under the pitch.
export const HERO_BAND = "bg-(--sticker-line-strong)";

export async function HeroBand({ t }: { t: TFunction }) {
  const lesson = await getHeroLessonWord();
  const start = t("home.hero.cta_start", "Start learning free");
  return (
    // `isolate`, so the scene's sun can sit behind the hills (see HeroScene),
    // and the hills come first so the characters stand in front of them.
    <section className={cn("relative isolate overflow-hidden px-4 sm:px-6", HERO_BAND)} style={hueVars(HUES.goldenOchre)}>
      <FallingLeaf className="top-0" />
      <HeroHills className="h-16 sm:h-24 lg:h-28" />
      <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-end gap-6 pt-6 sm:pt-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-8">
        <div className="flex flex-col items-center self-center text-center lg:items-start lg:pb-28 lg:text-left">
          <Text
            variant="display"
            as="h1"
            className="text-[2.4rem] leading-[1.1] text-balance sm:text-6xl xl:text-7xl"
          >
            <Headline
              text={t("home.hero.headline", "Reach your TOEIC goal, one small lesson at a time")}
              highlight={t("home.hero.headline_highlight", "TOEIC goal,")}
            />
          </Text>

          <Text variant="lead" className="mt-4 max-w-md text-pretty text-sumi sm:mt-6 sm:text-xl">
            {t(
              "home.hero.subtext",
              "Learn English vocabulary and grammar at your own pace, from beginner to TOEIC 900.",
            )}
          </Text>

          <div className="mt-6 flex w-full flex-col items-center justify-center gap-3 sm:mt-8 sm:flex-row lg:justify-start">
            <div className="w-full max-w-xs">
              <StickyStart bar={<StartFreeButton label={start} fullWidth className="h-12" />}>
                <StartFreeButton label={start} fullWidth />
              </StickyStart>
            </div>
            <Text variant="small" className="font-semibold text-sumi">
              {t("home.hero.point_no_signup", "No sign-up needed")}
            </Text>
          </div>
        </div>

        <div className="mt-10 w-full max-w-md justify-self-center pb-7 lg:mt-0 sm:pb-11 lg:max-w-none lg:pb-12">
          <HeroScene lesson={lesson} />
        </div>
      </div>
    </section>
  );
}

// The headline with a phrase picked out — "TOEIC goal," — on a slightly
// tilted white sticker pressed onto the band. The word comes from its
// own translation, so each language picks its own; if it isn't in the
// headline, the headline shows plain.
function Headline({ text, highlight }: { text: string; highlight: string }) {
  const index = highlight ? text.indexOf(highlight) : -1;
  if (index === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, index)}
      <span className="inline-block -rotate-2 whitespace-nowrap rounded-2xl border-2 border-(--sticker-ink) bg-raised px-3 pb-1 shadow-[3px_4px_0_0_var(--sticker-ink)]">
        {highlight}
      </span>
      {text.slice(index + highlight.length)}
    </>
  );
}

// How each routine picture sits in its band: filling it, keeping its
// shape, centred.
const FIT = "h-full w-full object-contain";

type Area = {
  href: string;
  icon: LucideIcon;
  title: string;
  body: string;
  // What stands in the card's picture band. Each fills the band and keeps
  // its shape, centred (see FIT).
  picture: ReactNode;
  // The step's hue, from the same palette as the "Why Learn with Donguri?"
  // chips: it colours the number's comic-style box (see the `sticker`
  // utility) and a light wash over the card, so the steps tie in with the
  // chips above but read as their own coloured set.
  sticker: string;
};

// One selling point: a sticker icon in its own hue, a short title and a
// line under it.
type Feature = {
  key: string;
  icon: LucideIcon;
  sticker: string;
  title: string;
  body: string;
  // Two cells wide below xl, so the five points fill the rows evenly.
  wide?: boolean;
};

// A point as a small sticker card, in the routine cards' style below: a
// tinted wash, a rim and hard offset shadow in its hue, the icon in a
// tilted comic-style box with the title beside it, then its line. Each fills its grid
// cell, so the cards in a row match in height.
function FeatureCard({ feature }: { feature: Feature }) {
  const Icon = feature.icon;
  return (
    <div
      className="group flex h-full flex-col rounded-3xl border-2 border-(--sticker-line) bg-(--sticker-wash) p-3.5 shadow-[3px_4px_0_0_var(--sticker-line)] transition hover:-translate-y-0.5 sm:p-5"
      style={hueVars(feature.sticker)}
    >
      {/* Phones: a smaller icon and title, so a long word ("conversations")
          still fits beside it in a half-width card. */}
      <div className="flex items-center gap-2 sm:gap-3">
        <span className="sticker flex h-8 w-8 shrink-0 -rotate-6 items-center justify-center rounded-xl transition-transform group-hover:rotate-0 sm:h-10 sm:w-10">
          <Icon aria-hidden className="h-4 w-4 sm:h-5 sm:w-5" strokeWidth={2.25} />
        </span>
        <span className="min-w-0 font-nunito text-sm leading-tight font-black text-balance text-(--sticker-ink) sm:text-lg dark:text-(--sticker)">
          {feature.title}
        </span>
      </div>
      <Text variant="small" className="mt-2.5 leading-snug text-pretty">
        {feature.body}
      </Text>
    </div>
  );
}

export function Hero({ t }: { t: TFunction }) {
  const features: Feature[] = [
    {
      key: "library",
      icon: Library,
      sticker: HUES.jadeGreen,
      wide: true,
      title: t("home.hero.feature_library_title", "Thousands of words"),
      body: t("home.hero.feature_library_body", "Plus grammar points and lessons, from beginner to TOEIC 900."),
    },
    {
      key: "reviews",
      icon: Repeat,
      sticker: HUES.raspberry,
      title: t("home.hero.feature_reviews_title", "Reviews that stick"),
      body: t("home.hero.feature_reviews_body", "Spaced repetition brings each word back just before you'd forget it."),
    },
    {
      key: "people",
      icon: HandHeart,
      sticker: HUES.tangerine,
      title: t("home.hero.feature_people_title", "Made by real people"),
      body: t("home.hero.feature_people_body", "Every lesson written and recorded by people. No AI."),
    },
    {
      key: "level",
      icon: ChartNoAxesColumnIncreasing,
      sticker: HUES.oceanBlue,
      title: t("home.hero.feature_level_title", "Start at your level"),
      body: t("home.hero.feature_level_body", "Track your progress against TOEIC and CEFR."),
    },
    {
      key: "chat",
      icon: MessagesSquare,
      sticker: HUES.lavender,
      title: t("home.hero.feature_chat_title", "Real conversations"),
      body: t("home.hero.feature_chat_body", "Practise what you learn in a quick daily chat."),
    },
  ];

  // The daily routine, in order — each a numbered step in its own colour,
  // linking to the section that explains it. Classes written out in full
  // so Tailwind finds them.
  const areas: Area[] = [
    {
      href: "#lessons",
      icon: BookOpen,
      title: t("home.routine.learn_title", "Learn"),
      body: t(
        "home.routine.learn_body",
        "Three new words or grammar points with pictures, recordings, examples, explanations and forms",
      ),
      picture: (
        <Image
          src="/images/rabbit-reading.webp"
          alt=""
          width={905}
          height={929}
          className={FIT}
        />
      ),
      sticker: HUES.jadeGreen,
    },
    {
      href: "#quizzes",
      icon: PencilLine,
      title: t("home.routine.quiz_title", "Quiz"),
      body: t(
        "home.routine.quiz_body",
        "Test yourself right away to embed the language point",
      ),
      picture: (
        <Image
          src="/images/routine/quiz-thinking.svg"
          alt=""
          width={802}
          height={927}
          unoptimized
          className={FIT}
        />
      ),
      sticker: HUES.tangerine,
    },
    {
      href: "#reviews",
      icon: Clock,
      title: t("home.routine.review_title", "Review"),
      body: t(
        "home.routine.review_body",
        "Work through review stages to turn new knowledge into lasting memory.",
      ),
      picture: (
        <Image
          src="/images/routine/review-growing.svg"
          alt=""
          width={969}
          height={797}
          unoptimized
          className={FIT}
        />
      ),
      sticker: HUES.raspberry,
    },
    {
      href: "#daily-challenge",
      icon: MessageCircle,
      title: t("home.routine.chat_title", "Daily Chat"),
      body: t(
        "home.routine.chat_body",
        "Build your confidence with a little conversation every day.",
      ),
      // Charles on the phone — the same bobbing, quacking duck as the
      // daily challenge card on the dashboard.
      picture: <DuckOnThePhone aria-hidden width="100%" height="100%" />,
      sticker: HUES.lavender,
    },
  ];

  return (
    <section className="relative mx-auto max-w-7xl overflow-hidden px-4 pt-10 pb-16 sm:px-6 sm:pt-14 sm:pb-20">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-6">
        <Text variant="display" className="text-balance text-center">
          {t("home.hero.why_donguri", "Grow your English, one word at a time")}
        </Text>
        <ul className="grid w-full grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-4 xl:grid-cols-5">
          {features.map((feature) => (
            <li key={feature.key} className={cn(feature.wide && "col-span-2 xl:col-span-1")}>
              <FeatureCard feature={feature} />
            </li>
          ))}
        </ul>
      </div>
      {/* The mascots stand behind the panel, so only their top halves peek
          over its edge. */}
      <div className="relative mx-auto mt-32 max-w-6xl lg:mt-40">
        <IdleAcorn className="bob absolute bottom-full left-12" size={120} />
        {/* <Image
          src="/images/mascot.png"
          alt=""
          width={1224}
          height={1285}
          priority
          className="profile-bob absolute bottom-full left-4 h-32 w-auto translate-y-[34%] sm:left-10 sm:h-40"
        /> */}
        {/* <Image
          src="/images/charles-profile.svg"
          alt=""
          width={1254}
          height={1254}
          priority
          className="absolute right-4 bottom-full h-32 w-auto translate-y-[30%] -scale-x-100 sm:right-10 sm:h-40"
        /> */}

        <div className="relative rounded-4xl border border-card-border bg-raised p-4 shadow-lg sm:p-7">
          <div className="text-center">
            <Text
              variant="h1"
              as="h2"
              className="font-black tracking-tight text-balance sm:text-3xl"
            >
              {t("home.routine.heading", "Your daily routine")}
            </Text>
            <Text variant="small" className="mt-1.5 sm:text-base">
              {t(
                "home.routine.subtext",
                "Four quick steps. A few minutes a day.",
              )}
            </Text>
          </div>

          <ol className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
            {areas.map((area, index) => {
              const Icon = area.icon;
              return (
                <li key={area.href} className="relative">
                  {/* Two parts: a tinted band with the picture centred in it,
                      and the numbered title with its
                      text. The pictures are mostly portrait, so the band
                      takes a portrait shape too: a tall column down the
                      right of the wide cards on phones and tablets, and a
                      tall band on top of the narrow four-across cards on
                      wide screens. Each picture is fitted into the band and
                      centred in it, whatever its shape. Everything
                      is coloured from the step's hue: the number's
                      comic-style box (the `sticker` utility, as on the
                      chips above), washes over the band and body, the
                      title, and a thick border with an offset shadow. Each
                      wash is mixed with the page and the title with the
                      ink, so both hold up in dark mode. */}
                  <a
                    href={area.href}
                    className="group flex h-full min-h-40 flex-row-reverse overflow-hidden rounded-3xl border-2 border-(--sticker-line) bg-(--sticker-wash) shadow-[3px_4px_0_0_var(--sticker-line)] transition hover:-translate-y-1 hover:border-(--sticker-line-strong) hover:shadow-[4px_6px_0_0_var(--sticker-line-strong)] lg:flex-col"
                    style={hueVars(area.sticker)}
                  >
                    <div className="relative w-28 shrink-0 overflow-hidden bg-(--sticker-band) sm:w-32 lg:h-44 lg:w-auto">
                      <div className="absolute inset-2 flex items-center justify-center transition-transform duration-300 group-hover:-rotate-3 group-hover:scale-105">
                        {area.picture}
                      </div>
                    </div>
                    <div className="flex flex-1 flex-col p-4 sm:p-5">
                      <div className="flex items-center gap-3">
                        <span className="sticker flex h-10 w-10 shrink-0 -rotate-6 items-center justify-center rounded-2xl font-nunito text-lg font-black transition-transform group-hover:rotate-0">
                          {index + 1}
                        </span>
                        <span className="flex items-center gap-1.5 font-nunito text-xl font-black text-(--sticker-ink) dark:text-(--sticker)">
                          <Icon
                            aria-hidden
                            className="h-5 w-5"
                            strokeWidth={2.5}
                          />
                          {area.title}
                        </span>
                      </div>
                      <Text
                        variant="small"
                        className="mt-2.5 font-medium leading-snug"
                      >
                        {area.body}
                      </Text>
                    </div>
                  </a>

                  {/* On to the next step — between the cards on wide
                      screens, level with the foot of the picture band. */}
                  {index < areas.length - 1 && (
                    <span
                      aria-hidden
                      className="absolute top-22 -right-4 z-20 hidden h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border border-card-border bg-raised text-sumi-soft shadow-sm lg:flex"
                    >
                      <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.75} />
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}
