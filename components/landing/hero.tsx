import type { ReactNode } from "react";
import Image from "next/image";
import {
  ArrowRight,
  BookOpen,
  ChartNoAxesColumnIncreasing,
  Clock,
  HandHeart,
  Lightbulb,
  MessageCircle,
  MessagesSquare,
  PencilLine,
  Repeat,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import { StartFreeButton } from "@/components/landing/start-free-button";
import { StickyStart } from "@/components/landing/sticky-start";
import { FallingLeaf } from "@/components/landing/falling-leaf";
import { LEVEL_STYLE } from "@/components/vocab/level-style";
import type { StageLevel } from "@/lib/srs";
import { cn } from "@/lib/utils";
import type { TFunction } from "@/lib/i18n/translate";
import PeekabooAcorn from "../icons/PeekabooAcorn";
import IdleAcorn from "../icons/IdleAcorn";
import { HUES, hueVars } from "@/components/ui/hue";
import DuckOnThePhone from "@/components/icons/DuckOnPhone";
import { Text } from "@/components/ui/text";

// The headline with one word picked out — "Grows" — on a slightly tilted
// acorn-coloured patch, like a sticker pressed on. The word comes from its
// own translation, so each language picks its own; if it isn't in the
// headline, the headline shows plain.
function Headline({ text, highlight }: { text: string; highlight: string }) {
  const index = highlight ? text.indexOf(highlight) : -1;
  if (index === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, index)}
      <span className="inline-block -rotate-2 whitespace-nowrap rounded-2xl bg-acorn-soft px-3 pb-1">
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

// `level` borrows a word-garden stage's green tile (see LEVEL_STYLE), so the
// chips match the garden tiles learners see inside the app; `sticker` is
// the hue of the icon's comic-style box (see the `sticker` utility in
// globals.css), a different one per feature so each reads apart.
type Feature = {
  icon: LucideIcon;
  sticker: string;
  level: StageLevel;
  title: string;
};

// One feature as a small, soft card in the 2-column grid under the hero's
// iPad, so they say what's inside without pulling the eye from the button.
// Each fills its grid cell, so the cards in a row match in height. The
// icon's box is floated into the top-left corner, so the text wraps round
// it like a drop cap: beside it for the first lines, full width below.
function FeatureChip({ feature }: { feature: Feature }) {
  const Icon = feature.icon;
  return (
    <span
      className={cn(
        "block h-full w-full rounded-2xl border px-3 py-2.5 text-sm font-semibold text-sumi",
        // Wide desktops: six squares in a row — the sticker on top, the
        // words centred under it.
        "xl:flex xl:aspect-square xl:flex-col xl:items-center xl:justify-center xl:px-4 xl:text-center xl:text-balance",
        LEVEL_STYLE.seed.tile,
      )}
    >
      <span
        className="sticker float-left mt-0.5 mr-2.5 mb-1 flex h-8 w-8 -rotate-6 items-center justify-center rounded-xl xl:float-none xl:m-0 xl:mb-3 xl:h-12 xl:w-12 xl:rounded-2xl [&_svg]:xl:h-6 [&_svg]:xl:w-6"
        style={hueVars(feature.sticker)}
      >
        <Icon aria-hidden className="h-4 w-4" strokeWidth={2.25} />
      </span>
      {feature.title}
    </span>
  );
}

export function Hero({ t }: { t: TFunction }) {
  const features: Feature[] = [
    {
      icon: Repeat,
      sticker: HUES.raspberry,
      level: "sapling",
      title: t(
        "home.hero.spaced_repetition",
        "Spaced repetition vocabulary and grammar English learning",
      ),
    },
    {
      icon: HandHeart,
      sticker: HUES.tangerine,
      level: "oak",
      title: t(
        "home.hero.no_ai",
        "Every lesson written and recorded by real people, not AI",
      ),
    },
    {
      icon: ChartNoAxesColumnIncreasing,
      sticker: HUES.oceanBlue,
      level: "sapling",
      title: t(
        "home.hero.your_level",
        "Start at your level, visualise your progress referenced to TOEIC and CEFR system",
      ),
    },
    {
      icon: MessagesSquare,
      sticker: HUES.lavender,
      level: "oak",
      title: t(
        "home.hero.real_conversations",
        "Reinforce your learning through real conversations",
      ),
    },
    {
      icon: Trophy,
      sticker: HUES.goldenOchre,
      level: "sapling",
      title: t(
        "home.hero.level_up",
        "Level up your character, compare progress and see how you rank in the world",
      ),
    },
    {
      icon: Lightbulb,
      sticker: HUES.jadeGreen,
      level: "oak",
      title: t(
        "home.hero.small_lessons",
        "Small lessons using clear explanations to learn at your pace",
      ),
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
    <section className="relative mx-auto max-w-7xl overflow-hidden px-4 pt-6 pb-16 sm:px-6 sm:pt-14 sm:pb-20">
      {/* Two columns on wide screens: the pitch on the left, Donguri at the
          iPad on the right. Stacked, centred, on narrower ones. */}
      {/* The leaf falls through this part only — behind the headline and
          iPad — and has faded away before the panel below. */}
      <div className="relative">
        {/* First, so it's underneath: the content sits above it. */}
        <FallingLeaf />
        <div className="relative z-10 mx-auto grid max-w-6xl grid-cols-1 items-center gap-6 sm:gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-10">
          <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
            <Text
              variant="display"
              as="h1"
              className="text-[2.5rem] leading-[1.05] text-balance sm:text-6xl xl:text-7xl"
            >
              <Headline
                text={t("home.hero.headline", "English That Grows With You")}
                highlight={t("home.hero.headline_highlight", "Grows")}
              />
            </Text>

            <Text
              variant="lead"
              className="mt-4 max-w-md sm:mt-7 text-pretty sm:text-xl"
            >
              {t(
                "home.hero.subtext",
                "Learn English vocabulary and grammar at your own pace with a targeted curriculum covering TOEIC levels 0 to 900.",
              )}
            </Text>

            {/* The one thing to do here: start, as a guest — with the
              reassurance in the button itself. As wide as the text above. */}
            <div className="mt-6 w-full sm:mt-9 max-w-md">
              <StickyStart
                bar={
                  <StartFreeButton
                    label={t("home.hero.cta_start", "Start learning free")}
                    fullWidth
                    className="h-12"
                  />
                }
              >
                <StartFreeButton
                  label={t("home.hero.cta_start", "Start learning free")}
                  note={t(
                    "home.hero.point_no_signup",
                    "No sign-up needed to start",
                  )}
                  fullWidth
                  className="h-auto min-h-14 py-2 sm:min-h-16 sm:py-2.5 px-10 text-lg shadow-lg shadow-ai/25 transition hover:-translate-y-0.5 hover:shadow-xl hover:shadow-ai/30"
                />
              </StickyStart>
            </div>
          </div>

          {/* Donguri at the iPad, with one sticker slapped on its corner —
            free to start, like the button — and the features as quiet
            cards in a 2-column grid under it. On wide screens this wrapper
            steps aside (`contents`): the iPad takes the right column and
            "Why learn with Donguri?" gets a full-width row of its own
            under both, three cards across. */}
          <div className="mx-auto flex w-full max-w-lg flex-col items-center gap-6 lg:contents">
            <div className="relative w-full">
              <Image
                src="/images/hero2.webp"
                alt=""
                width={1485}
                height={937}
                priority
                className="h-auto w-full"
              />
              <span
                aria-hidden
                className="absolute -bottom-7 right-2 flex h-24 w-24 rotate-12 lg:top-[20%] lg:-right-14 flex-col items-center justify-center rounded-full border-4 border-raised bg-kin text-center font-nunito leading-none text-ink-on-light shadow-lg sm:-top-4 sm:right-4 sm:h-28 sm:w-28"
              >
                <span className="px-2 text-[11px] font-bold sm:text-xs">
                  {t("home.hero.sticker_top", "Get started")}
                </span>
                <span className="mt-1 text-xl font-black sm:text-2xl">
                  {t("home.hero.sticker_main", "for free")}
                </span>
              </span>
            </div>
            <Text variant="display" className="mt-3 text-balance text-center lg:col-span-2 lg:mt-10">
              {t("home.hero.why_donguri", "Why Learn with Donguri?")}
            </Text>
            <ul className="grid w-full grid-cols-2 gap-2 lg:col-span-2 lg:-mt-4 lg:grid-cols-3 lg:gap-3 xl:grid-cols-6">
              {features.map((feature) => (
                <li key={feature.title}>
                  <FeatureChip feature={feature} />
                </li>
              ))}
            </ul>
          </div>
        </div>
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
