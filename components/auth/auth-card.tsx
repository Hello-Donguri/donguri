import Link from "next/link";
import { Logo } from "@/components/logo";
import { LanguageSelector } from "@/components/i18n/language-selector";
import { PageTitle, PageSubtitle } from "@/components/ui/page-heading";
import { FallingLeaf } from "@/components/landing/falling-leaf";
import PeeringDonguriAcorn from "@/components/auth/peering-donguri";
import { Text } from "@/components/ui/text";
import { HUES, hueVars } from "@/components/ui/hue";
import { cn } from "@/lib/utils";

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
      <div
        style={hueVars(HUES.goldenOchre)}
        className={cn(
          "w-full rounded-4xl border-2 border-(--sticker-line) bg-raised p-5 shadow-[4px_6px_0_0_var(--sticker-line)] sm:p-8",
          wide ? "max-w-lg" : "max-w-sm",
        )}
      >
        <PageTitle className="font-black max-sm:text-xl">{title}</PageTitle>
        {/* On a phone the sign-up steps say it themselves — the room goes
            to the form, so each step fits on one screen. */}
        <PageSubtitle className={cn("text-sm", wide && "max-sm:hidden")}>
          {subtitle}
        </PageSubtitle>
        <div className="relative mt-3 sm:mt-6">
          {/* <img
            src="/images/donguri-peering.webp"
            alt="Coming Soon"
            className="absolute h-52 -right-33"
          /> 
          <*/}
          {/* Decorative, and it overlaps the first buttons: w-auto shrinks
              its box to the drawing (the SVG's own width is 434), and
              pointer-events-none lets clicks through to what's under it. */}
          {/* Not on phones or small tablets, where it would sit half off the screen behind the card. */}
          <PeeringDonguriAcorn className="pointer-events-none absolute h-52 w-auto -right-33 max-md:hidden" />

          {children}
        </div>
      </div>
      {footer && (
        <Text variant="small" className="mt-6">
          {footer.text}{" "}
          <Link
            href={footer.href}
            className="font-medium text-ai hover:text-ai-dark"
          >
            {footer.linkText}
          </Link>
        </Text>
      )}
    </div>
  );
}
