import type { TimelineItem, TodayStepState } from "@/lib/api";
import { PlanStep } from "./plan-step";

/**
 * 当日画面「きょうのながれ」の一覧。timeline と `nameToTodayStepState` の結果を
 * 1行程ずつ `C / Plan Step` として描画する。
 */
export function TodayStep({
  timeline,
  states,
}: {
  timeline: TimelineItem[];
  states: TodayStepState[];
}) {
  return (
    <ul className="flex flex-col gap-3">
      {timeline.map((item, i) => (
        <PlanStep key={item.index} startAt={item.start_at} name={item.name} state={states[i]} />
      ))}
    </ul>
  );
}