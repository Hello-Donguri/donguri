import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { LoginForm } from "@/components/auth/login-form";
import { OAuthButtons } from "@/components/auth/oauth-buttons";
import { getTranslator } from "@/lib/i18n/server";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Log in — Donguri",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { t } = await getTranslator();
  const { error, notice } = await searchParams;
  // From an email link (see app/auth/confirm).
  const noticeText =
    notice === "confirmed"
      ? t("auth.notice_confirmed", "Your email is confirmed — log in to continue.")
      : notice === "link_invalid"
        ? t(
            "auth.notice_link_invalid",
            "That link has expired or has already been used. If you've already confirmed your email, just log in.",
          )
        : null;

  return (
    <AuthCard
      title={t("auth.login_title", "Welcome back")}
      subtitle={t("auth.login_subtitle", "Log in to continue your practice.")}
      footer={{
        text: t("auth.login_footer_text", "Don't have an account?"),
        linkText: t("auth.login_footer_link", "Sign up"),
        href: "/signup",
      }}
    >
      {noticeText && (
        <Text
          variant="small"
          role="status"
          tone={notice === "confirmed" ? "success" : "default"}
          className={cn(
            "mb-5 rounded-2xl px-4 py-3",
            notice === "confirmed" ? "bg-matcha-soft/60" : "bg-kin/15",
          )}
        >
          {noticeText}
        </Text>
      )}
      <OAuthButtons error={error === "oauth"} />
      <LoginForm />
    </AuthCard>
  );
}
