"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

// With Cache Components, a page you navigate away from isn't removed — it's
// kept, hidden (display: none), so its state is still there when you come
// back (see "UI state preservation" in Next's version 16 upgrade guide).
// A <dialog> opened with showModal() on that page stays open, and an open
// modal dialog makes everything else in the document inert — so the new
// page can't be clicked. After each navigation, this closes any open
// dialog that's no longer visible.
export function CloseHiddenDialogs() {
  const pathname = usePathname();

  useEffect(() => {
    for (const dialog of document.querySelectorAll<HTMLDialogElement>("dialog[open]")) {
      if (!dialog.checkVisibility()) dialog.close();
    }
  }, [pathname]);

  return null;
}
