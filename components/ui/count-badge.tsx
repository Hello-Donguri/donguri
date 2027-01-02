// Notification-style count bubble pinned to the corner of a card's icon
// chip — a little red sticker, rimmed and with a hard offset shadow like
// the chip it sits on. Turned back level against the chip's tilt.
export function CountBadge({ count }: { count: number }) {
  if (count <= 0) return null;

  return (
    <span className="absolute -top-2 -right-2 flex h-6 min-w-6 rotate-6 items-center justify-center rounded-full border-2 border-raised bg-shu px-1.5 font-sans text-xs leading-none font-bold text-white shadow-[1px_2px_0_0_var(--shu-dark)]">
      {count > 99 ? "99+" : count}
    </span>
  );
}
