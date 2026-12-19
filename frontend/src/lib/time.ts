// 純関数の時間演算。frontend/DESIGN.md の実装指針どおり、トランスポート（api.ts）と分離する。
// 型は api.ts に残す（循環 import を避け、依存は time.ts → api.ts の一方向のみ）。
// ロジックは api.ts からの移動のみで、動作は変えない。

import type { TimelineItem, TodayStepState } from "./api";

function parseHM(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function toHM(totalMin: number): string {
  const h = Math.floor(totalMin / 60) % 24;
  const m = totalMin % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** `start_at`（HH:MM）に duration_min を足した時刻を HH:MM で返す。 */
function addMinutes(startAt: string, durationMin: number): string {
  return toHM(parseHM(startAt) + durationMin);
}

/**
 * 各行程の状態を決める純粋関数。`server_time` が [start_at, start_at+duration_min) に
 * 含まれる行程を current、それ以前を past、それ以後を future とする。
 * start_at が昇順であることを前提にする。境界：`server_time` が その行程の
 * start_at+duration_min をちょうど過ぎたとき、当行程は past になり次の行程が current に繰り上がる。
 *
 * 行程の「空き時間」（移動・休憩などでどの行程の [start, end) にも含まれない）では、
 * devspec §5-4「最先の未達行程＝現在地」に従い、**まだ始まっていない最初の行程**を current とする。
 * 「予定はすべておわりました」は最終行程の終了後にだけ表示される。
 */
export function nameToTodayStepState(
  serverTime: string,
  timeline: TimelineItem[],
): TodayStepState[] {
  // serverTime は "2026-01-01T11:20:00" 形。時刻（HH:MM）部分を "T" の後から取り出す。
  const t = serverTime.slice(11, 16);
  const endTime = (i: number) => addMinutes(timeline[i].start_at, timeline[i].duration_min);

  const states: TodayStepState[] = new Array(timeline.length).fill("future");

  for (let i = 0; i < timeline.length; i++) {
    if (t >= timeline[i].start_at && t < endTime(i)) {
      for (let j = 0; j < i; j++) states[j] = "past";
      states[i] = "current";
      return states;
    }
  }

  // どの行程にも含まれない場合。
  // 最終行程の終了時刻を過ぎていたら全部 past。
  if (timeline.length > 0 && t >= endTime(timeline.length - 1)) {
    states.fill("past");
    return states;
  }

  // 空き時間：最先の未達行程（t < start_at）を current に繰り上げ、それ以前を past にする。
  for (let i = 0; i < timeline.length; i++) {
    if (t < timeline[i].start_at) {
      for (let j = 0; j < i; j++) states[j] = "past";
      states[i] = "current";
      break;
    }
  }
  return states;
}