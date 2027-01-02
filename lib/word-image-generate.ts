import "server-only";

import { plainTerm } from "@/lib/grammar-marks";
import OpenAI, { toFile } from "openai";
import sharp from "sharp";
import { prisma } from "@/lib/prisma";
import { removeWhiteBackground } from "@/lib/transparent-background";
import {
  STYLE_REFERENCE_SRC,
  WORD_IMAGE_CHARACTERS,
  type WordImageCharacterId,
} from "@/lib/word-image-characters";
import {
  WORD_IMAGE_SCENES,
  type WordImageSceneId,
} from "@/lib/word-image-scenes";
import type {
  LogLevel,
  SvgResult,
  WordImageEvent,
} from "@/lib/generated-word-image";
import { traceWithChatGpt, type TraceLog } from "@/lib/svg-trace";
import {
  imageCost,
  imageEstimateKey,
  svgCost,
  svgEstimateKey,
  type ImageModel,
  type ImageQuality,
  type SvgModel,
} from "@/lib/word-image-models";

// What makes a picture redraw cleanly as an SVG: few flat colours with
// hard edges, bold closed outlines, big simple shapes and a plain
// background — anything soft (gradients, shading, texture, blur) can't be
// drawn with flat SVG shapes.
const VECTOR_STYLE = [
  "Style: flat vector illustration, made to be redrawn as an SVG.",
  "Solid flat colour fills only: no gradients, shading, highlights, soft shadows, textures, grain, noise or blur.",
  "A small palette of no more than 8 distinct colours; every area is one solid colour.",
  "Thick dark-brown outlines around every shape, and every shape is closed.",
  "Every outline in the picture is exactly the same thickness — characters, objects, small details and background elements alike — with no thinner detail lines and no thicker outer edges.",
  "Big, simple shapes with minimal fine detail: no tiny specks, hatching, sketchy or thin lines.",
  "Plain pure white (#FFFFFF) background with nothing else in it and no ground shadow.",
  "Subject centred with generous white space around it.",
  "No text, letters or numbers anywhere in the image.",
].join(" ");

// The references show what the characters look like, but each is drawn in
// one pose (Hazel reading, Donguri waving) that the model otherwise
// copies into every picture — so it's told to take only their look from
// them and pose them afresh for the word.
const POSE = [
  "The reference images are only for what the characters look like, not their pose: don't copy the pose, angle or props from them.",
  "Give each character a new, natural pose that acts out this word — e.g. walking, pointing, reaching, sitting, jumping, looking up, arms out, mid-step — turned to face the action rather than standing straight on, with an expression that fits.",
  "Their arms, legs and ears can move and bend as the pose needs, while their body shape and features stay the same.",
].join(" ");

// How the characters are built, whatever they're doing — for drawing and
// for editing alike.
const ARMS =
  "No character has fingers, thumbs or hands: every arm is a short, stubby, rounded nub, just as in the reference images. Anything a character holds is pressed between its stubby arms or balanced on the end of one — never gripped with fingers.";

// Donguri, Dad Donguri, Child Donguri and Hazel have no mouth at all (see
// `mouth` in lib/word-image-characters.ts), but the model gives them a
// smile to match an expression unless told not to. Empty when none of
// `characters` is one of them.
function noMouths(characters: readonly { name: string; mouth: boolean }[]): string {
  const mouthless = characters.filter((character) => !character.mouth);
  if (mouthless.length === 0) return "";
  const names = listOf(mouthless.map((character) => character.name));
  return `${names} ${mouthless.length > 1 ? "have" : "has"} no mouth, just as in the reference image${mouthless.length > 1 ? "s" : ""}: never draw a mouth, smile, lips or teeth on ${mouthless.length > 1 ? "them" : "it"}, and show expression with the eyes, ears, arms and pose instead.`;
}

