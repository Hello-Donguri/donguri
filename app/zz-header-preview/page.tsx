import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { HeaderActions } from "@/components/dashboard/header-actions";
import { DevModeProvider } from "@/components/dashboard/dev-mode-context";
import { LevelsProvider } from "@/components/levels/levels-provider";

// TEMPORARY visual check — delete.
export default function Page() {
  return (
    <Suspense>
      <LevelsProvider>
        <DevModeProvider>
          <div className="min-h-screen bg-washi">
            {[{ s: 1, t: 8640 }, { s: 0, t: 0 }].map((v) => (
              <header key={v.s} className="relative z-50 border-b border-header-border bg-header">
                <div className="mx-auto flex max-w-360 items-center justify-between px-4 py-3 sm:px-6 sm:py-4">
                  <Logo wordmarkClassName="sr-only md:not-sr-only" />
                  <HeaderActions
                    profile={{ fullName: "Test User", email: "t@example.com", role: "admin", isGuest: false }}
                    outfit={[]}
                    streaks={{ x: v.s }}
                    xp={1142}
                    studySeconds={v.t}
                  />
                </div>
              </header>
            ))}
          </div>
        </DevModeProvider>
      </LevelsProvider>
    </Suspense>
  );
}
