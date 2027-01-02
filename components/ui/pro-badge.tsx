import { HUES, hueVars } from "@/components/ui/hue";
import { cn } from "@/lib/utils";

// The little gold "PRO" sticker for paying members: slapped on the header
// wordmark, and big on the membership page.
export function ProBadge({
  size = "sm",
  className,
}: {
  size?: "sm" | "lg";
  className?: string;
}) {
  return (
    <span
      style={hueVars(HUES.goldenOchre)}
      className={cn(
        "sticker inline-flex shrink-0 -rotate-6 items-center rounded-md font-nunito leading-none font-black tracking-[0.12em] uppercase",
        size === "sm"
          ? "px-1.5 py-1 text-[10px] shadow-[1px_2px_0_0_var(--sticker-line)]"
          : "rounded-lg px-2.5 py-1.5 text-sm shadow-[2px_3px_0_0_var(--sticker-line)]",
        className,
      )}
    >
      Pro
    </span>
  );
}
