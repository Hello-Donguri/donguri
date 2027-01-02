"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "@/components/i18n/locale-provider";
import { cn } from "@/lib/utils";
import { Text } from "@/components/ui/text";

// A day-by-day bar chart for the admin Analytics page — one series, or
// several stacked (each day's segments sit on one another, 2px apart, the
// top one rounded). Hovering or focusing a day shows its numbers; the same
// numbers are a table under "Show as table".

export type ChartSeries = {
  key: string;
  label: string;
  // A literal Tailwind background class (e.g. "bg-chart-review"), so the
  // scanner generates it.
  className: string;
};

export type ChartPoint = { day: string; values: Record<string, number> };

function dayLabel(day: string, locale: string, long = false): string {
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    ...(long ? { weekday: "short" } : {}),
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));
}

export function AnalyticsChart({
  title,
  total,
  unit,
  series,
  points,
}: {
  title: string;
  // The headline beside the title, e.g. "1,204 min".
  total: string;
  // Shown after each number in the hover card and table, e.g. "min".
  unit?: string;
  series: ChartSeries[];
  points: ChartPoint[];
}) {
  const t = useTranslations();
  const locale = useLocale();
  const [active, setActive] = useState<number | null>(null);
  const number = new Intl.NumberFormat(locale);
  const withUnit = (value: number) => (unit ? `${number.format(value)} ${unit}` : number.format(value));

  const totals = points.map((point) => series.reduce((sum, s) => sum + (point.values[s.key] ?? 0), 0));
  const max = Math.max(1, ...totals);
  const n = points.length;
  const hovered = active === null ? null : points[active];
  // Keep the hover card inside the chart: pinned left near the start, right
  // near the end, centred otherwise.
  const align = active === null ? "center" : active < n / 4 ? "start" : active > (n * 3) / 4 ? "end" : "center";

  return (
    <section className="rounded-2xl border border-card-border bg-washi-soft p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <Text variant="title">{title}</Text>
        <Text variant="lead" tone="default" className="font-bold tabular-nums">{total}</Text>
      </div>
      {series.length > 1 && (
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-sumi-soft">
          {series.map((s) => (
            <li key={s.key} className="flex items-center gap-1.5">
              <span className={cn("size-2.5 rounded-sm", s.className)} aria-hidden />
              {s.label}
            </li>
          ))}
        </ul>
      )}

      <div className="relative mt-4">
        {/* Top-of-scale guide, so bar heights have a reference. */}
        <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-card-border" />
        <span className="pointer-events-none absolute -top-2 right-0 bg-washi-soft pl-1 text-[10px] tabular-nums text-sumi-soft">
          {number.format(max)}
        </span>
        <div
          className="flex h-40 items-end gap-[2px] border-b border-card-border"
          onMouseLeave={() => setActive(null)}
        >
          {points.map((point, index) => {
            const present = series.filter((s) => (point.values[s.key] ?? 0) > 0);
            return (
              <div
                key={point.day}
                tabIndex={0}
                aria-label={`${dayLabel(point.day, locale, true)}: ${withUnit(totals[index])}`}
                onMouseEnter={() => setActive(index)}
                onFocus={() => setActive(index)}
                onBlur={() => setActive(null)}
                className={cn(
                  "flex h-full min-w-0 flex-1 flex-col-reverse gap-[2px] rounded-t-sm outline-none focus-visible:ring-2 focus-visible:ring-matcha",
                  active === index && "bg-sumi/5",
                )}
              >
                {present.map((s, i) => (
                  <div
                    key={s.key}
                    className={cn(
                      "mx-auto w-full max-w-7 shrink-0",
                      s.className,
                      i === present.length - 1 && "rounded-t",
                    )}
                    style={{ height: `${Math.max(((point.values[s.key] ?? 0) / max) * 100, 1.5)}%` }}
                  />
                ))}
              </div>
            );
          })}
        </div>

        {hovered && active !== null && (
          <div
            role="status"
            className={cn(
              "pointer-events-none absolute bottom-full z-10 mb-2 w-max max-w-56 rounded-xl border border-card-border bg-raised px-3 py-2 text-xs shadow-lg",
              align === "start" && "translate-x-0",
              align === "center" && "-translate-x-1/2",
              align === "end" && "-translate-x-full",
            )}
            style={{ left: `${((active + (align === "start" ? 0 : align === "end" ? 1 : 0.5)) / n) * 100}%` }}
          >
            <Text variant="body" className="font-semibold">{dayLabel(hovered.day, locale, true)}</Text>
            {series.length > 1 &&
              series.map((s) => (
                <Text variant="body" tone="muted" key={s.key} className="mt-0.5 flex items-center gap-1.5">
                  <span className={cn("size-2 rounded-sm", s.className)} aria-hidden />
                  {s.label}
                  <span className="ml-auto pl-3 tabular-nums text-sumi">{withUnit(hovered.values[s.key] ?? 0)}</span>
                </Text>
              ))}
            <Text variant="body" className={cn("tabular-nums", series.length > 1 && "mt-1 border-t border-card-border pt-1 font-semibold")}>
              {series.length > 1 ? `${t("admin_analytics.chart_total", "Total")}: ` : ""}
              {withUnit(totals[active])}
            </Text>
          </div>
        )}

        <div className="mt-1.5 flex justify-between text-[10px] text-sumi-soft">
          <span>{n > 0 && dayLabel(points[0].day, locale)}</span>
          {n > 2 && <span>{dayLabel(points[Math.floor(n / 2)].day, locale)}</span>}
          <span>{n > 1 && dayLabel(points[n - 1].day, locale)}</span>
        </div>
      </div>

      <details className="mt-3 text-xs">
        <summary className="cursor-pointer text-sumi-soft hover:text-sumi">
          {t("admin_analytics.show_table", "Show as table")}
        </summary>
        <div className="mt-2 max-h-64 overflow-auto">
          <table className="w-full text-left tabular-nums">
            <thead className="text-sumi-soft">
              <tr>
                <th className="py-1 pr-3 font-medium">{t("admin_analytics.col_day", "Day")}</th>
                {series.length > 1 &&
                  series.map((s) => (
                    <th key={s.key} className="py-1 pr-3 text-right font-medium">
                      {s.label}
                    </th>
                  ))}
                <th className="py-1 text-right font-medium">{t("admin_analytics.chart_total", "Total")}</th>
              </tr>
            </thead>
            <tbody className="text-sumi">
              {points.map((point, index) => (
                <tr key={point.day} className="border-t border-card-border">
                  <td className="py-1 pr-3">{dayLabel(point.day, locale, true)}</td>
                  {series.length > 1 &&
                    series.map((s) => (
                      <td key={s.key} className="py-1 pr-3 text-right">
                        {number.format(point.values[s.key] ?? 0)}
                      </td>
                    ))}
                  <td className="py-1 text-right">{number.format(totals[index])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
