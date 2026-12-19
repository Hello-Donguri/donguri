"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

// Wraps the hero's start button. Once it's scrolled up off the screen, a
// compact copy (`bar`) slides down and stays pinned to the top — phones
// only, where the button is otherwise a long scroll away. It goes again
// when the original comes back into view, and is inert while hidden so it
// can't be tabbed to.
export function StickyStart({
  children,
  bar,
}: {
  children: ReactNode;
  bar: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState(false);
  // The bar is portalled to <body> so no section's stacking context (a
  // z-index, transform or animation on an ancestor) can trap it underneath
  // later content — which means waiting until we're in the browser.
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => {
      // Only once it's gone off the top — not before the visitor reaches it.
      setShow(!entry.isIntersecting && entry.boundingClientRect.top < 0);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <div ref={ref}>{children}</div>
      {mounted &&
        createPortal(
          <div
            aria-hidden={!show}
            inert={!show}
            // A real 3D transform rather than Tailwind's translate-y (the
            // `translate` property): it gives the bar its own GPU layer, so
            // iOS Safari can't paint the hero's animated layers (the
            // falling leaf, and the iPad overlapping it) over the top.
            style={{
              transform: show
                ? "translate3d(0, 0, 0)"
                : "translate3d(0, -100%, 0)",
              willChange: "transform",
            }}
            className="fixed inset-x-0 top-0 z-100 border-b border-card-border bg-washi px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 shadow-sm transition-transform duration-300 sm:hidden"
          >
            {bar}
          </div>,
          document.body,
        )}
    </>
  );
}
