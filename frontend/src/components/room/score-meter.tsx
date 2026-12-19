import type { Breakdown } from "@/lib/api";

export { ScoreMeter, type ScoreTone } from "@/components/plan/score-meter";

/** 歩数 → 「5,000歩」 */
export function formatBurdenSteps(steps: number): string {
  return `${steps.toLocaleString("ja-JP")}歩`;
}

/** 移動時間（分）→ 「40分」 */
export function formatBurdenMoveMin(min: number): string {
  return `${min}分`;
}

/** 休憩回数 → 「休憩2回」 */
export function formatBurdenRests(rests: number): string {
  return `休憩${rests}回`;
}

/** 費用 → 「¥12,000」 */
export function formatBurdenCost(cost: number): string {
  return `¥${cost.toLocaleString("ja-JP")}`;
}

/** burden_score 単独ではなく、内訳を必ず併記するために使う（AGENTS.md スコア単独表示禁止）。 */
export function breakdownFacts(breakdown: Breakdown): { label: string; value: string }[] {
  return [
    { label: "あるく歩数", value: formatBurdenSteps(breakdown.steps) },
    { label: "移動の時間", value: formatBurdenMoveMin(breakdown.move_min) },
    { label: "休憩の回数", value: formatBurdenRests(breakdown.rests) },
    { label: "1人あたり", value: formatBurdenCost(breakdown.cost) },
  ];
}