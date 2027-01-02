"use client";

import { useEffect, useState } from "react";
import { Check, Coins, Lightbulb, Loader2, Maximize2 } from "lucide-react";
import { WORD_IMAGE_CHARACTERS, type WordImageCharacterId } from "@/lib/word-image-characters";
import {
  CUSTOM_SCENE_ID,
  CUSTOM_SCENE_MAX_CHARS,
  CUSTOM_SCENE_MAX_WORDS,
  WORD_IMAGE_SCENES,
  type WordImageSceneId,
} from "@/lib/word-image-scenes";
import { SAVE_BATCH_BYTES, SAVE_BATCH_MAX, type WordImageEvent } from "@/lib/generated-word-image";
import { chooseGeneratedWordImages } from "@/lib/actions/word-media";
import type { WordImageIdea } from "@/lib/word-image-ideas";
import {
  DEFAULT_IMAGE_MODEL,
  DEFAULT_IMAGE_QUALITY,
  DEFAULT_SVG_MODEL,
  FALLBACK_EXCHANGE_RATES,
  IMAGE_MODELS,
  IMAGE_QUALITIES,
  SVG_MODELS,
  estimateImageCost,
  estimateSvgCost,
  formatCost,
  imageEstimateKey,
  parseImageModel,
  parseImageQuality,
  parseSvgModel,
  svgEstimateKey,
  type ExchangeRates,
  type ImageModelId,
  type ImageQuality,
  type SvgModelId,
} from "@/lib/word-image-models";
import { useTranslations } from "@/components/i18n/locale-provider";
import { cn } from "@/lib/utils";
import { Text } from "@/components/ui/text";

// What the single-word image window (GenerateWordImage) and the course
// page's batch window (BatchWordImages) share: the settings — characters,
// scene, models — the cost shown for them, and reading the generation
// streams.

// A light checkerboard behind pictures, so their transparent background
// shows as transparent rather than as white — an SVG pattern, not a
// gradient.
export const CHECKERBOARD = {
  backgroundColor: "#ffffff",
  backgroundImage:
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16'%3E%3Cpath d='M0 0h8v8H0zM8 8h8v8H8z' fill='%23e8e8e8'/%3E%3C/svg%3E\")",
};

export const SELECT_CLASS =
  "h-9 min-w-0 rounded-full border border-sumi/15 bg-washi px-3 text-sm font-normal text-sumi outline-none focus:border-ai/50 focus:ring-2 focus:ring-ai-soft disabled:opacity-60";

export function formatBytes(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

// Reads one of the word-picture streams (see app/api/admin/word-images),
// one JSON event per line, handing each to `onEvent` as it arrives.
// Saves many chosen SVGs as their words' images, as few calls as possible
// (see chooseGeneratedWordImages) rather than one per word — each call
// packed by size, so a run of small SVGs goes in one. `onBatch` hears how
// each call went, as it lands; the reasons for any that didn't save come
// back, by word.
export async function saveSvgsInBatches(
  images: { wordId: string; svg: string }[],
  signal: AbortSignal,
  onBatch: (wordIds: string[], errors: Record<string, string>) => void,
) {
  const batches: { wordId: string; svg: string }[][] = [];
  let bytes = 0;
  for (const image of images) {
    // Escaping in the request can roughly double an SVG's size.
    const size = image.svg.length * 2;
    const last = batches[batches.length - 1];
    if (!last || last.length >= SAVE_BATCH_MAX || bytes + size > SAVE_BATCH_BYTES) {
      batches.push([image]);
      bytes = size;
    } else {
      last.push(image);
      bytes += size;
    }
  }

  const errors: Record<string, string> = {};
  for (const batch of batches) {
    if (signal.aborted) break;
    const wordIds = batch.map((image) => image.wordId);
    let batchErrors: Record<string, string>;
    try {
      batchErrors = (await chooseGeneratedWordImages(batch)).errors;
    } catch {
      batchErrors = Object.fromEntries(wordIds.map((id) => [id, "Couldn't save. Try again."]));
    }
    Object.assign(errors, batchErrors);
    onBatch(wordIds, batchErrors);
  }
  return errors;
}

// Ten prompt ideas for a word, from the ideas route (see
// suggestWordImageIdeas) — fetched directly, so a group's run side by side.
export async function fetchWordImageIdeas(
  wordId: string,
  noCharacters: boolean,
): Promise<{ ideas: WordImageIdea[]; usd: number } | { error: string }> {
  try {
    const response = await fetch("/api/admin/word-images/ideas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ wordId, noCharacters }),
    });
    const result = (await response.json().catch(() => null)) as
      | { ideas: WordImageIdea[]; usd: number }
      | { error: string }
      | null;
    if (!result) return { error: "Couldn't come up with ideas." };
    if (!response.ok && !("error" in result)) return { error: "Couldn't come up with ideas." };
    return result;
  } catch {
    return { error: "Couldn't come up with ideas." };
  }
}

