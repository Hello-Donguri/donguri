// The daily challenge's "Meet Charles Duck" explainer (see
// components/vocab/challenge-intro-modal.tsx) shows on a learner's first
// few visits, counted in this browser's storage. Browser-only.

const KEY = "challenge-explainer-views";
export const EXPLAINER_VIEWS = 3;

export function explainerViews(): number {
  try {
    return Number(localStorage.getItem(KEY)) || 0;
  } catch {
    // No storage (e.g. private browsing): treat it as already seen.
    return EXPLAINER_VIEWS;
  }
}

export function setExplainerViews(views: number) {
  try {
    localStorage.setItem(KEY, String(views));
  } catch {
    // Nothing to remember it in.
  }
}

// For the admin "reset daily challenges" buttons: show it again, as if new.
export function resetExplainer() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing stored.
  }
}
