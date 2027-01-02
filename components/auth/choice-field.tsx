"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Text } from "@/components/ui/text";

export type Choice<T extends string> = {
  value: T;
  label: string;
  // A second line under the label (e.g. a TOEIC band's score range).
  hint?: string;
  // A lucide icon or a glyph, shown in the choice's sticker box.
  icon?: ReactNode;
};

// One question on the sign-up and onboarding steps as a set of tappable
// sticker cards — real radio buttons (or checkboxes) underneath, so the choice is
// submitted with the form as `name` and works with the keyboard. Picked:
// the card turns solid in the step's hue with a dark rim and hard offset
// shadow, like the chosen level on the home page's deck picker. The hue
// comes from hueVars() on a parent.
export function ChoiceField<T extends string>({
  name,
  legend,
  legendHint,
  description,
  choices,
  defaultValue,
  errors,
  columns,
  tile = false,
  chips = false,
  multiple = false,
}: {
  name: string;
  legend: string;
  // A short note beside the question, on every screen size — e.g. "Pick
  // as many as you like" on a `multiple` one.
  legendHint?: string;
  description?: string;
  choices: Choice<T>[];
  // One value, or several when `multiple`.
  defaultValue?: T | T[] | null;
  errors?: string[];
  columns?: 1 | 2 | 3;
  // Small square-ish tiles — the icon over a short label — three to a
  // row, so a long set of choices takes little room on a phone.
  tile?: boolean;
  // Small rounded tiles with the icon beside the label, on an even grid
  // (three across unless `columns` says otherwise), so every row lines up
  // — the most compact, for sets of short answers.
  chips?: boolean;
  // Checkboxes rather than radios: pick as many as apply, each submitted
  // as `name`.
  multiple?: boolean;
}) {
  const picked = (value: T) =>
    Array.isArray(defaultValue) ? defaultValue.includes(value) : defaultValue === value;
  const cols = columns ?? (chips ? 3 : 2);
  return (
    <fieldset
      className="flex min-w-0 flex-col gap-1.5"
      aria-invalid={errors && errors.length > 0}
    >
      <legend className="mb-0.5 font-nunito text-sm font-extrabold text-sumi sm:mb-1">
        {legend}
        {legendHint && (
          <span className="ml-1.5 text-xs font-semibold text-sumi-soft">{legendHint}</span>
        )}
      </legend>
      {description && (
        <Text variant="caption" className="-mt-1 max-sm:hidden">
          {description}
        </Text>
      )}
      <div
        className={cn(
          "grid gap-1.5 sm:gap-2",
          cols === 1 && "grid-cols-1",
          cols === 2 && "grid-cols-2",
          cols === 3 && "grid-cols-3",
        )}
      >
        {choices.map((choice, index) => (
          <label
            key={choice.value}
            className={cn(
              "group relative flex min-w-0 cursor-pointer rounded-2xl border-2 border-(--sticker-line) bg-raised transition hover:-translate-y-0.5 hover:bg-(--sticker-wash) has-checked:border-(--sticker-ink) has-checked:bg-(--sticker) has-checked:shadow-[2px_3px_0_0_var(--sticker-ink)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--sticker)",
              chips
                ? "items-center gap-1.5 rounded-xl py-1 pr-1.5 pl-1"
                : tile
                  ? "flex-col items-center gap-1 px-1 py-1.5 text-center"
                  : "items-center gap-2 px-2 py-1.5",
            )}
          >
            <input
              type={multiple ? "checkbox" : "radio"}
              name={name}
              value={choice.value}
              defaultChecked={picked(choice.value)}
              className="sr-only"
            />
            {choice.icon && (
              <span
                className={cn(
                  "flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 [&_svg]:h-3.5 [&_svg]:w-3.5 border-(--sticker-ink) bg-(--sticker) font-nunito text-xs font-black text-white shadow-[1px_2px_0_0_var(--sticker-ink)] transition group-hover:rotate-0 group-has-checked:rotate-0 group-has-checked:border-white/40 group-has-checked:bg-white/20 group-has-checked:shadow-none",
                  chips
                    ? "h-5 w-5 [&_svg]:h-3 [&_svg]:w-3"
                    : index % 2
                      ? "rotate-6"
                      : "-rotate-6",
                )}
              >
                {choice.icon}
              </span>
            )}
            <span className="min-w-0">
              <span
                className={cn(
                  "block font-nunito leading-tight font-extrabold text-sumi group-has-checked:text-white",
                  tile || chips ? "text-xs" : "text-xs sm:text-sm",
                )}
              >
                {choice.label}
              </span>
              {choice.hint && (
                <span className="mt-0.5 block text-[10px] leading-snug font-semibold text-sumi-soft group-has-checked:text-white/85">
                  {choice.hint}
                </span>
              )}
            </span>
          </label>
        ))}
      </div>
      {errors?.map((error) => (
        <Text variant="small" tone="danger" key={error}>
          {error}
        </Text>
      ))}
    </fieldset>
  );
}
