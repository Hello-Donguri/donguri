import Link from "next/link";
import type { ComponentProps } from "react";
import { HUES, hueVars } from "@/components/ui/hue";
import { cn } from "@/lib/utils";

type TextLinkProps = Omit<ComponentProps<"a">, "href"> & {
  href: string;
  // Passed on to next/link for same-site links.
  prefetch?: boolean;
  // One of the sticker hues (HUES in components/ui/hue.ts) — ocean blue
  // unless the link sits on something of another colour.
  hue?: string;
};

// A link in running text — "Forgot password?", "Already have an account?
// Log in" — in the home page's sticker colours: the hue's dark ink (its
// own colour in dark mode), with a thick underline in its lighter line
// colour that fills in with the hue on hover. Same-site links go through
// next/link; mailto: and off-site ones are a plain <a>.
export function TextLink({
  href,
  hue = HUES.oceanBlue,
  prefetch,
  className,
  style,
  children,
  ...props
}: TextLinkProps) {
  const classes = cn(
    "rounded-sm font-semibold text-(--sticker-ink) underline decoration-(color:--sticker-line-strong) [text-decoration-thickness:2px] underline-offset-[3px] transition-colors hover:decoration-(color:--sticker) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--sticker) dark:text-(--sticker)",
    className,
  );
  const styles = { ...hueVars(hue), ...style };

  if (!href.startsWith("/") || href.startsWith("//")) {
    return (
      <a href={href} className={classes} style={styles} {...props}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} prefetch={prefetch} className={classes} style={styles} {...props}>
      {children}
    </Link>
  );
}
