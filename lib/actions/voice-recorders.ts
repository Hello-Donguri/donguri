"use server";

import { requireProfile } from "@/lib/dal";
import { prisma } from "@/lib/prisma";

// The names the recording window offers for "Recorded by" (see
// RecorderPicker), and adding a new one — section 86 of
// supabase/schema.sql. Admins only.

export type VoiceRecorderOption = { id: string; name: string };

async function isAdmin(): Promise<boolean> {
  const profile = await requireProfile();
  return profile.role === "admin";
}

export async function listVoiceRecorders(): Promise<VoiceRecorderOption[]> {
  if (!(await isAdmin())) return [];
  return prisma.voiceRecorder.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } });
}

// A name that's already there (ignoring case and spaces either side) is
// picked rather than added twice.
export async function addVoiceRecorder(
  rawName: string,
): Promise<{ recorder: VoiceRecorderOption } | { error: string }> {
  if (!(await isAdmin())) return { error: "You don't have permission to do that." };
  const name = String(rawName ?? "").trim().replace(/\s+/g, " ");
  if (!name) return { error: "Enter a name." };
  if (name.length > 60) return { error: "Keep it under 60 characters." };

  const existing = await prisma.voiceRecorder.findFirst({
    where: { name: { equals: name, mode: "insensitive" } },
    select: { id: true, name: true },
  });
  if (existing) return { recorder: existing };

  try {
    const recorder = await prisma.voiceRecorder.create({ data: { name }, select: { id: true, name: true } });
    return { recorder };
  } catch {
    // Added by someone else at the same moment.
    const again = await prisma.voiceRecorder.findFirst({
      where: { name: { equals: name, mode: "insensitive" } },
      select: { id: true, name: true },
    });
    return again ? { recorder: again } : { error: "Couldn't add that name. Try again." };
  }
}
