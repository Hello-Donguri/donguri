import { ArrowRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Looks like a button but isn't one — for the call to action inside a card
// that's already a link as a whole (the course page's Today cards, the
// dashboard's course cards), where a real <Button> can't go. The standard
// button (buttonVariants) in the hue its card sets with hueVars(), darkening
// to the hue's ink on the card's hover, with its arrow's gap growing.
export function FakeButton({
  children,
  className,
  labelClassName,
}: {
  children: React.ReactNode;
  className?: string;
  labelClassName?: string;
}) {
  return (
    <span
      className={cn(
        buttonVariants({ size: "md" }),
        "bg-(--sticker) text-white transition-[background-color,gap] hover:bg-(--sticker) group-hover:gap-3 group-hover:bg-(--sticker-ink)",
        className,
      )}
    >
      <span className={labelClassName}>{children}</span>
      <ArrowRight aria-hidden className="h-4 w-4 shrink-0" />
    </span>
  );
}
