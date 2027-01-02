import { ImageResponse } from "next/og";
import { getCourseStreak, requireProfile } from "@/lib/dal";
import { createTranslator } from "@/lib/i18n/translate";
import { streakMessage, streakTier } from "@/lib/streak-messages";
import { MASCOT_HEIGHT, MASCOT_WIDTH, mascotSvgMarkup } from "@/lib/mascot-shapes";

// The learner's streak in a course as a picture sized for an Instagram
// story (1080 × 1920): what the streak celebration's Share button sends to
// the share sheet, or saves. In the streak's own colour (see streakTier),
// with the same headline as the celebration.
//
// The text stays in English: the picture's built-in font only has Latin
// letters (as on app/api/donguri-card).
//
// `?course=` is the course's slug. Admins may pass `?days=` to draw any
// count, for the dev previews; everyone else gets their real streak.

const WIDTH = 1080;
const HEIGHT = 1920;

const INK = "#160d04";
const INK_SOFT = "#5b4a36";
const PAPER = "#fcfaf6";
const CARD = "#fffdf8";
const ACORN = "#7d5733";

// `hex` mixed `amount` (0–1) of the way towards `into`.
function mix(hex: string, into: string, amount: number): string {
  const parse = (value: string) => [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16));
  const [a, b] = [parse(hex), parse(into)];
  return `#${a
    .map((channel, i) => Math.round(channel + (b[i] - channel) * amount).toString(16).padStart(2, "0"))
    .join("")}`;
}

function svgUri(markup: string): string {
  return `data:image/svg+xml;base64,${Buffer.from(markup).toString("base64")}`;
}

// Lucide's flame and check, filled/stroked for the picture.
const flame = (colour: string) =>
  svgUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${colour}" stroke="${colour}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4"/></svg>`,
  );
const check = (colour: string) =>
  svgUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${colour}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>`,
  );

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const courseSlug = params.get("course");
  if (!courseSlug) return new Response("Missing course", { status: 400 });

  const profile = await requireProfile();
  const previewDays = Number(params.get("days"));
  const streak =
    profile.role === "admin" && Number.isInteger(previewDays) && previewDays > 0
      ? previewDays
      : (await getCourseStreak(courseSlug)).currentStreak;
  if (streak < 1) return new Response("No streak yet", { status: 404 });

  const tier = streakTier(streak);
  const hue: string = tier.hue;
  const line = mix(hue, "#000000", 0.35);
  const wash = mix(hue, PAPER, 0.86);
  const { title } = streakMessage(streak, createTranslator({}));
  // Where today falls in this week's run of seven (7 on each full week).
  const weekDay = ((streak - 1) % 7) + 1;
  const mascotWidth = 360;
  const mascotHeight = (MASCOT_HEIGHT / MASCOT_WIDTH) * mascotWidth;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          position: "relative",
          backgroundColor: wash,
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ marginTop: 130, fontSize: 44, fontWeight: 700, color: ACORN, letterSpacing: 6 }}>
          HELLO DONGURI
        </div>

        {/* The sticker card */}
        <div
          style={{
            marginTop: 60,
            width: 900,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            padding: "80px 60px 90px",
            backgroundColor: CARD,
            border: `8px solid ${line}`,
            borderRadius: 72,
            boxShadow: `18px 22px 0 0 ${line}`,
            transform: "rotate(-1.5deg)",
          }}
        >
          {/* The flame */}
          <div
            style={{
              width: 260,
              height: 260,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 999,
              backgroundColor: hue,
              border: `8px solid ${line}`,
              boxShadow: `8px 10px 0 0 ${line}`,
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- rendered to a PNG by next/og, not the page */}
            <img src={flame("#fffaf0")} alt="" width={140} height={140} />
          </div>

          {/* The count */}
          <div style={{ marginTop: 30, fontSize: 280, fontWeight: 700, lineHeight: 1, color: line }}>
            {String(streak)}
          </div>
          <div style={{ marginTop: 6, fontSize: 64, fontWeight: 700, color: line }}>
            day streak
          </div>

          <div
            style={{
              marginTop: 48,
              fontSize: 66,
              fontWeight: 700,
              color: INK,
              textAlign: "center",
              lineHeight: 1.15,
            }}
          >
            {title}
          </div>

          {/* This week: a dot a day */}
          <div style={{ marginTop: 56, display: "flex", gap: 22 }}>
            {Array.from({ length: 7 }, (_, index) => {
              const done = index < weekDay;
              return (
                <div
                  key={index}
                  style={{
                    width: 84,
                    height: 84,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 999,
                    backgroundColor: done ? hue : wash,
                    border: done ? `6px solid ${line}` : `6px dashed ${mix(hue, PAPER, 0.45)}`,
                  }}
                >
                  {done && (
                    // eslint-disable-next-line @next/next/no-img-element -- rendered to a PNG by next/og, not the page
                    <img src={check("#fffaf0")} alt="" width={44} height={44} />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Donguri, peeking over the bottom corner of the card */}
        {/* eslint-disable-next-line @next/next/no-img-element -- rendered to a PNG by next/og, not the page */}
        <img
          src={svgUri(mascotSvgMarkup())}
          alt=""
          width={mascotWidth}
          height={mascotHeight}
          style={{
            position: "absolute",
            right: 40,
            top: 1330,
            width: mascotWidth,
            height: mascotHeight,
            transform: "rotate(6deg)",
          }}
        />

        {/* Footer */}
        <div
          style={{
            position: "absolute",
            left: 80,
            top: 1560,
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div style={{ fontSize: 46, color: INK_SOFT }}>Learning English,</div>
          <div style={{ fontSize: 46, color: INK_SOFT }}>one day at a time.</div>
          <div style={{ marginTop: 24, fontSize: 42, fontWeight: 700, color: ACORN }}>hellodonguri.com</div>
        </div>
      </div>
    ),
    {
      width: WIDTH,
      height: HEIGHT,
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}
