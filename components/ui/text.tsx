import type { HTMLAttributes, ReactNode } from "react";
import { cva } from "class-variance-authority";
import { cn } from "@/lib/utils";

// Donguri's type scale. Every heading and paragraph in the app goes through
// <Text> so a style is defined once and changes everywhere.
//
//   <Text variant="h2">Your decks</Text>               → <h2>
//   <Text variant="h2" as="h3">Nested heading</Text>   → same look, <h3>
//   <Text variant="small" tone="danger">{error}</Text> → red helper text
//
// `variant` picks the look and `as` changes the element only when the
// semantics differ. Each variant sets its font family explicitly, so the
// element never changes how the text looks. Colour comes from `tone`, and
// each variant has a sensible default. Spacing and layout belong in
// `className`.
export const textVariants = cva("", {
  variants: {
    variant: {
      // Headings — Nunito.
      display: "font-nunito text-4xl font-black tracking-tight sm:text-5xl",
      h1: "font-nunito text-2xl font-extrabold",
      h2: "font-nunito text-xl font-bold",
      h3: "font-nunito text-lg font-bold",
      // Card / list-item titles at body size.
      title: "font-nunito font-semibold",
      // Small uppercase labels (inherit the family).
      section: "text-sm font-semibold uppercase tracking-wide",
      eyebrow: "text-xs font-semibold uppercase tracking-wide",
      // Body — inherits the family (Open Sans by default).
      lead: "text-lg",
      body: "",
      small: "text-sm",
      caption: "text-xs",
      micro: "text-[11px]",
    },
    tone: {
      default: "text-sumi",
      muted: "text-sumi-soft",
      danger: "text-shu",
      success: "text-matcha-dark",
      // Takes the parent's colour (e.g. text on a coloured banner).
      inherit: "",
    },
  },
});

export type TextVariant =
  | "display"
  | "h1"
  | "h2"
  | "h3"
  | "title"
  | "section"
  | "eyebrow"
  | "lead"
  | "body"
  | "small"
  | "caption"
  | "micro";

export type TextTone = "default" | "muted" | "danger" | "success" | "inherit";

type TextElement =
  | "h1"
  | "h2"
  | "h3"
  | "h4"
  | "h5"
  | "h6"
  | "p"
  | "span"
  | "div"
  | "label"
  | "legend"
  | "dt"
  | "dd"
  | "li"
  | "figcaption"
  | "blockquote";

const defaultElement: Record<TextVariant, TextElement> = {
  display: "h2",
  h1: "h1",
  h2: "h2",
  h3: "h3",
  title: "h3",
  section: "h2",
  eyebrow: "p",
  lead: "p",
  body: "p",
  small: "p",
  caption: "p",
  micro: "p",
};

const defaultTone: Record<TextVariant, TextTone> = {
  display: "default",
  h1: "default",
  h2: "default",
  h3: "default",
  title: "default",
  section: "muted",
  eyebrow: "muted",
  lead: "muted",
  body: "default",
  small: "muted",
  caption: "muted",
  micro: "muted",
};

export type TextProps = Omit<HTMLAttributes<HTMLElement>, "color"> & {
  variant?: TextVariant;
  as?: TextElement;
  tone?: TextTone;
  children?: ReactNode;
  htmlFor?: string;
};

export function Text({
  variant = "body",
  as,
  tone,
  className,
  ...props
}: TextProps) {
  const Component = (as ?? defaultElement[variant]) as "p";
  return (
    <Component
      className={cn(
        textVariants({ variant, tone: tone ?? defaultTone[variant] }),
        className,
      )}
      {...props}
    />
  );
}

/** The class string for a variant, for elements that can't be a <Text> (e.g. a <Link>). */
export function textClass(
  variant: TextVariant,
  tone?: TextTone,
  className?: string,
) {
  return cn(
    textVariants({ variant, tone: tone ?? defaultTone[variant] }),
    className,
  );
}
