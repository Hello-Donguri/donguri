import Link from "next/link";
import { Logo } from "@/components/logo";
import { LanguageSelector } from "@/components/i18n/language-selector";
import { PageTitle, PageSubtitle } from "@/components/ui/page-heading";
import { FallingLeaf } from "@/components/landing/falling-leaf";
import PeeringDonguriAcorn from "@/components/auth/peering-donguri";
import { Text } from "@/components/ui/text";

type AuthCardProps = {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: { text: string; linkText: string; href: string };
};

export function AuthCard({ title, subtitle, children, footer }: AuthCardProps) {
  return (
    <div className="relative isolate flex min-h-screen flex-col items-center justify-center overflow-hidden bg-washi px-6 py-12">
      {/* Leaves drift down the whole page, behind everything (-z-10 inside
          this isolated stack, so they stay above the page background). */}
      <div aria-hidden className="absolute inset-0 -z-10">
        <FallingLeaf className="top-0" />
      </div>
      <div className="mb-8 flex items-center gap-3">
        <Logo />
        <LanguageSelector />
      </div>
      <div className="w-full max-w-sm rounded-2xl border border-card-border bg-washi-soft p-8 shadow-sm">
        <PageTitle>{title}</PageTitle>
        <PageSubtitle className="text-sm">{subtitle}</PageSubtitle>
        <div className="mt-6 relative">
          {/* <img
            src="/images/donguri-peering.webp"
            alt="Coming Soon"
            className="absolute h-52 -right-33"
          /> 
          <*/}
          {/* Decorative, and it overlaps the first buttons: w-auto shrinks
              its box to the drawing (the SVG's own width is 434), and
              pointer-events-none lets clicks through to what's under it. */}
          <PeeringDonguriAcorn className="pointer-events-none absolute h-52 w-auto -right-33" />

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
