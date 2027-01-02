import Link from "next/link";
import { BookOpen, Check, Clock, Lock, MessageCircle, type LucideIcon } from "lucide-react";
import { HUES, hueVars } from "@/components/ui/hue";
import type { TFunction } from "@/lib/i18n/translate";
import { cn } from "@/lib/utils";

export type TodayTodoItem = {
  key: string;
  icon: LucideIcon;
  hue: string;
  label: string;
  // Where to go to do it; none once it's done.
  href: string | null;
  done: boolean;
  // Not open to them (guests' reviews, free accounts' daily challenge):
  // shown with a lock, and not counted.
  locked?: boolean;
};

export const TODAY_TODO_ICONS = { learn: BookOpen, review: Clock, challenge: MessageCircle };

// Each tile's icon sticker leans its own way.
const TILTS = ["-rotate-6", "rotate-3", "-rotate-3"];

// The course page's "to do today", under the greeting's "Take the tour": learn three
// words or a lesson, clear the review queue, and do the daily challenge.
// Each is a little sticker row (a tile, side by side, from sm up) in its card's hue, linking to it until it's
// done and then stamped "Done!"; the heading cheers once all of them are.
export function TodayTodo({
  items,
  t,
  className,
}: {
  items: TodayTodoItem[];
  t: TFunction;
  className?: string;
}) {
  const counted = items.filter((item) => !item.locked);
  const done = counted.filter((item) => item.done).length;
  const allDone = counted.length > 0 && done === counted.length;

  return (
    <div
      style={hueVars(allDone ? HUES.jadeGreen : HUES.goldenOchre)}
      className={cn(
        "flex flex-col gap-2 rounded-2xl border-2 border-dashed border-(--sticker-line-strong) bg-(--sticker-wash) p-2.5",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="sticker shrink-0 -rotate-3 rounded-md px-2 py-px font-nunito text-[11px] font-black tracking-[0.14em] whitespace-nowrap uppercase">
          {allDone
            ? t("today_todo.all_done_label", "All done today! 🌱")
            : t("today_todo.heading", "To do today")}
        </span>
        <div
          className="flex items-center text-(--sticker-ink) dark:text-(--sticker)"
          aria-label={t("today_todo.progress", "{{done}}/{{total}} done", { done, total: counted.length })}
        >
          <span className="font-nunito text-xs font-black">
            {done}/{counted.length}
          </span>
        </div>
      </div>

      <ul className="flex flex-col gap-1.5 sm:grid sm:grid-cols-3 sm:gap-2">
        {items.map((item, index) => {
          const Icon = item.done ? Check : item.locked ? Lock : item.icon;
          const body = (
            <>
              <span
                className={cn(
                  "sticker flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-transform group-hover:rotate-0",
                  TILTS[index % TILTS.length],
                )}
              >
                <Icon aria-hidden className="h-3 w-3" strokeWidth={item.done ? 3.5 : 2.5} />
              </span>
              <span
                className={cn(
                  "min-w-0 flex-1 truncate font-nunito text-xs font-extrabold sm:whitespace-normal sm:leading-tight",
                  item.done ? "text-sumi-soft" : "text-sumi",
                )}
              >
                {item.label}
                {item.done && <span className="sr-only"> — {t("today_todo.done", "done")}</span>}
              </span>
              {item.done && (
                <span
                  aria-hidden
                  className="sticker shrink-0 rotate-6 rounded-md px-1 py-px font-nunito text-[9px] sm:absolute sm:-top-3.5 sm:-right-1.5 sm:rotate-12 font-black tracking-wider uppercase"
                >
                  {t("today_todo.stamp", "Done!")}
                </span>
              )}
            </>
          );
          const className = cn(
            "group relative flex h-full items-center gap-2 rounded-lg border-2 px-2 py-1 sm:py-1.5",
            item.done
              ? "border-(--sticker-line-strong) bg-(--sticker-wash)"
              : "border-(--sticker-line) bg-raised shadow-[1px_2px_0_0_var(--sticker-line)]",
            item.locked && "opacity-60 grayscale",
          );
          return (
            <li key={item.key} style={hueVars(item.hue)}>
              {item.href && !item.done ? (
                <Link
                  href={item.href}
                  className={cn(
                    className,
                    "transition hover:-translate-y-px hover:border-(--sticker-line-strong) hover:shadow-[2px_3px_0_0_var(--sticker-line-strong)]",
                  )}
                >
                  {body}
                </Link>
              ) : (
                <div className={className}>{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
