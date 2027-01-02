import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { OAuthButtons } from "@/components/auth/oauth-buttons";
import { AccountSteps } from "@/components/auth/account-steps";
import { getTranslator } from "@/lib/i18n/server";

export const metadata: Metadata = {
  title: "Sign up — Donguri",
};

export default async function SignupPage() {
  const { t } = await getTranslator();

  return (
    <AuthCard
      wide
      title={t("auth.signup_title", "Create your account")}
      subtitle={t("auth.signup_subtitle", "Start learning today, at your own pace.")}
      footer={{
        text: t("auth.signup_footer_text", "Already have an account?"),
        linkText: t("auth.signup_footer_link", "Log in"),
        href: "/login",
      }}
    >
      {/* Google / LINE on the first step only — they skip the account
          fields, and /onboarding asks the rest. */}
      <AccountSteps mode="signup" beforeAccount={<OAuthButtons />} />
    </AuthCard>
  );
}
