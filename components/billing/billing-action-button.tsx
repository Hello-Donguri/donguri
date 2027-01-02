"use client";

import { useFormStatus } from "react-dom";
import { hueVars } from "@/components/ui/hue";
import { cn } from "@/lib/utils";

type Props = {
  action: () => Promise<void>;
  children: React.ReactNode;
  pendingText: string;
  // One of HUES — the button is a solid sticker in it.
  hue: string;
  size?: "md" | "lg";
  fullWidth?: boolean;
  className?: string;
};

// A one-button form for the billing server actions (startCheckout,
// openBillingPortal), which redirect off to Stripe — so the button shows a
// pending state while the Stripe session is being created. Styled as a
// sticker, like the home page's buttons: solid hue, dark rim, hard shadow
// that it presses into when tapped.
export function BillingActionButton({ action, ...props }: Props) {
  return (
    <form action={action} className={props.fullWidth ? "w-full" : undefined}>
      <PendingButton {...props} />
    </form>
  );
}

function PendingButton({
  children,
  pendingText,
  hue,
  size = "md",
  fullWidth,
  className,
}: Omit<Props, "action">) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      style={hueVars(hue)}
      className={cn(
        "sticker inline-flex cursor-pointer items-center justify-center gap-2 rounded-full font-nunito font-extrabold whitespace-nowrap transition hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-none disabled:cursor-wait disabled:opacity-70",
        size === "lg" ? "h-14 px-8 text-lg" : "h-11 px-5 text-sm",
        fullWidth && "w-full",
        className,
      )}
    >
      {pending ? pendingText : children}
    </button>
  );
}
