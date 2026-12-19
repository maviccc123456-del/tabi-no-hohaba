import type { ReactNode } from "react";
import { Coffee } from "lucide-react";

import type { TimelineItem } from "@/lib/api";
import { cn } from "@/lib/utils";

/** C / Plan Step 相当。旅程の1行（時刻・ドット・タイトル・補足・バッジ）。 */
export function PlanStep({ item }: { item: TimelineItem }) {
  const isRest = item.type === "rest";
  return (
    <li
      data-type={item.type}
      className="flex items-start gap-3"
    >
      <span
        className={cn(
          "w-12 shrink-0 pt-0.5 font-head text-[17px] font-bold",
          isRest ? "text-accent" : "text-primary",
        )}
      >
        {item.start_at}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "mt-2 size-3.5 shrink-0 rounded-full",
          isRest ? "bg-accent" : "bg-line",
        )}
      />
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          {isRest && (
            <span className="inline-flex w-fit items-center gap-1 rounded-full bg-accent-tint px-2.5 py-0.5 text-base font-bold text-accent">
              <Coffee aria-hidden="true" className="size-4" />
              休憩
            </span>
          )}
          <span
            className={cn(
              "text-[19px] font-bold leading-snug",
              isRest ? "text-accent" : "text-ink",
            )}
          >
            {item.name}
          </span>
        </div>
        {subText(item) && (
          <p className="text-[17px] leading-relaxed text-ink-soft">{subText(item)}</p>
        )}
      </div>
    </li>
  );
}

function subText(item: TimelineItem): string | null {
  const parts: ReactNode[] = [];
  if (item.duration_min != null && item.duration_min > 0) {
    parts.push(`${item.duration_min}分`);
  }
  if (item.steps != null && item.steps > 0) {
    parts.push(`約${item.steps.toLocaleString("ja-JP")}歩`);
  }
  return parts.length > 0 ? parts.join("・") : null;
}