"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useDevMode } from "@/components/dashboard/dev-mode-context";
import { devUncompleteLessons } from "@/lib/actions/lesson-learn";

const BUTTON =
  "rounded-full border-2 border-dashed border-kin bg-washi px-3 py-1 text-xs font-bold text-sumi transition hover:bg-washi-soft disabled:opacity-50";

// Dev mode, admins only: the lessons they've finished in this course, each
// to mark as not done again (so it can be replayed and its card comes back
// on the dashboard), or all at once. Render it for admins only — the
// server checks the role too.
export function LessonDevTools({
  courseSlug,
  lessons,
}: {
  courseSlug: string;
  lessons: { id: string; title: string }[];
}) {
  const { enabled } = useDevMode();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [note, setNote] = useState<string | null>(null);
  if (!enabled) return null;

  function uncomplete(ids: string[] | null) {
    startTransition(async () => {
      const count = await devUncompleteLessons(courseSlug, ids);
      setNote(`Uncompleted ${count} lesson${count === 1 ? "" : "s"}.`);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl border-2 border-dashed border-kin bg-kin/10 px-4 py-3 text-xs">
      <span className="font-bold text-sumi">Finished lessons (dev)</span>
      {lessons.length === 0 && <span className="text-sumi-soft">None finished.</span>}
      {lessons.map((lesson) => (
        <button key={lesson.id} type="button" className={BUTTON} disabled={pending} onClick={() => uncomplete([lesson.id])}>
          Uncomplete “{lesson.title}”
        </button>
      ))}
      {lessons.length > 1 && (
        <button type="button" className={BUTTON} disabled={pending} onClick={() => uncomplete(null)}>
          Uncomplete all
        </button>
      )}
      {note && <span className="text-sumi-soft">{note}</span>}
    </div>
  );
}
