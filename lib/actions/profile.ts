"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import {
  LEARNING_REASONS,
  type LearningReason,
  NATIVE_LANGUAGES,
  SPELLING_PREFERENCES,
  STUDY_TIMES,
  PREFECTURES,
  type Prefecture,
  TOEIC_LEVELS,
  type StudyTime,
  type ToeicLevel,
  type NativeLanguage,
  type SpellingPreference,
  UpdateNameFormSchema,
  UpdateProfileFormSchema,
  type UpdateNameFormState,
  type UpdateProfileFormState,
} from "@/lib/definitions";

// Account settings. The username is deliberately not updatable — see
// section 39 of supabase/schema.sql.
export async function updateName(
  _state: UpdateNameFormState,
  formData: FormData,
): Promise<UpdateNameFormState> {
  const user = await requireUser();

  const validatedFields = UpdateNameFormSchema.safeParse({
    firstName: formData.get("firstName"),
    lastName: formData.get("lastName"),
  });

  if (!validatedFields.success) {
    return { errors: validatedFields.error.flatten().fieldErrors };
  }

  const { firstName, lastName } = validatedFields.data;

  await prisma.profile.update({
    where: { id: user.id },
    data: { firstName, lastName, fullName: `${firstName} ${lastName}` },
  });

  revalidatePath("/dashboard", "layout");

  return { success: true, message: "Name updated." };
}

// Account settings' profile-visibility switch — `visible` false hides
// /user/<username> from everyone but the owner.
export async function setProfileVisible(visible: boolean): Promise<void> {
  const user = await requireUser();

  await prisma.profile.update({
    where: { id: user.id },
    data: { profileHidden: !visible },
  });

  // The settings page and the leaderboards' links, then the profile page.
  revalidatePath("/dashboard", "layout");
  revalidatePath("/user/[username]", "page");
}

export async function updateProfile(
  _state: UpdateProfileFormState,
  formData: FormData,
): Promise<UpdateProfileFormState> {
  const user = await requireUser();

  const validatedFields = UpdateProfileFormSchema.safeParse({
    donguriConfig: formData.get("donguriConfig") || undefined,
  });

  if (!validatedFields.success) {
    return { errors: validatedFields.error.flatten().fieldErrors };
  }

  const { donguriConfig } = validatedFields.data;

  await prisma.profile.update({
    where: { id: user.id },
    data: {
      // An empty textarea clears the config back to null rather than
      // storing an empty string in a `Json` column.
      donguriConfig: donguriConfig ? JSON.parse(donguriConfig) : null,
    },
  });

  revalidatePath("/dashboard/profile");
  revalidatePath("/dashboard");

  return { success: true, message: "Profile updated." };
}

// Account settings' native language picker — saved as soon as it changes.
export async function setNativeLanguage(language: NativeLanguage): Promise<void> {
  const user = await requireUser();
  if (!(NATIVE_LANGUAGES as readonly string[]).includes(language)) {
    throw new Error("Unknown language.");
  }

  await prisma.profile.update({
    where: { id: user.id },
    data: { nativeLanguage: language },
  });
  revalidatePath("/dashboard/settings");
  revalidatePath("/dashboard/profile");
}

// UK or US spelling — from account settings, or the one-off prompt for
// accounts from before it was asked (see SpellingPreferencePrompt). Saved
// as soon as it's picked; the whole dashboard reads it, so all of it is
// revalidated.
export async function setSpellingPreference(preference: SpellingPreference): Promise<void> {
  const user = await requireUser();
  if (!(SPELLING_PREFERENCES as readonly string[]).includes(preference)) {
    throw new Error("Unknown spelling.");
  }

  await prisma.profile.update({
    where: { id: user.id },
    data: { spellingPreference: preference },
  });
  revalidatePath("/dashboard", "layout");
}

// The profile page's "why are you learning?" picker — saved as soon as it
// changes. As many as apply, but at least one; `learningReason` keeps the
// first (see section 84 of supabase/schema.sql).
export async function setLearningReasons(reasons: LearningReason[]): Promise<void> {
  const user = await requireUser();
  const unique = [...new Set(reasons)];
  if (unique.length === 0 || !unique.every((reason) => (LEARNING_REASONS as readonly string[]).includes(reason))) {
    throw new Error("Choose at least one known reason.");
  }

  await prisma.profile.update({
    where: { id: user.id },
    data: { learningReasons: unique, learningReason: unique[0] },
  });
  revalidatePath("/dashboard/profile");
}

// The profile page's English level — the one asked on sign-up. Only
// what's stored changes: their decks stay as they are (the level picks the
// first deck of a course they join after this — see getDefaultDeck).
export async function setToeicLevel(level: ToeicLevel): Promise<void> {
  const user = await requireUser();
  if (!(TOEIC_LEVELS as readonly string[]).includes(level)) {
    throw new Error("Unknown level.");
  }

  await prisma.profile.update({
    where: { id: user.id },
    data: { toeicLevel: level },
  });
  revalidatePath("/dashboard/profile");
}

// The profile page's "when do you study?" picker — as many as apply, but
// at least one; `studyTime` keeps the first (see section 85 of
// supabase/schema.sql).
export async function setStudyTimes(times: StudyTime[]): Promise<void> {
  const user = await requireUser();
  const unique = [...new Set(times)];
  if (unique.length === 0 || !unique.every((time) => (STUDY_TIMES as readonly string[]).includes(time))) {
    throw new Error("Choose at least one known time.");
  }

  await prisma.profile.update({
    where: { id: user.id },
    data: { studyTimes: unique, studyTime: unique[0] },
  });
  revalidatePath("/dashboard/profile");
}

// The profile page's prefecture — the one asked on sign-up, for the
// prefecture leaderboards.
export async function setPrefecture(prefecture: Prefecture): Promise<void> {
  const user = await requireUser();
  if (!(PREFECTURES as readonly string[]).includes(prefecture)) {
    throw new Error("Unknown prefecture.");
  }

  await prisma.profile.update({
    where: { id: user.id },
    data: { prefecture },
  });
  revalidatePath("/dashboard/profile");
}

// The welcome tour (components/tour/app-tour.tsx), finished or dismissed —
// so it doesn't start by itself again.
export async function markTourSeen(): Promise<void> {
  const user = await requireUser();
  await prisma.profile.update({
    where: { id: user.id },
    data: { tourSeenAt: new Date() },
  });
  revalidatePath("/dashboard", "layout");
}

// Account settings' switch for the "someone followed you" email (see
// lib/follow-notifications.ts).
export async function setFollowedEmails(enabled: boolean): Promise<void> {
  const user = await requireUser();
  await prisma.profile.update({
    where: { id: user.id },
    data: { emailFollowed: enabled },
  });
  revalidatePath("/dashboard/settings");
}

// Account settings' switch for the "regain your crown" email (see
// lib/weekly-crown.ts).
export async function setOvertakenEmails(enabled: boolean): Promise<void> {
  const user = await requireUser();
  await prisma.profile.update({
    where: { id: user.id },
    data: { emailOvertaken: enabled },
  });
  revalidatePath("/dashboard/settings");
}
