import { cookies, headers } from "next/headers";
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale, type Locale } from "./config";

// The visitor's choice from the language selector (the cookie) wins;
// without one, it's Japanese for browsers that prefer Japanese, then for
// anyone visiting from Japan (by Vercel's IP lookup — a browser set to
// English is common there), and English for everyone else.
export async function getLocale(): Promise<Locale> {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  const value = cookieStore.get(LOCALE_COOKIE)?.value;
  if (isLocale(value)) return value;

  if (prefersJapanese(headerStore.get("accept-language"))) return "ja";
  if (headerStore.get("x-vercel-ip-country")?.toUpperCase() === "JP") return "ja";
  return DEFAULT_LOCALE;
}

// Whether the browser's most preferred language is Japanese, from its
// Accept-Language header — e.g. "ja,en-US;q=0.9" yes, "en-US,ja;q=0.8" no.
function prefersJapanese(acceptLanguage: string | null): boolean {
  if (!acceptLanguage) return false;

  let best: { tag: string; q: number } | null = null;
  for (const part of acceptLanguage.split(",")) {
    const [rawTag, ...params] = part.trim().split(";");
    const tag = rawTag.trim().toLowerCase();
    if (!tag || tag === "*") continue;
    const qParam = params.map((param) => param.trim()).find((param) => param.startsWith("q="));
    const q = qParam ? Number.parseFloat(qParam.slice(2)) : 1;
    if (!Number.isFinite(q) || q <= 0) continue;
    // Ties keep the earlier entry, which the browser listed first.
    if (!best || q > best.q) best = { tag, q };
  }

  return best !== null && (best.tag === "ja" || best.tag.startsWith("ja-"));
}
