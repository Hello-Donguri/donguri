import type { TFunction } from "@/lib/i18n/translate";

// The sign-up and onboarding messages that come back from the server —
// zod's field errors (lib/definitions.ts) and the actions' own messages
// (lib/actions/auth.ts) — are written in English there, where no locale is
// to hand. The form looks each one up here and translates it with `t`, so
// a Japanese learner reads them in Japanese. A message missing from this
// list just shows in English.
const AUTH_MESSAGE_KEYS: Record<string, string> = {
  "Please enter a valid email.": "auth_messages.invalid_email",
  "Invalid email or password.": "auth_messages.invalid_login",
  "Password is required.": "auth_messages.password_required",
  "First name is required.": "auth_messages.first_name_required",
  "Last name is required.": "auth_messages.last_name_required",
  "Keep it under 50 characters.": "auth_messages.under_50",
  "At least 3 characters.": "auth_messages.username_min",
  "At most 20 characters.": "auth_messages.username_max",
  "Only letters, numbers and underscores.": "auth_messages.username_format",
  "Choose your native language.": "auth_messages.choose_native_language",
  "Choose UK or US spelling.": "auth_messages.choose_spelling",
  "Choose your reason for learning.": "auth_messages.choose_reason",
  "Choose at least one reason for learning.": "auth_messages.choose_reasons",
  "Choose your level, or “Not sure”.": "auth_messages.choose_level",
  "Choose when you'd like to study.": "auth_messages.choose_study_time",
  "Choose at least one time to study.": "auth_messages.choose_study_times",
  "Choose where you live.": "auth_messages.choose_prefecture",
  "Be at least 8 characters long.": "auth_messages.password_min",
  "Contain at least one letter.": "auth_messages.password_letter",
  "Contain at least one number.": "auth_messages.password_number",
  "That username is taken.": "auth_messages.username_taken",
  "An account with this email already exists.": "auth_messages.email_taken",
  "Something went wrong creating your account.": "auth_messages.signup_failed",
  "Your account was created, but that username was just taken — you'll pick another after logging in.":
    "auth_messages.username_taken_after_signup",
  "Your account was created, but your profile could not be created.": "auth_messages.profile_failed",
  "Your progress is saved to your new account. Check your inbox to confirm your email, then log in to carry on.":
    "auth_messages.check_inbox_guest",
  "Check your inbox to confirm your email before logging in.": "auth_messages.check_inbox",
  "Something went wrong saving your details.": "auth_messages.onboarding_failed",
};

export function translateAuthMessage(t: TFunction, message: string): string {
  const key = AUTH_MESSAGE_KEYS[message];
  return key ? t(key, message) : message;
}
