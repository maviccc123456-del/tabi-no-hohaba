import { Check } from "lucide-react";

import type { BadgeType } from "@/lib/api";

/** BadgeType → 日本語ラベル。口コミ由来の区別は表示しない。 */
const BADGE_LABEL: Record<BadgeType, string> = {
  shuttle: "送迎あり",
  elevator: "エレベーターあり",
  step_free: "段差ほぼなし",
  room_meal: "部屋食あり",
  barrier_free_toilet: "バリアフリートイレ",
};

/** 宿のバッジ（送迎あり・段差ほぼなし など）。口コミ由来の区別は表示しない。 */
export function PlanBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-good-tint px-3 py-1 text-base font-bold text-good">
      <Check aria-hidden="true" className="size-4" />
      {BADGE_LABEL[label as BadgeType] ?? label}
    </span>
  );
}