const kb = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.round(bytes / 1024)} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
const seconds = (ms: number) =>
  ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`;

type Emit = (event: WordImageEvent) => void;

// A log for one stream: each line stamped with the time since `start` and
// where it came from.
function streamLogger(emit: Emit, start: number) {
  return (source: string) =>
    (message: string, level: LogLevel = "info") =>
      emit({ type: "log", at: Date.now() - start, level, source, message });
}

// The word in English only — the prompts never get the other language, so
// the model can't paint it in or be pulled off course by it. That's the
// term in a course teaching English (en-for-ja), and the translation in one
// for English speakers (yue-for-en, fr-for-en); a course with neither side
// in English falls back to the translation.
export async function wordAndCharacters(
  wordId: string,
  characterIds: WordImageCharacterId[],
) {
  const word = await prisma.word.findUnique({
    where: { id: wordId },
    select: {
      term: true,
      translation: true,
      wordType: true,
      category: { select: { name: true } },
      languageDeck: {
        select: {
          title: true,
          course: { select: { targetLanguage: true } },
        },
      },
    },
  });
  if (!word) throw new Error("Word not found.");
  const { targetLanguage } = word.languageDeck.course;
  const english = targetLanguage === "en" ? plainTerm(word.term) : word.translation;
  const characters = WORD_IMAGE_CHARACTERS.filter((character) =>
    characterIds.includes(character.id),
  );
  // Which sense of the word to draw — "March" in Time, Numbers &
  // Measurement is the month, not marching: the word's category (or its
  // deck's title, without one) and its part of speech.
  const topic = word.category?.name ?? word.languageDeck.title;
  const partOfSpeech = word.wordType?.replace(/_/g, " ") ?? null;
  const meaning = `Here "${english}" is ${partOfSpeech ? `${/^[aeiou]/i.test(partOfSpeech) ? "an" : "a"} ${partOfSpeech} ` : "a word "}from the "${topic}" topic: draw that meaning of it, not any other meaning the word can have.`;
  return { word: { english, topic, partOfSpeech, meaning }, characters };
}

// "Donguri", "Donguri and Charles Duck", "Donguri, Charles Duck and the Rabbit".
function listOf(names: string[]) {
  return names.length < 2
    ? names.join("")
    : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

function subjectLabel(term: string, characters: { name: string }[]) {
  return characters.length
    ? `${listOf(characters.map((character) => character.name))} illustrating "${term}"`
    : `"${term}"`;
}

// The character's artwork as a PNG on white, at the picture's size — the
// image API takes PNG, WebP or JPEG (not SVG), a flat white background
// matches the one asked for in the prompt, and a smaller reference is
// fewer input tokens. Fetched from the site's own /public rather than read
// off disk, since /public isn't bundled into serverless functions.
async function characterReference(
  origin: string,
  src: string,
  side: number,
  log: TraceLog,
  signal: AbortSignal,
) {
  const response = await fetch(`${origin}${src}`, { signal });
  if (!response.ok)
    throw new Error(`Couldn't load the character image (${response.status}).`);
  const original = Buffer.from(await response.arrayBuffer());
  const { width, height, format } = await sharp(original).metadata();

  const png = await sharp(original)
    .resize(side, side, { fit: "inside" })
    .flatten({ background: "#ffffff" })
    .png()
    .toBuffer();
  log(
    `Reference ${src}: ${width}×${height} ${format}, ${kb(original.length)} → ${kb(png.length)} PNG on white (max ${side}px)`,
  );

  return toFile(png, "character.png", { type: "image/png" });
}

