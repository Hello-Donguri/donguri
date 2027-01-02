"use server";

import { requireAdminProfile } from "@/lib/dal";
import { prisma } from "@/lib/prisma";

export type AdminWordSearchResult = {
  id: string;
  term: string;
  translation: string;
  path: string;
  active: boolean;
  deck: {
    id: string;
    title: string;
    active: boolean;
    stage: "live" | "upcoming" | "test" | "starter";
  };
};

const LIMIT = 50;

// The admin course page's word search (see AdminWordSearch): every word in
// the course, in any deck — live, upcoming, test or starter, shown or
// hidden — whose term, translation or US spelling contains the query,
// ignoring case. Exact matches first, then ones starting with it, then the
// rest, each in deck order; at most 50.
export async function searchCourseWords(
  courseSlug: string,
  query: string,
): Promise<{ results: AdminWordSearchResult[]; more: boolean }> {
  await requireAdminProfile();
  const q = query.trim();
  if (!q) return { results: [], more: false };

  const contains = { contains: q, mode: "insensitive" as const };
  const words = await prisma.word.findMany({
    where: {
      languageDeck: { course: { slug: courseSlug }, isLessonItems: false },
      OR: [{ term: contains }, { translation: contains }, { usSpelling: contains }],
    },
    orderBy: [{ languageDeck: { position: "asc" } }, { position: "asc" }],
    take: 500,
    select: {
      id: true,
      term: true,
      translation: true,
      path: true,
      active: true,
      languageDeck: {
        select: { id: true, title: true, active: true, isTest: true, isUpcoming: true, isStarter: true },
      },
    },
  });

  const lower = q.toLowerCase();
  const rank = (word: (typeof words)[number]) => {
    const fields = [word.term, word.translation].map((field) => field.toLowerCase());
    if (fields.some((field) => field === lower)) return 0;
    if (fields.some((field) => field.startsWith(lower))) return 1;
    return 2;
  };
  // A stable sort keeps deck order within each rank.
  const ranked = [...words].sort((a, b) => rank(a) - rank(b));

  return {
    more: ranked.length > LIMIT,
    results: ranked.slice(0, LIMIT).map(({ languageDeck: deck, ...word }) => ({
      ...word,
      deck: {
        id: deck.id,
        title: deck.title,
        active: deck.active,
        stage: deck.isStarter ? "starter" : deck.isTest ? "test" : deck.isUpcoming ? "upcoming" : "live",
      },
    })),
  };
}
