"use client";

import { useReducedMotion } from "framer-motion";
import { Confetti } from "@/components/ui/confetti";

// A shower over the "welcome to Pro" banner just after checkout — left out
// for anyone who'd rather things didn't move.
export function WelcomeConfetti() {
  const reduceMotion = useReducedMotion();
  if (reduceMotion) return null;
  return <Confetti pieces={44} delay={0.15} />;
}
