import { cn } from "@/lib/utils";

import type { TodayStepState } from "@/lib/api";

const STATE_LABEL: Partial<Record<TodayStepState, string>> = {
  past: "おわりました",
  current: "いま ここ",
};

/**
 * `C / Plan Step` 共通コンポーネント（当日画面の「きょうのながれ」の1行程）。
 * 時刻と行程名を表示し、`state` に応じて過去／現在の見え方を変える。
 * - past 　: 文字を薄くし「おわりました」を添えて、終わったことを明示する
 * - current: 行を強調色で塗り、アクセントドットと「いま ここ」でいまの行程を際立たせる
 * - future : 通常表示（ラベルなし）
 */
export function PlanStep({
  startAt,
  name,
  state = "future",
}: {
  startAt: string;
  name: string;
  state?: TodayStepState;
}) {
  const label = state ? STATE_LABEL[state] : undefined;

  return (
    <li
      className={cn(
        "flex items-baseline gap-3 rounded-[16px] px-3 py-2",
        state === "current" && "border-2 border-accent bg-accent-tint",
      )}
    >
      <span
        className={cn(
          "w-12 shrink-0 font-head text-[17px] font-bold",
          state === "past"
            ? "text-ink-soft/60"
            : state === "current"
              ? "text-accent"
              : "text-primary",
        )}
      >
        {startAt}
      </span>

      <span
        aria-hidden="true"
        className={cn(
          "mt-1 size-2.5 shrink-0 self-center rounded-full",
          state === "current"
            ? "bg-accent"
            : state === "past"
              ? "bg-ink-soft/40"
              : "bg-primary/30",
        )}
      />

      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span
          className={cn(
            "truncate text-[20px]",
            state === "past"
              ? "text-ink-soft/70"
              : state === "current"
                ? "font-bold text-accent"
                : "text-ink",
          )}
        >
          {name}
        </span>

        {label && (
          <span
            className={cn(
              "shrink-0 rounded-full px-2.5 py-0.5 text-[15px] font-bold",
              state === "current"
                ? "bg-accent text-white"
                : "bg-surface-2 text-ink-soft",
            )}
          >
            {label}
          </span>
        )}
      </div>
    </li>
  );
}