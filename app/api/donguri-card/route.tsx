import { ImageResponse } from "next/og";
import { requireUser } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { getLevelForXp, getOutfit } from "@/lib/avatar";
import type { AvatarLayer } from "@/lib/levels";
import { MASCOT_HEIGHT, MASCOT_WIDTH, mascotSvgMarkup, outfitBounds } from "@/lib/mascot-shapes";

// The signed-in learner's Donguri, dressed as they have it now, as a picture
// sized for an Instagram story (1080 × 1920) — what the wardrobe's Share
// button sends to the share sheet, or saves. Drawn here rather than in the
// browser because the clothing pictures live on another domain, which a
// browser canvas can't export.
//
// The text stays in English: the picture's built-in font only has Latin
// letters.

const WIDTH = 1080;
const HEIGHT = 1920;
// The box Donguri (and its clothing) is fitted into.
const STAGE = { left: 110, top: 530, width: 860, height: 920 };

const COLOURS = {
  wall: "#faf4e9",
  dots: "#efe3cc",
  floor: "#f3e6d2",
  floorLine: "#e7d4b6",
  rug: "#ffe3a3",
  rugRing: "#f5c95c",
  ink: "#160d04",
  inkSoft: "#5b4a36",
  acorn: "#7d5733",
  pill: "#3b6444",
  pillText: "#fff7ea",
};

function dataUri(type: string, body: Buffer | string): string {
  return `data:${type};base64,${Buffer.from(body).toString("base64")}`;
}

// Each clothing picture as a data URI, so the renderer needn't fetch it —
// null for any that can't be loaded (that layer's simply left out).
async function loadLayerImages(outfit: AvatarLayer[]): Promise<Map<string, string>> {
  const loaded = await Promise.all(
    outfit.map(async (layer) => {
      try {
        const response = await fetch(layer.image);
        if (!response.ok) return null;
        const type = response.headers.get("content-type")?.split(";")[0] ?? "image/svg+xml";
        return [layer.id, dataUri(type, Buffer.from(await response.arrayBuffer()))] as const;
      } catch {
        return null;
      }
    }),
  );
  return new Map(loaded.filter((entry) => entry !== null));
}

export async function GET() {
  const user = await requireUser();
  const [profile, outfit] = await Promise.all([
    prisma.profile.findUniqueOrThrow({ where: { id: user.id }, select: { xp: true } }),
    getOutfit(user.id),
  ]);
  const [level, images] = await Promise.all([getLevelForXp(profile.xp), loadLayerImages(outfit)]);

  // Fit the mascot plus everything it's wearing into the stage, sitting on
  // the rug (bottom-aligned), as DonguriMascot's grown frame does.
  const bounds = outfitBounds(outfit);
  const scale = Math.min(STAGE.width / bounds.width, STAGE.height / bounds.height);
  const originX = STAGE.left + (STAGE.width - bounds.width * scale) / 2 - bounds.left * scale;
  const originY = STAGE.top + STAGE.height - bounds.height * scale - bounds.top * scale;

  const layer = (item: AvatarLayer) => {
    const src = images.get(item.id);
    if (!src) return null;
    const size = item.scale * MASCOT_WIDTH * scale;
    const flips = [item.flip ? "scaleX(-1)" : "", item.flipVertical ? "scaleY(-1)" : ""].filter(Boolean).join(" ");
    return (
      // eslint-disable-next-line @next/next/no-img-element -- rendered to a PNG by next/og, not the page
      <img
        key={item.id}
        src={src}
        alt=""
        width={size}
        height={size}
        style={{
          position: "absolute",
          left: originX + item.x * MASCOT_WIDTH * scale - size / 2,
          top: originY + item.y * MASCOT_HEIGHT * scale - size / 2,
          width: size,
          height: size,
          objectFit: "contain",
          ...(flips ? { transform: flips } : {}),
        }}
      />
    );
  };
  const behind = outfit.filter((item) => (item.stackOrder ?? 0) < 0);
  const front = outfit.filter((item) => (item.stackOrder ?? 0) >= 0);

  // A soft polka-dot wall, drawn as solid dots.
  const dots: { x: number; y: number }[] = [];
  for (let row = 0; row < 15; row += 1) {
    for (let col = 0; col < 9; col += 1) {
      dots.push({ x: 60 + col * 120 + (row % 2) * 60, y: 50 + row * 100 });
    }
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          backgroundColor: COLOURS.wall,
          fontFamily: "sans-serif",
        }}
      >
        {dots
          // Not behind the heading, nor below the wall.
          .filter((dot) => dot.y < 1360 && !(dot.y > 110 && dot.y < 480 && dot.x > 120 && dot.x < 960))
          .map((dot) => (
            <div
              key={`${dot.x}-${dot.y}`}
              style={{
                position: "absolute",
                left: dot.x - 9,
                top: dot.y - 9,
                width: 18,
                height: 18,
                borderRadius: 9,
                backgroundColor: COLOURS.dots,
              }}
            />
          ))}

        {/* Floor and rug */}
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 1380,
            width: WIDTH,
            height: HEIGHT - 1380,
            backgroundColor: COLOURS.floor,
            borderTop: `6px solid ${COLOURS.floorLine}`,
          }}
        />
        <div
          style={{
            position: "absolute",
            left: 170,
            top: 1370,
            width: 740,
            height: 150,
            borderRadius: "50%",
            backgroundColor: COLOURS.rug,
            border: `8px solid ${COLOURS.rugRing}`,
          }}
        />

        {/* Heading */}
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 150,
            width: WIDTH,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          <div style={{ fontSize: 44, color: COLOURS.acorn, letterSpacing: 4 }}>HELLO DONGURI</div>
          <div style={{ marginTop: 18, fontSize: 92, fontWeight: 700, color: COLOURS.ink }}>Meet my Donguri</div>
          {level > 0 && (
            <div
              style={{
                marginTop: 28,
                display: "flex",
                padding: "14px 40px",
                borderRadius: 999,
                backgroundColor: COLOURS.pill,
                color: COLOURS.pillText,
                fontSize: 44,
                fontWeight: 700,
              }}
            >
              {`Level ${level}`}
            </div>
          )}
        </div>

        {/* Donguri, dressed */}
        {behind.map(layer)}
        {/* eslint-disable-next-line @next/next/no-img-element -- rendered to a PNG by next/og, not the page */}
        <img
          src={dataUri("image/svg+xml", mascotSvgMarkup())}
          alt=""
          width={MASCOT_WIDTH * scale}
          height={MASCOT_HEIGHT * scale}
          style={{
            position: "absolute",
            left: originX,
            top: originY,
            width: MASCOT_WIDTH * scale,
            height: MASCOT_HEIGHT * scale,
          }}
        />
        {front.map(layer)}

        {/* Footer */}
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 1650,
            width: WIDTH,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          <div style={{ fontSize: 46, color: COLOURS.inkSoft }}>Little acorn. Big personality.</div>
          <div style={{ marginTop: 22, fontSize: 40, fontWeight: 700, color: COLOURS.acorn }}>hellodonguri.com</div>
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
