import { afterEach, describe, expect, it, vi } from "vitest";

import type { TimelineItem } from "@/lib/api";
import { fetchLive, insertRest, nameToTodayStepState, submitReview } from "@/lib/api";

function timelineItem(over: Partial<TimelineItem> = {}): TimelineItem {
  return {
    index: 0,
    type: "spot",
    name: "朝風呂",
    start_at: "09:00",
    duration_min: 60,
    ...over,
  };
}

describe("nameToTodayStepState (T-11)", () => {
  const timeline = [
    timelineItem({ index: 0, name: "朝風呂", start_at: "09:00", duration_min: 60 }),
    timelineItem({ index: 1, name: "散歩", start_at: "10:00", duration_min: 90 }),
    timelineItem({ index: 2, name: "温泉", start_at: "11:30", duration_min: 60 }),
  ];

  it("T-11a: 現在行程の途中は current、その前は past、その後は future になる", () => {
    // server_time 10:45 は「散歩」[10:30, 12:00) の中
    expect(nameToTodayStepState("2026-01-01T10:45:00", timeline)).toEqual([
      "past",
      "current",
      "future",
    ]);
  });

  it("T-11b: 現在行程の終了時刻（start+duration）をちょうど過ぎると past に繰り上がり、次が current になる", () => {
    // 「朝風呂」[09:00, 10:00)。server_time 10:00 はちょうど終了 → 散歩側へ
    expect(nameToTodayStepState("2026-01-01T10:00:00", timeline)).toEqual([
      "past",
      "current",
      "future",
    ]);
  });

  it("T-11c: 最初の行程より前でも最先の未達行程が current になる", () => {
    // まだ何も始まっていないが、最初に向かう行程（朝風呂）が現在地扱いになる。
    expect(nameToTodayStepState("2026-01-01T08:00:00", timeline)).toEqual([
      "current",
      "future",
      "future",
    ]);
  });

  it("T-11d: 最終行程の終了後は全部 past", () => {
    // 「温泉」[12:30, 13:30)
    expect(nameToTodayStepState("2026-01-01T14:00:00", timeline)).toEqual([
      "past",
      "past",
      "past",
    ]);
  });

  it("T-11e: 行程の空き時間では最先の未達行程が current になる（「すべておわりました」と見做さない）", () => {
    // 朝風呂[09:00,10:00) → 散歩[11:00,13:00) → 温泉[13:30,14:30)。
    // 10:30 は「移動・休憩の空き時間」で、まだ始まっていない散歩を current とみなす。
    const gapped = [
      timelineItem({ index: 0, name: "朝風呂", start_at: "09:00", duration_min: 60 }),
      timelineItem({ index: 1, name: "散歩", start_at: "11:00", duration_min: 120 }),
      timelineItem({ index: 2, name: "温泉", start_at: "13:30", duration_min: 60 }),
    ];
    expect(nameToTodayStepState("2026-01-01T10:30:00", gapped)).toEqual([
      "past",
      "current",
      "future",
    ]);
  });
});

describe("fetchLive", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("since が null のとき ?since を付けずに GET /rooms/{id}/live を叩く", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          server_time: "2026-01-01T10:00:00",
          events: [],
          next_since: "s2",
          state: { cumulative_steps: 4200, since_last_rest_min: 20 },
        }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await fetchLive("123", null);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url] = fetchMock.mock.calls[0];
    expect(url).toContain("/rooms/123/live");
    expect(url).not.toContain("since=");
  });

  it("since が指定されたら ?since= を付けて GET /rooms/{id}/live を叩く", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          server_time: "2026-01-01T10:00:00",
          events: [],
          next_since: "s3",
          state: { cumulative_steps: 4200, since_last_rest_min: 20 },
        }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await fetchLive("123", "s2");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url] = fetchMock.mock.calls[0];
    expect(url).toContain("since=s2");
  });

  it("サーバーが非2xx なら ApiError を投げる", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    await expect(fetchLive("123", null)).rejects.toThrow();
  });
});

describe("insertRest (F401-T-04)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("指定区間の後へ30分の休憩をPOSTする", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          plan_id: "p_std",
          burden_score: 35,
          breakdown: {
            steps: 5200,
            move_min: 35,
            rests: 3,
            cost: 12600,
            stairs_count: 1,
          },
          inserted: {
            index: 3,
            type: "rest",
            name: "喫茶 みなも",
            start_at: "15:30",
            duration_min: 30,
          },
          timeline: [],
        }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await insertRest("123", "p_std", { afterIndex: 2 }, 30);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/rooms/123/plans/p_std/rests");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      after_index: 2,
      duration_min: 30,
    });
  });

  it("insertAt（HH:MM）で時刻位置の休憩をPOSTする", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          plan_id: "p_std",
          burden_score: 35,
          breakdown: {
            steps: 5200,
            move_min: 35,
            rests: 3,
            cost: 12600,
            stairs_count: 1,
          },
          inserted: {
            index: 2,
            type: "rest",
            name: "喫茶 みなも",
            start_at: "12:45",
            duration_min: 30,
          },
          timeline: [],
        }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await insertRest("123", "p_std", { insertAt: "12:45" }, 30);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/rooms/123/plans/p_std/rests");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      insert_at: "12:45",
      duration_min: 30,
    });
  });

  it("count を渡すと count を本文に含めてPOSTする（未確定プランの累積）", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          plan_id: "p_std",
          burden_score: 35,
          breakdown: { steps: 5200, move_min: 35, rests: 4, cost: 12600, stairs_count: 1 },
          inserted: { index: 3, type: "rest", name: "喫茶 みなも", start_at: "15:30", duration_min: 30 },
          timeline: [],
        }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await insertRest("123", "p_std", undefined, 30, 3);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/rooms/123/plans/p_std/rests");
    expect(JSON.parse(String(init.body))).toEqual({
      duration_min: 30,
      count: 3,
    });
  });
});

describe("submitReview (F-402)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("POST /rooms/{id}/reviews を feeling を含む JSON で叩く", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({ accepted: true, message: "-", profile_updated: true }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await submitReview("123", "a_bit_hard");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain("/rooms/123/reviews");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ feeling: "a_bit_hard" });
  });

  it("サーバーが非2xx なら ApiError を投げる", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    await expect(submitReview("123", "easy")).rejects.toThrow();
  });
});
