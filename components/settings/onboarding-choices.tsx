"use client";

import {
  Bean,
  Briefcase,
  CircleHelp,
  Clapperboard,
  Crown,
  GraduationCap,
  Heart,
  House,
  Leaf,
  Moon,
  Plane,
  Sandwich,
  Shuffle,
  Smile,
  Sparkles,
  Sprout,
  Sun,
  Sunrise,
  Sunset,
  TreeDeciduous,
  Users,
} from "lucide-react";
import type { Choice } from "@/components/auth/choice-field";
import { useTranslations } from "@/components/i18n/locale-provider";
import type {
  LearningReason,
  NativeLanguage,
  SpellingPreference,
  StudyTime,
  ToeicLevel,
} from "@/lib/options";

const ICON = "h-4 w-4";

// The questions asked on sign-up and onboarding (AccountSteps), with their
// labels and icons — shared with the profile page, which shows the answers
// and lets them be changed, so both say the same thing.
export function useOnboardingChoices() {
  const t = useTranslations();

  const reasons: Choice<LearningReason>[] = [
    {
      value: "friends",
      icon: <Users className={ICON} />,
      label: t("learning_reason.friends", "Make new friends"),
    },
    {
      value: "travel",
      icon: <Plane className={ICON} />,
      label: t("learning_reason.travel", "Travel"),
    },
    {
      value: "work",
      icon: <Briefcase className={ICON} />,
      label: t("learning_reason.work", "Work and business"),
    },
    {
      value: "study",
      icon: <GraduationCap className={ICON} />,
      label: t("learning_reason.study", "School or exams"),
    },
    {
      value: "living_abroad",
      icon: <House className={ICON} />,
      label: t("learning_reason.living_abroad", "Living abroad"),
    },
    {
      value: "culture",
      icon: <Clapperboard className={ICON} />,
      label: t("learning_reason.culture", "Films, music and games"),
    },
    {
      value: "family",
      icon: <Heart className={ICON} />,
      label: t("learning_reason.family", "Family or a partner"),
    },
    {
      value: "fun",
      icon: <Smile className={ICON} />,
      label: t("learning_reason.fun", "Just for fun"),
    },
    {
      value: "other",
      icon: <Sparkles className={ICON} />,
      label: t("learning_reason.other", "Something else"),
    },
  ];

  // ETS's TOEIC Listening & Reading cut scores for each CEFR level.
  const levels: Choice<ToeicLevel>[] = [
    {
      value: "a1",
      icon: <Bean className={ICON} />,
      label: t("toeic_level.a1", "Just starting"),
      hint: "TOEIC 0–220 · A1",
    },
    {
      value: "a2",
      icon: <Sprout className={ICON} />,
      label: t("toeic_level.a2", "Elementary"),
      hint: "TOEIC 225–545 · A2",
    },
    {
      value: "b1",
      icon: <Leaf className={ICON} />,
      label: t("toeic_level.b1", "Intermediate"),
      hint: "TOEIC 550–780 · B1",
    },
    {
      value: "b2",
      icon: <TreeDeciduous className={ICON} />,
      label: t("toeic_level.b2", "Upper intermediate"),
      hint: "TOEIC 785–940 · B2",
    },
    {
      value: "c1",
      icon: <Crown className={ICON} />,
      label: t("toeic_level.c1", "Advanced"),
      hint: "TOEIC 945–990 · C1",
    },
    {
      value: "not_sure",
      icon: <CircleHelp className={ICON} />,
      label: t("toeic_level.not_sure", "Not sure"),
      hint: t("toeic_level.not_sure_hint", "We'll help you find it"),
    },
  ];

  const languages: Choice<NativeLanguage>[] = [
    {
      value: "ja",
      icon: "あ",
      label: t("native_language.ja", "Japanese"),
    },
    { value: "en", icon: "A", label: t("native_language.en", "English") },
    { value: "other", icon: "…", label: t("native_language.other", "Other") },
  ];

  const times: Choice<StudyTime>[] = [
    {
      value: "morning",
      icon: <Sunrise className={ICON} />,
      label: t("study_time.morning", "Morning"),
    },
    {
      value: "lunchtime",
      icon: <Sandwich className={ICON} />,
      label: t("study_time.lunchtime", "Lunchtime"),
    },
    {
      value: "afternoon",
      icon: <Sun className={ICON} />,
      label: t("study_time.afternoon", "Afternoon"),
    },
    {
      value: "evening",
      icon: <Sunset className={ICON} />,
      label: t("study_time.evening", "Evening"),
    },
    {
      value: "late_night",
      icon: <Moon className={ICON} />,
      label: t("study_time.late_night", "Late night"),
    },
    {
      value: "varies",
      icon: <Shuffle className={ICON} />,
      label: t("study_time.varies", "It varies"),
    },
  ];

  const spellings: Choice<SpellingPreference>[] = [
    {
      value: "uk",
      icon: "UK",
      label: t("spelling_preference.uk_title", "UK spelling"),
      hint: "colour, centre, organise",
    },
    {
      value: "us",
      icon: "US",
      label: t("spelling_preference.us_title", "US spelling"),
      hint: "color, center, organize",
    },
  ];

  return { reasons, levels, languages, times, spellings };
}