export async function readStream(
  url: string,
  body: object,
  signal: AbortSignal,
  onEvent: (event: WordImageEvent) => void,
) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok || !response.body) {
    const error = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(error?.error ?? `Request failed (${response.status}).`);
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffered = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffered += value;
    const lines = buffered.split("\n");
    buffered = lines.pop() ?? "";
    for (const line of lines) if (line.trim()) onEvent(JSON.parse(line) as WordImageEvent);
  }
}

// The models chosen last time, and what each kind of call actually cost
// last time (see WordImageEvent's "cost"), kept in this browser — a
// convenience only, so storage being unavailable just means the defaults
// and rough estimates. Shared by both windows, so a choice made in one
// carries to the other.
const MODELS_STORAGE_KEY = "word-image-models";
const COSTS_STORAGE_KEY = "word-image-costs";

export type ModelChoice = { imageModel: ImageModelId; quality: ImageQuality; svgModel: SvgModelId };

function readStored(key: string): Record<string, unknown> {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "{}") as unknown;
    return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function writeStored(key: string, value: object) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

// A window's model settings, what things cost, and what it's spent.
// `open` is called as the window opens: it loads the stored choices and
// costs, starts the spend from zero and fetches today's exchange rates.
export function useWordImageSettings() {
  const [models, setModels] = useState<ModelChoice>({
    imageModel: DEFAULT_IMAGE_MODEL,
    quality: DEFAULT_IMAGE_QUALITY,
    svgModel: DEFAULT_SVG_MODEL,
  });
  const [lastCosts, setLastCosts] = useState<Record<string, number>>({});
  const [rates, setRates] = useState<ExchangeRates>(FALLBACK_EXCHANGE_RATES);
  // What this window has spent on OpenAI since it was opened.
  const [spent, setSpent] = useState(0);

  const chooseModels = (change: Partial<ModelChoice>) => {
    const next = { ...models, ...change };
    setModels(next);
    writeStored(MODELS_STORAGE_KEY, next);
  };

  // GPT Image 2 on low quality and Sol for the ChatGPT SVG.
  const usingRecommended =
    models.imageModel === DEFAULT_IMAGE_MODEL &&
    models.quality === DEFAULT_IMAGE_QUALITY &&
    models.svgModel === DEFAULT_SVG_MODEL;
  const useRecommended = () =>
    chooseModels({ imageModel: DEFAULT_IMAGE_MODEL, quality: DEFAULT_IMAGE_QUALITY, svgModel: DEFAULT_SVG_MODEL });

  const open = () => {
    const stored = readStored(MODELS_STORAGE_KEY);
    setModels({
      imageModel: parseImageModel(stored.imageModel).id,
      quality: parseImageQuality(stored.quality),
      svgModel: parseSvgModel(stored.svgModel).id,
    });
    const costs = readStored(COSTS_STORAGE_KEY);
    setLastCosts(
      Object.fromEntries(Object.entries(costs).filter((entry): entry is [string, number] => typeof entry[1] === "number")),
    );
    setSpent(0);
    fetch("/api/admin/exchange-rates")
      .then((response) => (response.ok ? (response.json() as Promise<ExchangeRates>) : null))
      .then((loaded) => {
        if (loaded?.gbp && loaded.jpy) setRates(loaded);
      })
      .catch(() => {});
  };

  // A call's actual cost, from a stream's "cost" event.
  const recordCost = (event: Extract<WordImageEvent, { type: "cost" }>) => {
    setSpent((current) => current + event.usd);
    setLastCosts((current) => {
      const next = { ...current, [event.estimateKey]: event.usd };
      writeStored(COSTS_STORAGE_KEY, next);
      return next;
    });
  };

  const imageModel = parseImageModel(models.imageModel);
  const svgModel = parseSvgModel(models.svgModel);

  // What drawing one picture should cost with `inputImages` going in
  // (character references, plus the picture for an edit), and one ChatGPT
  // SVG — what it really cost last time when that's known.
  const imageCostFor = (inputImages: number) => {
    const last = lastCosts[imageEstimateKey(imageModel, models.quality, inputImages)];
    return { usd: last ?? estimateImageCost(imageModel, models.quality, inputImages), measured: last !== undefined };
  };
  const lastSvgCost = lastCosts[svgEstimateKey(svgModel)];
  const svgCostEach = { usd: lastSvgCost ?? estimateSvgCost(svgModel), measured: lastSvgCost !== undefined };

  return {
    models,
    imageModel,
    svgModel,
    chooseModels,
    usingRecommended,
    useRecommended,
    rates,
    spent,
    open,
    recordCost,
    imageCostFor,
    svgCostEach,
    format: (usd: number) => formatCost(usd, rates),
  };
}

