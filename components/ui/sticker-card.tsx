import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { hueVars } from "@/components/ui/hue";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

// A card on the profile and settings pages, in the home page's sticker
// style: a rim and hard offset shadow in a lighter shade of `hue` (one of
// HUES), its icon in a tilted sticker box beside the title. `aside` sits
// at the other end of the heading (a switch, or "Saved"). `wash` tints the
// card with the hue rather than leaving it white.
export function StickerCard({
  hue,
  icon: Icon,
  title,
  hint,
  description,
  aside,
  wash = false,
  id,
  className,
  children,
}: {
  hue: string;
  icon: LucideIcon;
  title: ReactNode;
  // Small, beside the title — e.g. "Pick as many as you like".
  hint?: ReactNode;
  description?: ReactNode;
  aside?: ReactNode;
  wash?: boolean;
  id?: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <section
      id={id}
      style={hueVars(hue)}
      className={cn(
        "flex flex-col gap-4 rounded-4xl border-2 border-(--sticker-line) p-5 shadow-[3px_4px_0_0_var(--sticker-line)] sm:p-6",
        wash ? "bg-(--sticker-wash)" : "bg-raised",
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <span className="sticker flex h-10 w-10 shrink-0 -rotate-6 items-center justify-center rounded-xl">
          <Icon aria-hidden className="h-5 w-5" strokeWidth={2.5} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-nunito text-lg leading-tight font-black text-sumi">
            {title}
            {hint && (
              <span className="block text-xs font-semibold text-sumi-soft sm:ml-2 sm:inline">
                {hint}
              </span>
            )}
          </h2>
          {description && (
            <Text variant="small" className="mt-0.5">
              {description}
            </Text>
          )}
        </div>
        {aside && <div className="shrink-0 pt-1">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

// A small pill link or button in the card's hue — "View your profile",
// "Change password", "Donguri's wardrobe".
export const STICKER_PILL =
  "sticker inline-flex items-center gap-1.5 self-start rounded-full px-3.5 py-1.5 font-nunito text-sm font-extrabold transition hover:-translate-y-0.5";
