import { describe, expect, it } from "vitest";

import type { TimelineItem } from "@/lib/api";
import { nameToTodayStepState } from "@/lib/time";

function timelineItem(over: Partial<TimelineItem> = {}): TimelineItem {
  return {
    index: 0,
    type: "stay",
    name: "A",
    start_at: "10:00",
    duration_min: 60,
    ...over,
  };
}

describe("nameToTodayStepState (R-FRONT1 T-07)", () => {
  it("T-07: server_time 11:20 で、1件目[10:00,11:00)は過ぎ、2件目[11:30,12:30)未達なら ['past','current']", () => {
    const timeline = [
      timelineItem({ index: 0, name: "A", start_at: "10:00", duration_min: 60 }),
      timelineItem({ index: 1, name: "B", start_at: "11:30", duration_min: 60 }),
    ];
    // 10:00 [start, end) を 11:20 はちょうど過ぎている。11:30 はまだ始まっていない。
    expect(nameToTodayStepState("2026-01-01T11:20:00", timeline)).toEqual([
      "past",
      "current",
    ]);
  });

  it("T-07b: parseHM 等を含む time.ts は pure な関数として移設されている（再export しても既存 API が落ちないことは別テストで担保）", () => {
    const timeline = [
      timelineItem({ index: 0, start_at: "09:00", duration_min: 60 }),
    ];
    expect(nameToTodayStepState("2026-01-01T09:30:00", timeline)).toEqual([
      "current",
    ]);
  });
});