export type WordImageSettings = ReturnType<typeof useWordImageSettings>;

// The window's spend so far, large, in its header.
export function SpendBadge({ settings, label }: { settings: WordImageSettings; label?: string }) {
  const t = useTranslations();
  return (
    <div
      aria-live="polite"
      className="ml-auto flex shrink-0 items-center gap-2 rounded-full border border-kin/40 bg-kin/15 py-1.5 pr-4 pl-2"
    >
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-kin/30 text-acorn">
        <Coins aria-hidden className="h-4 w-4" />
      </span>
      <span className="flex flex-col leading-tight">
        <span className="text-[10px] font-semibold tracking-wide text-sumi-soft uppercase">
          {label ?? t("admin_category_words.cost_spent_label", "Spent this window")}
        </span>
        <span className="font-nunito text-lg font-extrabold tabular-nums text-sumi">{settings.format(settings.spent)}</span>
      </span>
    </div>
  );
}

// Under a model select: what one call should cost.
export function CostEstimate({ settings, cost }: { settings: WordImageSettings; cost: { usd: number; measured: boolean } }) {
  const t = useTranslations();
  return (
    <span className="font-normal text-sumi-soft">
      {cost.measured
        ? t("admin_category_words.cost_last", "≈ {{cost}} each (last time)", { cost: settings.format(cost.usd) })
        : t("admin_category_words.cost_estimate", "≈ {{cost}} each (estimate)", { cost: settings.format(cost.usd) })}
    </span>
  );
}

// The characters to put in the picture, as chips.
export function CharacterPicker({
  value,
  onChange,
  disabled,
}: {
  value: WordImageCharacterId[];
  onChange: (ids: WordImageCharacterId[]) => void;
  disabled: boolean;
}) {
  const t = useTranslations();
  const toggle = (id: WordImageCharacterId) =>
    onChange(value.includes(id) ? value.filter((other) => other !== id) : [...value, id]);

  return (
    <fieldset disabled={disabled} className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-xs font-semibold text-sumi-soft">
        {t("admin_category_words.characters", "Characters")}
      </legend>
      <div className="flex flex-wrap gap-1.5">
        {WORD_IMAGE_CHARACTERS.map((character) => {
          const checked = value.includes(character.id);
          return (
            <label
              key={character.id}
              className={cn(
                "flex cursor-pointer items-center gap-1.5 rounded-full border py-1 pr-3 pl-1 text-xs font-semibold transition has-disabled:cursor-not-allowed has-disabled:opacity-60 has-focus-visible:ring-2 has-focus-visible:ring-ai-soft",
                checked ? "border-ai bg-ai-soft text-ai-dark" : "border-sumi/15 bg-washi text-sumi hover:border-ai/40",
              )}
            >
              <input type="checkbox" checked={checked} onChange={() => toggle(character.id)} className="sr-only" />
              {/* eslint-disable-next-line @next/next/no-img-element -- a small local thumbnail. */}
              <img src={character.src} alt="" loading="lazy" className="h-6 w-6 rounded-full bg-white object-contain" />
              {character.name}
              {checked && <Check aria-hidden className="h-3 w-3" strokeWidth={3} />}
            </label>
          );
        })}
      </div>
      {value.length === 0 && (
        <Text variant="caption">
          {t("admin_category_words.no_characters", "No characters — just the word, drawn in the style of the cheese picture.")}
        </Text>
      )}
    </fieldset>
  );
}

export type SceneChoice = WordImageSceneId | typeof CUSTOM_SCENE_ID;

