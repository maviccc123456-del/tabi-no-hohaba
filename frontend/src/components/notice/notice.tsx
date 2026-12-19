import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export type NoticeVariant = "warn" | "high";

const VARIANT_VIEW: Record<NoticeVariant, string> = {
  warn: "border-warn/40 bg-warn-tint text-warn",
  high: "border-high/40 bg-high-tint text-high",
};

/**
 * `C / Notice` 共通コンポーネント。attention パネル。
 * `variant` で warn（お知らせ）／ high（エラー・高温強調）を切り替える。
 * `role="alert"` を常に付与し、`data-notice-variant` で variant をテストから参照できるようにする。
 *
 * 同日 2種の Notice が存在する（live の注意喚起 / ui の情報カード）。名前衝突を避けるため
 * こちらは **LiveNotice**（当日の注意喚起）として export する。
 */
export function LiveNotice({
  variant,
  icon,
  className,
  children,
}: {
  variant: NoticeVariant;
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      role="alert"
      data-notice-variant={variant}
      className={cn(
        "flex items-start gap-3 rounded-[20px] border-2 px-4 py-3",
        VARIANT_VIEW[variant],
        className,
      )}
    >
      {icon && <span className="mt-0.5 shrink-0 [&_svg]:size-6">{icon}</span>}
      <div className="min-w-0 flex-1 text-[19px] font-bold leading-snug">
        {children}
      </div>
    </div>
  );
}