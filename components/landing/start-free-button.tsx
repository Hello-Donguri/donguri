"use client";

import { useFormStatus } from "react-dom";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTranslations } from "@/components/i18n/locale-provider";
import { startAsGuest } from "@/lib/actions/guest";
import { cn } from "@/lib/utils";

// "Start learning free" — straight into choosing a course, no sign-up (see
// startAsGuest). A form rather than a link, since it signs the visitor in
// as a guest. `note` is an optional small second line under the label
// ("No sign-up needed to start").
export function StartFreeButton(props: {
  label: string;
  note?: string;
  className?: string;
  fullWidth?: boolean;
}) {
  return (
    <form action={startAsGuest} className={cn(props.fullWidth && "w-full")}>
      <StartFreeSubmit {...props} />
    </form>
  );
}

// Signing in as a guest and setting up their first course takes a few
// seconds — longer on a phone's connection — so the button says it's on
// its way, and can't be tapped again (each tap would start another guest).
function StartFreeSubmit({
  label,
  note,
  className,
  fullWidth,
}: {
  label: string;
  note?: string;
  className?: string;
  fullWidth?: boolean;
}) {
  const t = useTranslations();
  const { pending } = useFormStatus();

  return (
    <Button
      type="submit"
      size="lg"
      fullWidth={fullWidth}
      disabled={pending}
      aria-busy={pending}
      className={cn("h-14 cursor-pointer px-8 text-base shadow-sm disabled:cursor-wait disabled:opacity-90", className)}
    >
      {pending ? (
        <>
          {/* shrink-0: beside a long label on a phone, the row would
              otherwise squeeze it to nothing. */}
          <LoaderCircle aria-hidden className="h-5 w-5 shrink-0 animate-spin" strokeWidth={2.5} />
          {t("home.hero.cta_starting", "Getting your words ready…")}
        </>
      ) : (
        <>
          {note ? (
            <span className="flex flex-col items-center leading-tight">
              <span>{label}</span>
              <span className="mt-0.5 text-xs font-medium opacity-80">{note}</span>
            </span>
          ) : (
            label
          )}
          <ArrowRight aria-hidden className="h-5 w-5" />
        </>
      )}
    </Button>
  );
}