// How the picture shows the word: a preset, or (unless `allowCustom` is
// off) the admin's own description.
export function ScenePicker({
  sceneId,
  onSceneChange,
  customScene,
  onCustomSceneChange,
  disabled,
  allowCustom = true,
}: {
  sceneId: SceneChoice;
  onSceneChange: (id: SceneChoice) => void;
  customScene: string;
  onCustomSceneChange: (value: string) => void;
  disabled: boolean;
  allowCustom?: boolean;
}) {
  const t = useTranslations();
  const customSceneWords = customScene.trim().split(/\s+/).filter(Boolean).length;

  return (
    <>
      <label className="flex flex-col gap-1.5 text-xs font-semibold text-sumi-soft">
        {t("admin_category_words.scene", "Scene")}
        <select
          value={sceneId}
          onChange={(event) => onSceneChange(event.target.value as SceneChoice)}
          disabled={disabled}
          className={SELECT_CLASS}
        >
          {WORD_IMAGE_SCENES.map((scene) => (
            <option key={scene.id} value={scene.id}>
              {scene.name}
            </option>
          ))}
          {allowCustom && <option value={CUSTOM_SCENE_ID}>{t("admin_category_words.scene_custom", "Custom…")}</option>}
        </select>
      </label>

      {allowCustom && sceneId === CUSTOM_SCENE_ID && (
        <label className="flex flex-col gap-1 text-xs font-semibold text-sumi-soft">
          <span className="sr-only">{t("admin_category_words.scene_custom_label", "Describe the scene")}</span>
          <textarea
            value={customScene}
            // Anything past the word limit isn't taken — a paste that runs
            // over keeps its first words.
            onChange={(event) => {
              const next = event.target.value;
              const words = next.trim().split(/\s+/).filter(Boolean);
              onCustomSceneChange(
                words.length <= CUSTOM_SCENE_MAX_WORDS ? next : words.slice(0, CUSTOM_SCENE_MAX_WORDS).join(" "),
              );
            }}
            maxLength={CUSTOM_SCENE_MAX_CHARS}
            rows={2}
            disabled={disabled}
            autoComplete="off"
            placeholder={t("admin_category_words.scene_custom_placeholder", "e.g. running late for the bus")}
            className="resize-none rounded-xl border border-sumi/15 bg-washi px-3 py-2 text-sm font-normal text-sumi outline-none placeholder:text-sumi-soft/50 focus:border-ai/50 focus:ring-2 focus:ring-ai-soft disabled:opacity-60"
          />
          <span className="self-end font-normal tabular-nums">
            {t("admin_category_words.scene_custom_count", "{{count}}/{{max}} words", {
              count: customSceneWords,
              max: CUSTOM_SCENE_MAX_WORDS,
            })}
          </span>
        </label>
      )}
    </>
  );
}

// The nudge towards the cheap settings, while anything else is chosen.
export function RecommendedModelsNote({ settings, disabled }: { settings: WordImageSettings; disabled: boolean }) {
  const t = useTranslations();
  if (settings.usingRecommended) return null;
  return (
    <div className="flex items-start gap-2 rounded-xl border border-ai/30 bg-ai-soft px-3 py-2 text-xs text-sumi">
      <Lightbulb aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ai-dark" />
      <div className="flex min-w-0 flex-col gap-1.5">
        <Text variant="body" tone="inherit">
          {t(
            "admin_category_words.models_recommendation",
            "Use GPT Image 2 on Low quality and GPT-6.2 Sol for the ChatGPT SVG — good enough for tracing, for a fraction of the cost.",
          )}
        </Text>
        <button
          type="button"
          onClick={settings.useRecommended}
          disabled={disabled}
          className="w-fit rounded-lg bg-matcha px-3 py-1 text-[11px] font-semibold text-washi transition hover:bg-matcha-dark disabled:opacity-60"
        >
          {t("admin_category_words.models_use_recommended", "Use recommended")}
        </button>
      </div>
    </div>
  );
}

