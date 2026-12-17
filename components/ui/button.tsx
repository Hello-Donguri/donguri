import Link from "next/link";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

// Solid variants pair with text-washi rather than a fixed white/black:
// washi flips paper↔ink across light/dark themes in lockstep with how
// light/dark the brand colors themselves go, so contrast holds in both.
export const buttonVariants = cva(
  // Donguri's button, from the deck library's "Start learning": a solid
  // sage-green rounded rectangle, with an outlined secondary beside it.
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-semibold transition disabled:cursor-not-allowed disabled:opacity-60",
  {
    variants: {
      variant: {
        // The default — the main action.
        primary: "bg-matcha text-washi hover:bg-matcha-dark",
        // Outlined, for the second action beside a primary one.
        secondary:
          "border border-card-border bg-washi text-sumi hover:border-matcha hover:text-matcha-dark",
        // The same outlined button, under its older name.
        outline:
          "border border-card-border bg-washi text-sumi hover:border-matcha hover:text-matcha-dark",
        // Older names for the solid green — kept so nothing breaks.
        green: "bg-matcha text-washi hover:bg-matcha-dark",
        accent: "bg-sakura text-washi hover:bg-sakura-dark",
      },
      tone: {
        neutral: "",
        danger: "",
      },
      size: {
        sm: "h-9 px-4 text-sm",
        md: "h-11 px-5",
        lg: "h-12 px-6",
      },
      fullWidth: {
        true: "w-full",
      },
    },
    compoundVariants: [
      {
        variant: ["outline", "secondary"],
        tone: "danger",
        class:
          "border-shu/30 text-shu hover:border-shu/50 hover:bg-shu/10 hover:text-shu-dark",
      },
    ],
    defaultVariants: {
      variant: "primary",
      tone: "neutral",
      size: "md",
    },
  },
);

type ButtonVariantProps = VariantProps<typeof buttonVariants>;

type CommonProps = ButtonVariantProps & {
  className?: string;
};

type ButtonAsButton = CommonProps &
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    href?: undefined;
  };

type ButtonAsLink = CommonProps &
  Omit<React.ComponentProps<typeof Link>, "className"> & {
    href: string;
  };

export type ButtonProps = ButtonAsButton | ButtonAsLink;

export function Button({
  className,
  variant,
  tone,
  size,
  fullWidth,
  ...props
}: ButtonProps) {
  const classes = cn(
    buttonVariants({ variant, tone, size, fullWidth }),
    className,
  );

  if (props.href !== undefined) {
    const { href, ...linkProps } = props as ButtonAsLink;
    return <Link href={href} className={classes} {...linkProps} />;
  }

  const { type = "button", ...buttonProps } = props as ButtonAsButton;
  return <button type={type} className={classes} {...buttonProps} />;
}
