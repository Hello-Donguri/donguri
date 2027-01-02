"use client";

import { useSyncExternalStore } from "react";

// Whether the app's sound effects play — the answer chimes and Charles's
// quack (see the Sound card on the settings page). Recordings the learner
// taps to hear always play. Kept in this browser rather than the account,
// as it's about the device: sound on at a desk, off on the train. On unless
// turned off, and on if storage can't be read.
const STORAGE_KEY = "donguri:sound-effects";
const listeners = new Set<() => void>();

export function soundEffectsOn(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setSoundEffects(on: boolean) {
  try {
    if (on) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, "off");
  } catch {}
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Changed in another tab.
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useSoundEffects(): boolean {
  return useSyncExternalStore(subscribe, soundEffectsOn, () => true);
}
