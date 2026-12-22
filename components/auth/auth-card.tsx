import { Logo } from "@/components/logo";
import { LanguageSelector } from "@/components/i18n/language-selector";
import { PageTitle, PageSubtitle } from "@/components/ui/page-heading";
import { FallingLeaf } from "@/components/landing/falling-leaf";
import PeeringDonguriAcorn from "@/components/auth/peering-donguri";
import { Text } from "@/components/ui/text";
import { HUES, hueVars } from "@/components/ui/hue";
import { cn } from "@/lib/utils";
import { TextLink } from "@/components/ui/text-link";

type AuthCardProps = {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: { text: string; linkText: string; href: string };
  // Room for the sign-up steps' choice cards.
  wide?: boolean;
};

// The card every sign-in page sits on — a comic-style sticker card like
// the dashboard's: a thick rim in Donguri's warm gold with a hard offset
// shadow.
export function AuthCard({
  title,
  subtitle,
  children,
  footer,
  wide = false,
}: AuthCardProps) {
  return (
    <div className="relative isolate flex min-h-screen flex-col items-center justify-center overflow-hidden bg-washi px-4 pt-3 pb-6 sm:px-6 sm:py-12">
      {/* Leaves drift down the whole page, behind everything (-z-10 inside
          this isolated stack, so they stay above the page background). */}
      <div aria-hidden className="absolute inset-0 -z-10">
        <FallingLeaf className="top-0" />
      </div>
      <div className="mb-3 flex items-center gap-3 sm:mb-8">
        <Logo />
        <LanguageSelector />
      </div>
      <div className={cn("relative w-full", wide ? "max-w-lg" : "max-w-sm")}>
        {/* Donguri peeking out from behind the card — drawn before it, so
            the card covers him, with his flat cut-off side (9px into the
            drawing) at the outer edge of the card's 4px shadow, so he looks
            round its edge. His paw is drawn again over the card, below.
            Decorative: w-auto shrinks his box to the drawing (the SVG's own
            width is 434). Not on phones or small tablets, where he'd be
            half off the screen. */}
        <PeeringDonguriAcorn
          aria-hidden
          className="pointer-events-none absolute top-28 left-[calc(100%-5px)] h-52 w-auto max-md:hidden"
        />
        <div
          style={hueVars(HUES.goldenOchre)}
          className="relative w-full rounded-4xl border-2 border-(--sticker-line) bg-raised p-5 shadow-[4px_6px_0_0_color-mix(in_srgb,var(--sticker)_35%,var(--washi))] sm:p-8"
        >
          <PageTitle className="font-black max-sm:text-xl">{title}</PageTitle>
          {/* On a phone the sign-up steps say it themselves — the room goes
            to the form, so each step fits on one screen. */}
          <PageSubtitle className={cn("text-sm", wide && "max-sm:hidden")}>
            {subtitle}
          </PageSubtitle>
          <div className="relative mt-3 sm:mt-6">{children}</div>
        </div>
        {/* His paw, drawn again after the card so it's over its edge —
            gripping it — while the rest of him stays behind. */}
        <PeeringDonguriAcorn
          pawOnly
          className="pointer-events-none absolute top-28 left-[calc(100%-5px)] h-52 w-auto max-md:hidden"
        />
      </div>
      {footer && (
        <Text variant="small" className="mt-6">
          {footer.text}{" "}
          <TextLink href={footer.href}>{footer.linkText}</TextLink>
        </Text>
      )}
    </div>
  );
}
