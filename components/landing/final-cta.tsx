import Image from "next/image";
import { StartFreeButton } from "@/components/landing/start-free-button";
import type { TFunction } from "@/lib/i18n/translate";
import { Text } from "@/components/ui/text";

export function FinalCta({ t }: { t: TFunction }) {
  return (
    <section className="border-t border-card-border bg-washi-soft">
      <div className="mx-auto flex max-w-2xl flex-col items-center px-6 py-20 text-center sm:py-24">
        <Image
          src="/images/mascot.png"
          alt=""
          width={1224}
          height={1285}
          sizes="120px"
          className="h-auto w-full max-w-27.5 object-contain"
        />

        <Text variant="h1" as="h2" className="mt-6 text-3xl tracking-tight text-balance sm:text-4xl">
          {t("home.final.heading", "Your first three words are five minutes away.")}
        </Text>
        <Text variant="lead" className="mt-3 max-w-md text-pretty">
          {t(
            "home.final.subtext_free",
            "Try your first words right now, no sign-up needed. Donguri will have your first lesson ready.",
          )}
        </Text>

        <div className="mt-8">
          <StartFreeButton label={t("home.final.cta_start", "Start learning free")} className="px-10" />
        </div>
        <Text variant="caption" className="mt-3">
          {t("home.final.microcopy_free", "40 words and 20 grammar points free with an account.")}
        </Text>
      </div>
    </section>
  );
}