// Step one on the deck page: draws a picture for a word from its term and
// translation — starring whichever characters are in `characterIds`, framed
// the way `sceneId` says (see WORD_IMAGE_SCENES), or by `customScene`, the
// admin's own description, when that's given — and sends it back to be looked at (and redrawn, if it's not right)
// before any SVGs are made from it (see traceWordPicture). Progress goes
// through `emit` as it happens (see the streaming route that calls this).
// `signal` is the admin pressing Stop or closing the window.
export async function generateWordPicture(
  {
    wordId,
    characterIds,
    sceneId,
    customScene,
    face,
    imageModel,
    quality,
    origin,
    signal,
  }: {
    wordId: string;
    characterIds: WordImageCharacterId[];
    sceneId: WordImageSceneId;
    customScene: string;
    // With no characters: whether the thing drawn gets a cute face, as the
    // style reference has. Off only keeps faces off things that don't have
    // them — an animal or person still has its own. Characters have their
    // own faces either way.
    face: boolean;
    imageModel: ImageModel;
    quality: ImageQuality;
    origin: string;
    signal: AbortSignal;
  },
  emit: Emit,
) {
  const start = Date.now();
  const logger = streamLogger(emit, start);
  const log = logger("Setup");

  if (!process.env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY isn't set.");

  const { word, characters } = await wordAndCharacters(wordId, characterIds);
  log(`Word: "${word.english}" (English only goes into the prompt)`);
  log(
    `Meaning: ${word.partOfSpeech ?? "no part of speech set"}, from "${word.topic}"`,
  );
  log(
    characters.length
      ? `Characters: ${listOf(characters.map((character) => character.name))}`
      : "No characters — drawing the word on its own",
  );
  const preset =
    WORD_IMAGE_SCENES.find((candidate) => candidate.id === sceneId) ??
    WORD_IMAGE_SCENES[0];
  const custom = `Show this scene: "${customScene}", in a way that makes the word's meaning obvious at a glance.`;
  const scene = customScene
    ? {
        name: `Custom — "${customScene}"`,
        withCharacter: custom,
        withoutCharacter: custom,
      }
    : preset;
  log(`Scene: ${scene.name}`);

  const subject = characters.length
    ? [
        `Draw ${listOf(characters.map((character) => character.description))}${characters.length > 1 ? ", together" : ""}, illustrating the English word "${word.english}" for a language-learning flashcard.`,
        word.meaning,
        characters.length > 1
          ? `${scene.withCharacter.replaceAll("The character is", "The characters are").replaceAll("the character", "the characters")} Every one of them is in the picture.`
          : scene.withCharacter,
        characters.length > 1
          ? `The reference images are, in order: ${listOf(characters.map((character) => character.name))}. Keep each character's look exactly as in its reference: the same shape, proportions, colours, face and outline style.`
          : "Keep the character's look exactly as in the reference image: the same shape, proportions, colours, face and outline style.",
        POSE,
        ARMS,
        noMouths(characters),
      ]
        .filter(Boolean)
        .join(" ")
    : [
        `A simple, friendly illustration of the English word "${word.english}" for a language-learning flashcard.`,
        word.meaning,
        scene.withoutCharacter,
        `The reference image is only a guide to the style: draw "${word.english}" in the same style — the same outline weight and colour, flat colours, simple rounded shapes and cute, friendly look — but don't draw what's in the reference image or copy its subject.`,
        face
          ? "Give the main object a simple cute face like the reference's: two small dot eyes and a little smile."
          : "Don't add faces to things that don't have them: objects, food, plants, buildings, vehicles and places have no eyes, mouth or expression. Anything that really has a face — an animal, a bird, a person — keeps its normal face, drawn simply in the same style. The reference's face belongs to its subject, not the style.",
      ].join(" ");
  const imageLog = logger("Image");
  const references = await Promise.all(
    (characters.length
      ? characters.map((character) => character.src)
      : [STYLE_REFERENCE_SRC]
    ).map((src) =>
      characterReference(origin, src, imageModel.side, imageLog, signal),
    ),
  );
  await drawImage({
    prompt: `${subject} ${VECTOR_STYLE}`,
    images: references,
    what: references.length
      ? `draw from ${references.length} reference${references.length > 1 ? "s" : ""} (images.edit)`
      : "draw (images.generate)",
    imageModel,
    quality,
    log: imageLog,
    signal,
    emit,
  });
}

// Changes the picture already drawn for a word, as the admin describes in
// `instruction` ("make the hospital bigger", "add a red cross"), instead of
// drawing a new one: the picture goes back to the image model as the image
// to edit, followed by the references of the characters in it, so they
// stay on-model. Reported through `emit` like generateWordPicture.
export async function editWordPicture(
  {
    wordId,
    characterIds,
    png: picture,
    instruction,
    imageModel,
    quality,
    origin,
    signal,
  }: {
    wordId: string;
    characterIds: WordImageCharacterId[];
    png: Buffer;
    instruction: string;
    imageModel: ImageModel;
    quality: ImageQuality;
    origin: string;
    signal: AbortSignal;
  },
  emit: Emit,
) {
  const start = Date.now();
  const logger = streamLogger(emit, start);
  const log = logger("Setup");

  if (!process.env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY isn't set.");
  const { format } = await sharp(picture).metadata();
  if (format !== "png") throw new Error("That isn't a PNG.");

  const { word, characters } = await wordAndCharacters(wordId, characterIds);
  log(`Word: "${word.english}"`);
  log(`Edit: "${instruction}"`);

  const imageLog = logger("Image");
  const references = await Promise.all(
    characters.map((character) =>
      characterReference(
        origin,
        character.src,
        imageModel.side,
        imageLog,
        signal,
      ),
    ),
  );
  const prompt = [
    `The first image is a flashcard illustration of the English word "${word.english}". ${word.meaning} Edit it: ${instruction}.`,
    "Change only what that asks for. Keep everything else as it is: the composition, the characters, their poses and colours, the other objects and the background.",
    characters.length
      ? `The other images are references for the characters (in order: ${listOf(characters.map((character) => character.name))}) — use them only to keep each character's look exactly right. ${ARMS} ${noMouths(characters)}`
      : "",
    VECTOR_STYLE,
  ]
    .filter(Boolean)
    .join(" ");

  await drawImage({
    prompt,
    // Back on white, as it was drawn: a transparent background can read as
    // black to the model.
    images: [
      await toFile(
        await sharp(picture)
          .flatten({ background: "#ffffff" })
          .png()
          .toBuffer(),
        "picture.png",
        {
          type: "image/png",
        },
      ),
      ...references,
    ],
    what: `edit the picture${references.length ? ` with ${references.length} character reference${references.length > 1 ? "s" : ""}` : ""} (images.edit)`,
    imageModel,
    quality,
    log: imageLog,
    signal,
    emit,
  });
}

// Asks the image model for the picture — editing from `images` when there
// are any (the picture to change and/or character references), drawing
// from scratch otherwise — with the model and quality chosen on the page,
// at the smallest size the model takes (see IMAGE_MODELS), and sends it
// back through `emit`, with what it cost.
async function drawImage({
  prompt,
  images,
  what,
  imageModel,
  quality,
  log,
  signal,
  emit,
}: {
  prompt: string;
  images: Awaited<ReturnType<typeof toFile>>[];
  what: string;
  imageModel: ImageModel;
  quality: ImageQuality;
  log: (message: string, level?: LogLevel) => void;
  signal: AbortSignal;
  emit: Emit;
}) {
  const model = imageModel.id;
  const size = `${imageModel.side}x${imageModel.side}` as const;
  const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  // PNG out, not WebP: lossless, so there are no compression artefacts
  // to be mistaken for detail.
  const options = {
    model,
    prompt,
    size,
    quality,
    output_format: "png",
    n: 1,
  } as const;
  log(
    `Asking ${imageModel.name} to ${what} — ${size}, ${quality} quality, PNG. Prompt is ${prompt.length} characters. This usually takes 15–60s…`,
    "start",
  );
  const imageStart = Date.now();
  const response = images.length
    ? await openai.images.edit({ ...options, image: images }, { signal })
    : await openai.images.generate(options, { signal });

  const b64 = response?.data?.[0]?.b64_json;
  if (!b64) throw new Error("No image came back.");
  const drawn = Buffer.from(b64, "base64");
  const { width, height } = await sharp(drawn).metadata();
  const { usage } = response;
  log(
    `Picture received in ${seconds(Date.now() - imageStart)}: ${width}×${height}, ${kb(drawn.length)} PNG` +
      (usage
        ? ` (${usage.input_tokens} tokens in, ${usage.output_tokens} out)`
        : ""),
  );
  if (usage) {
    const usd = imageCost(imageModel, usage);
    log(`Cost: $${usd.toFixed(4)}`);
    emit({
      type: "cost",
      usd,
      estimateKey: imageEstimateKey(imageModel, quality, images.length),
    });
  }

  const { png, cleared } = await removeWhiteBackground(drawn);
  log(
    `White background made transparent: ${Math.round(cleared * 100)}% of the picture — ${kb(png.length)} PNG`,
    "done",
  );
  emit({
    type: "png",
    dataUrl: `data:image/png;base64,${png.toString("base64")}`,
    bytes: png.length,
  });
}

// Step two: ChatGPT redraws the picture the admin approved as an SVG (see
// traceWithChatGpt), reported through `emit` once it's ready. Nothing is
// saved here; the deck page chooses it (see chooseGeneratedWordImage).
// `signal` is Stop.
export async function traceWordPicture(
  {
    wordId,
    characterIds,
    png,
    svgModel,
    signal,
  }: {
    wordId: string;
    characterIds: WordImageCharacterId[];
    png: Buffer;
    svgModel: SvgModel;
    signal: AbortSignal;
  },
  emit: Emit,
) {
  const start = Date.now();
  const logger = streamLogger(emit, start);

  const { word, characters } = await wordAndCharacters(wordId, characterIds);
  const { width = 0, height = 0, format } = await sharp(png).metadata();
  if (format !== "png") throw new Error("That isn't a PNG.");
  logger("Setup")(`Picture is ${width}×${height}`);
  if (signal.aborted) return;

  const log = logger("ChatGPT");
  log("Started", "start");
  const traced = await traceWithChatGpt(png, subjectLabel(word.english, characters), {
    log: (message) => log(message),
    signal,
    model: svgModel.id,
    onUsage: (usage) => {
      const usd = svgCost(svgModel, usage);
      log(`Cost: $${usd.toFixed(4)}`);
      emit({ type: "cost", usd, estimateKey: svgEstimateKey(svgModel) });
    },
  });
  const result: SvgResult =
    signal.aborted && !traced.ok ? { ok: false, error: "Stopped." } : traced;
  if (result.ok) {
    log(
      `Done in ${seconds(result.ms)}: ${result.paths} paths, ${kb(result.bytes)}`,
      "done",
    );
  } else {
    log(`Failed: ${result.error}`, "error");
  }
  emit({ type: "svg", key: "chatgpt", result });
}
