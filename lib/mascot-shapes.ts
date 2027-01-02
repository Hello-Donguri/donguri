// Donguri's own shapes and size, kept apart from the animated component
// (components/icons/DonguriMascot.tsx) so the server can draw the mascot too
// — e.g. the share picture (app/api/donguri-card/route.tsx). Plain data, no
// React.

import type { Outfit } from "@/lib/levels";

// The mascot's own size — clothing positions and sizes are fractions of it.
export const MASCOT_WIDTH = 1224;
export const MASCOT_HEIGHT = 1285;

export const MASCOT_STROKE = "#562b16";
export const MASCOT_SKIN = "#FFE8C4";
export const MASCOT_CAP = "#DFA05A";
export const MASCOT_FACE = "#FFF0C9";
export const MASCOT_EYE = "#3d2014";
export const MASCOT_NOSE = "#3B548D";
export const MASCOT_NOSE_STROKE = "#202845";

export const MASCOT_PATHS = {
  arm: "M304 657c-39-23-75-22-105 0-28 21-21 54 3 76s58 29 98 15Z",
  body: "M411 355c-61 59-105 139-127 238-28 121-15 273 35 390 22 51 59 96 110 126-10 43-5 78 18 97 24 20 65 11 81-34 81 19 176 20 259 8 3 41 19 63 45 67 34 5 56-20 63-75 26-9 47-17 67-27 37 18 76 25 113 18-20-25-33-46-41-70 53-85 70-189 60-304-14-161-67-320-163-419-148-46-366-51-520-15Z",
  cap: "M384 368c-47-21-47-59-33-97 31-85 120-153 221-172 28-5 53-8 78-8l-7-41c-3-22 9-30 36-31h20c27 1 36 12 31 34l-11 45c105 4 199 48 252 121 36 49 56 111 15 148-42 38-134 46-303 46-152 0-252-16-299-45Z",
  stem: "m648 107-11-59c-4-22 12-31 41-31h23c26 1 37 12 32 34l-13 57",
  capLines: "M515 173c95 15 237 17 331 5M444 238c128 31 346 33 474 7M418 309c149 40 388 42 520 8",
  smile: "M730 799c16 41 51 69 78 72 29 3 47-38 18-82",
  whiskerOuter: "M129 535c-19 20-22 45-11 67",
  whiskerInner: "M161 551c-14 16-15 36-7 52",
} as const;

export const MASCOT_FACE_ELLIPSE = { cx: 348, cy: 608, rx: 108, ry: 112 } as const;
export const MASCOT_LEFT_EYE = { cx: 466, cy: 500, r: 17 } as const;
export const MASCOT_RIGHT_EYE = { cx: 574, cy: 541, r: 18 } as const;
export const MASCOT_NOSE_CIRCLE = { cx: 273, cy: 548, r: 55 } as const;

// The area to show: the mascot, grown on whichever sides its clothing pokes
// out (a tall hat above, a tail to the side, trousers or a skateboard
// below) — so nothing's cut off, and the whole picture is scaled down
// together to fit wherever it's shown. Its bottom is where the lowest
// thing drawn ends, so he always stands on the floor. Each item counts as
// the part of its square that has something drawn (its `contentBox`,
// mirrored with it when flipped), or the whole square if that's not known.
export function outfitBounds(outfit: Outfit = []): { left: number; top: number; width: number; height: number } {
  let left = 0;
  let top = 0;
  let right = MASCOT_WIDTH;
  let bottom = MASCOT_HEIGHT;
  for (const layer of outfit) {
    const size = layer.scale * MASCOT_WIDTH;
    const squareLeft = layer.x * MASCOT_WIDTH - size / 2;
    const squareTop = layer.y * MASCOT_HEIGHT - size / 2;
    let [boxLeft, boxTop, boxRight, boxBottom] =
      layer.contentBox?.length === 4 ? layer.contentBox : [0, 0, 1, 1];
    if (layer.flip) [boxLeft, boxRight] = [1 - boxRight, 1 - boxLeft];
    if (layer.flipVertical) [boxTop, boxBottom] = [1 - boxBottom, 1 - boxTop];
    left = Math.min(left, squareLeft + boxLeft * size);
    top = Math.min(top, squareTop + boxTop * size);
    right = Math.max(right, squareLeft + boxRight * size);
    bottom = Math.max(bottom, squareTop + boxBottom * size);
  }
  return { left, top, width: right - left, height: bottom - top };
}

export function outfitViewBox(outfit: Outfit = []): string {
  const { left, top, width, height } = outfitBounds(outfit);
  const round = (value: number) => Math.round(value * 10) / 10;
  return `${round(left)} ${round(top)} ${round(width)} ${round(height)}`;
}

// The plain mascot, standing still, as a standalone SVG document.
export function mascotSvgMarkup(): string {
  const p = MASCOT_PATHS;
  const face = MASCOT_FACE_ELLIPSE;
  const left = MASCOT_LEFT_EYE;
  const right = MASCOT_RIGHT_EYE;
  const nose = MASCOT_NOSE_CIRCLE;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MASCOT_WIDTH} ${MASCOT_HEIGHT}" width="${MASCOT_WIDTH}" height="${MASCOT_HEIGHT}">`,
    `<g stroke="${MASCOT_STROKE}" stroke-linecap="round" stroke-linejoin="round">`,
    `<path fill="${MASCOT_SKIN}" stroke-width="14" d="${p.arm}"/>`,
    `<path fill="${MASCOT_SKIN}" stroke-width="15" d="${p.body}"/>`,
    `<path fill="${MASCOT_CAP}" stroke-width="15" d="${p.cap}"/>`,
    `<path fill="${MASCOT_CAP}" stroke-width="14" d="${p.stem}"/>`,
    `<path fill="none" stroke-width="12" d="${p.capLines}"/>`,
    `<ellipse cx="${face.cx}" cy="${face.cy}" rx="${face.rx}" ry="${face.ry}" fill="${MASCOT_FACE}" stroke-width="13"/>`,
    `<circle cx="${left.cx}" cy="${left.cy}" r="${left.r}" fill="${MASCOT_EYE}" stroke="none"/>`,
    `<circle cx="${right.cx}" cy="${right.cy}" r="${right.r}" fill="${MASCOT_EYE}" stroke="none"/>`,
    `<circle cx="${nose.cx}" cy="${nose.cy}" r="${nose.r}" fill="${MASCOT_NOSE}" stroke="${MASCOT_NOSE_STROKE}" stroke-width="13"/>`,
    `<path fill="none" stroke-width="13" d="${p.smile}"/>`,
    `<path fill="none" stroke-width="10" d="${p.whiskerOuter}"/>`,
    `<path fill="none" stroke-width="9" d="${p.whiskerInner}"/>`,
    `</g></svg>`,
  ].join("");
}
