import type { ReactNode } from "react";
import { connection } from "next/server";
import { Jyutping } from "@/components/vocab/jyutping";
import {
  DEFAULT_GREETINGS,
  DEFAULT_MOTIVATIONS,
  type GreetingKey,
  type GreetingLine,
} from "@/lib/course-greetings";
import { Text } from "@/components/ui/text";

// The greeting and motivation are picked "at random", but steadily: from
// the learner's name and the current three-hour block of the day. The page
// re-renders on the server whenever something on it changes (adding or
// removing a deck, say), and a fresh random pick each time made the
// greeting jump about; this way it stays put through a visit and still
// varies over the day.
function seedFor(name: string, salt: string): number {
  const now = new Date();
  const key = `${name}|${now.toDateString()}|${Math.floor(now.getHours() / 3)}|${salt}`;
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) hash = Math.imul(hash ^ key.charCodeAt(i), 16777619);
  return hash >>> 0;
}

// Hello, welcome, welcome back, or the time of day.
function pickGreeting(greetings: Record<GreetingKey, GreetingLine>, name: string): GreetingLine {
  const hour = new Date().getHours();
  const timeOfDay: GreetingKey = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
  const options: GreetingKey[] = ["hello", "welcome", "welcome_back", timeOfDay];
  return greetings[options[seedFor(name, "greeting") % options.length]];
}

function pickMotivation(motivations: string[], name: string): string {
  return motivations[seedFor(name, "motivation") % motivations.length];
}

// Scale the greeting to its column rather than the viewport, so it never runs
// into the illustration beside it. ~0.62em is a safe average glyph width for
// Nunito ExtraBold, and a Chinese or Japanese character is a full em; the
// floor lets very long names (e.g. email fallback) wrap.
function greetingFontSize(text: string) {
  const width = [...text].reduce((total, char) => total + (/[　-鿿＀-￯]/.test(char) ? 1 : 0.62), 0);
  return `clamp(1.5rem, ${(72 / width).toFixed(2)}cqi, 4rem)`;
}

// A Server Component, so the picks happen on the server and the HTML
// arrives already decided. `connection()` defers to request time, as Cache
// Components requires before `new Date()`. The time of
// day is the server's clock, not the learner's.
// The greeting is in the language being learnt, with its romanization (e.g.
// Jyutping) underneath where there is one; the motivation line is in the
// learner's own language (see getCourseGreeting). Without a course — the
// multi-course dashboard — English greetings stand in.
// `children` sits under the greeting — the course page's badge row — and
// `aside` beside it (the course page's profile snapshot); without one, the
// London illustration. `subtitle` replaces the random motivation line (the
// course page's streak message).
export const Greeting = async ({
  firstName,
  greetings = DEFAULT_GREETINGS,
  motivations = DEFAULT_MOTIVATIONS.en,
  children,
  aside,
  subtitle,
}: {
  firstName: string;
  greetings?: Record<GreetingKey, GreetingLine>;
  motivations?: string[];
  children?: ReactNode;
  aside?: ReactNode;
  subtitle?: string;
}) => {
  await connection();

  const line = pickGreeting(greetings, firstName);
  const motivation = subtitle ?? pickMotivation(motivations, firstName);
  const greeting = line.text.replaceAll("{name}", firstName);
  const romanization = line.romanization?.replaceAll("{name}", firstName) ?? null;

  // With an aside, laid out by the section's own width (the `hero`
  // container), not the viewport's — the course page's sidebar makes those
  // differ a lot. The aside itself can use the same container's variants.
  return (
    <div className={aside ? "@container/hero" : undefined}>
      <div
        className={
          aside
            ? "mt-2 grid grid-cols-1 items-center gap-4 sm:mt-3 @4xl/hero:grid-cols-[minmax(0,1fr)_auto] @4xl/hero:gap-6"
            : "mt-2 grid grid-cols-1 items-center gap-6 sm:mt-6 sm:gap-8 sm:grid-cols-[5fr_3fr]"
        }
      >
        <div className="@container min-w-0">
          <Text variant="title" as="p" tone="inherit"
            className="max-w-full font-extrabold leading-[0.95] text-balance wrap-anywhere"
            style={{ fontSize: greetingFontSize(greeting) }}
          >
            {greeting}
          </Text>

          {romanization && (
            <Text variant="body" tone="inherit" className="mt-1.5 text-base font-semibold sm:text-lg">
              <Jyutping text={romanization} />
            </Text>
          )}

          <Text variant="body" tone="muted" className="mt-2 text-base font-bold sm:text-lg">{motivation}</Text>

          {children}
        </div>

        <div className={aside ? "flex min-w-0 @4xl/hero:justify-end" : "flex min-w-0 justify-center sm:justify-end"}>
          {aside ?? (
            <img
              src="/images/london4.webp"
              alt="Donguri peering"
              className="h-auto w-full max-w-sm object-contain sm:max-w-md"
            />
          )}
        </div>
      </div>
    </div>
  );
};