// The image model and quality, with what a picture costs drawn with
// `inputImages` reference images.
export function ImageModelPicker({
  settings,
  disabled,
  inputImages,
}: {
  settings: WordImageSettings;
  disabled: boolean;
  inputImages: number;
}) {
  const t = useTranslations();
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
      <label className="flex min-w-0 flex-col gap-1.5 text-xs font-semibold text-sumi-soft">
        {t("admin_category_words.image_model", "Image model")}
        <select
          value={settings.models.imageModel}
          onChange={(event) => settings.chooseModels({ imageModel: event.target.value as ImageModelId })}
          disabled={disabled}
          className={SELECT_CLASS}
        >
          {IMAGE_MODELS.map((model) => (
            <option key={model.id} value={model.id}>
              {model.id === DEFAULT_IMAGE_MODEL
                ? t("admin_category_words.model_recommended", "{{name}} (recommended)", { name: model.name })
                : model.name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1.5 text-xs font-semibold text-sumi-soft">
        {t("admin_category_words.image_quality", "Quality")}
        <select
          value={settings.models.quality}
          onChange={(event) => settings.chooseModels({ quality: event.target.value as ImageQuality })}
          disabled={disabled}
          className={SELECT_CLASS}
        >
          {IMAGE_QUALITIES.map((quality) => (
            <option key={quality} value={quality}>
              {quality === "low"
                ? t("admin_category_words.quality_low_recommended", "Low (recommended)")
                : quality === "medium"
                  ? t("admin_category_words.quality_medium", "Medium")
                  : t("admin_category_words.quality_high", "High")}
            </option>
          ))}
        </select>
      </label>
      <span className="col-span-2 -mt-1 text-xs">
        <CostEstimate settings={settings} cost={settings.imageCostFor(inputImages)} />
      </span>
    </div>
  );
}

// Which model writes the ChatGPT SVG.
export function SvgModelPicker({ settings, disabled }: { settings: WordImageSettings; disabled: boolean }) {
  const t = useTranslations();
  return (
    <label className="flex flex-col gap-1.5 text-xs font-semibold text-sumi-soft">
      {t("admin_category_words.svg_model", "ChatGPT SVG")}
      <select
        value={settings.models.svgModel}
        onChange={(event) => settings.chooseModels({ svgModel: event.target.value as SvgModelId })}
        disabled={disabled}
        className={SELECT_CLASS}
      >
        {SVG_MODELS.map((model) => (
          <option key={model.id} value={model.id}>
            {model.id === DEFAULT_SVG_MODEL
              ? t("admin_category_words.model_recommended", "{{name}} (recommended)", { name: model.name })
              : model.name}
          </option>
        ))}
      </select>
      <CostEstimate settings={settings} cost={settings.svgCostEach} />
    </label>
  );
}

// With no characters: whether the drawn thing gets a cute face, like the
// style reference's (off by default — an animal or person keeps its own
// face either way). Shown only then — characters have their own faces.
export function FaceToggle({
  value,
  onChange,
  disabled,
}: {
  value: boolean;
  onChange: (value: boolean) => void;
  disabled: boolean;
}) {
  const t = useTranslations();
  return (
    <label className="-mt-1 flex w-fit cursor-pointer items-center gap-2 text-xs font-semibold text-sumi has-disabled:cursor-not-allowed has-disabled:opacity-60">
      <input
        type="checkbox"
        role="switch"
        checked={value}
        onChange={(event) => onChange(event.target.checked)}
        disabled={disabled}
        className="peer sr-only"
      />
      <span
        aria-hidden
        className="relative h-5 w-9 shrink-0 rounded-full bg-sumi/20 transition peer-checked:bg-ai peer-focus-visible:ring-2 peer-focus-visible:ring-ai-soft after:absolute after:top-0.5 after:left-0.5 after:h-4 after:w-4 after:rounded-full after:bg-washi after:shadow-sm after:transition peer-checked:after:translate-x-4"
      />
      {t("admin_category_words.cute_face", "Cute face on the object")}
    </label>
  );
}

// In place of a picture that's on its way: a pulsing panel with a big
// spinner, what's happening, how long it's been going and the latest line
// from its log — so it's obvious it's working, not stuck. Over a picture
// already there (`overlay`), it's see-through, so the picture shows behind.
export function LoadingPicture({
  label,
  activity,
  startedAt,
  overlay = false,
  compact = false,
}: {
  label: string;
  activity?: string | null;
  startedAt?: number | null;
  overlay?: boolean;
  compact?: boolean;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);
  const seconds = startedAt ? Math.max(0, Math.floor((now - startedAt) / 1000)) : null;

  return (
    <div
      role="status"
      className={cn(
        "flex h-full w-full flex-col items-center justify-center gap-2 p-3 text-center",
        overlay ? "absolute inset-0 bg-washi/80" : "animate-pulse bg-ai-soft",
      )}
    >
      <Loader2 aria-hidden className={cn("animate-spin text-ai", compact ? "h-6 w-6" : "h-10 w-10")} />
      <span className={cn("font-nunito font-extrabold text-ai-dark", compact ? "text-xs" : "text-sm")}>
        {label}
        {seconds !== null && <span className="ml-1.5 font-semibold tabular-nums text-sumi-soft">{seconds}s</span>}
      </span>
      {activity && (
        <span className={cn("line-clamp-2 max-w-full text-sumi-soft", compact ? "text-[10px]" : "text-xs")}>{activity}</span>
      )}
    </div>
  );
}

// On a preview that opens full size: a corner badge saying so.
export function FullSizeHint({ label }: { label: string }) {
  return (
    <span className="pointer-events-none absolute right-1.5 bottom-1.5 flex items-center gap-1 rounded-full bg-sumi/75 px-2 py-0.5 text-[10px] font-semibold text-washi">
      <Maximize2 aria-hidden className="h-3 w-3" />
      {label}
    </span>
  );
}
