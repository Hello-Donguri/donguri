import sharp from "sharp";

// Where an avatar item's picture actually has something drawn, as
// [left, top, right, bottom] fractions of the square it's drawn in —
// DonguriMascot draws each item centred in a square ("xMidYMid meet"), so
// a wide picture has empty bands above and below it, and a tall one either
// side. Stored on the item (section 87 of supabase/schema.sql) and used by
// outfitBounds, so Donguri's frame fits what's drawn rather than the whole
// square. Empty when the picture can't be read — the whole square counts.
// Server only (sharp), and used by scripts/measure-avatar-items.ts too.

// How wide the picture is drawn to measure it — plenty for a fraction.
const MEASURE_WIDTH = 400;
// Alpha (0-255) below which a pixel counts as empty — soft shadows and
// anti-aliasing at the very edge don't stretch the box.
const SOLID = 16;

export async function measureAvatarContentBox(svg: Buffer): Promise<number[]> {
  try {
    const meta = await sharp(svg).metadata();
    if (!meta.width || !meta.height) return [];
    const width = MEASURE_WIDTH;
    const height = Math.max(1, Math.round((MEASURE_WIDTH * meta.height) / meta.width));
    const { data, info } = await sharp(svg)
      .resize(width, height, { fit: "fill" })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    let minX = info.width;
    let minY = info.height;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < info.height; y++) {
      for (let x = 0; x < info.width; x++) {
        if (data[(y * info.width + x) * info.channels + 3] > SOLID) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return [];

    // From the picture's own space into its square: the longer side fills
    // it, the shorter is centred.
    const aspect = meta.width / meta.height;
    const spanX = aspect >= 1 ? 1 : aspect;
    const spanY = aspect >= 1 ? 1 / aspect : 1;
    const offsetX = (1 - spanX) / 2;
    const offsetY = (1 - spanY) / 2;
    const round = (value: number) => Math.round(value * 10000) / 10000;
    return [
      round(offsetX + (minX / info.width) * spanX),
      round(offsetY + (minY / info.height) * spanY),
      round(offsetX + ((maxX + 1) / info.width) * spanX),
      round(offsetY + ((maxY + 1) / info.height) * spanY),
    ];
  } catch (error) {
    console.error("Couldn't measure an avatar picture:", error);
    return [];
  }
}
