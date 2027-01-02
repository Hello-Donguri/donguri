import Link from "next/link";
import { ProBadge } from "@/components/ui/pro-badge";

// `wordmarkClassName` lets a caller hide the "Hello Donguri" text at some
// breakpoints (e.g. `sr-only md:not-sr-only`) while keeping the link's
// accessible name. `href` is the home page unless the header sends someone
// signed up to their course instead.
export function Logo({
  href = "/",
  className = "",
  wordmarkClassName = "",
  pro = false,
  admin = false,
}: {
  href?: string;
  className?: string;
  wordmarkClassName?: string;
  // A paying member: a gold "PRO" sticker after the wordmark.
  pro?: boolean;
  // An admin: a raspberry "ADMIN" sticker (after PRO, if both).
  admin?: boolean;
}) {
  return (
    <Link
      href={href}
      className={`inline-flex items-center gap-2.5 font-nunito font-black tracking-tight ${className}`}
    >
      {/* The icon fills its square edge to edge, so it's clipped to a circle
          with a thin ring to hold its shape on the sage header. */}
      <img
        src="/images/logo.svg"
        alt=""
        width={36}
        height={36}
        className="h-9 w-9 shrink-0 rounded-full ring-1 ring-header-border"
      />
      {/* Light mode sits on the sage header, where the red would be too
          faint, so the wordmark is ink; dark mode keeps the red. */}
      <span className={`text-xl text-sumi dark:text-shu ${wordmarkClassName}`}>Hello Donguri</span>
      {(pro || admin) && (
        <span className="-ml-1 flex -translate-y-1.5 items-center gap-1">
          {pro && <ProBadge />}
          {admin && <ProBadge kind="admin" className="rotate-3" />}
        </span>
      )}
    </Link>
  );
}
