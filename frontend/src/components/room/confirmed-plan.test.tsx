import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { SWRConfig } from "swr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Plan, PlanResponse, RoomDetail } from "@/lib/api";
import { ApiError } from "@/lib/api";
import { ConfirmedPlan } from "./confirmed-plan";

const { fetcher, insertRest } = vi.hoisted(() => ({
  fetcher: vi.fn(),
  insertRest: vi.fn(),
}));

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return { ...actual, fetcher, insertRest };
});

function plan(over: Partial<Plan> = {}): Plan {
  return {
    plan_id: "p_std",
    label: "standard",
    label_ja: "標準プラン",
    burden_score: 50,
    breakdown: { steps: 5000, move_min: 40, rests: 2, cost: 12000, stairs_count: 1 },
    why: "見どころを ほどよく",
    hotel: {
      hotel_id: "h_1",
      name: "熱海の宿",
      badges: ["shuttle"],
      badge_source: {},
      bath_distance_m: 40,
      price: 26000,
      image_url: "https://example.com/hotel.jpg",
    },
    timeline: [
      { index: 0, type: "spot", name: "朝風呂", start_at: "10:30", duration_min: 60 },
      { index: 1, type: "rest", name: "休憩", start_at: "12:00", duration_min: 30 },
      { index: 2, type: "spot", name: "浜辺", start_at: "14:00", duration_min: 90 },
    ],
    heat_risk: [],
    ...over,
  };
}

function response(over: Partial<PlanResponse> = {}): PlanResponse {
  return {
    generated_at: "2026-01-01T09:00:00",
    group_summary: { based_on: "参加者4名の回答" } as PlanResponse["group_summary"],
    relaxation: { applied: false, steps: [], message: null },
    excluded: { hotels: 0, spots: 0, reason_top: "" },
    plans: [
      plan({ plan_id: "p_easy", label: "easy", label_ja: "ゆったりプラン" }),
      plan(),
      plan({ plan_id: "p_full", label: "full", label_ja: "しっかりプラン" }),
    ],
    ...over,
  };
}

function room(over: Partial<RoomDetail> = {}): RoomDetail {
  return {
    room_id: "123",
    title: "秋の熱海 family旅",
    date: "2026-11-18",
    area: "atami",
    area_name: "熱海",
    headcount: 4,
    joined_count: 4,
    answered_count: 4,
    is_organizer: true,
    my_answered: true,
    plans_ready: true,
    selected_plan_id: "p_std",
    phase: "selected",
    purpose: { places: [], activities: [], foods: [] },
    invite_code: null,
    invite_url: null,
    ...over,
  };
}

function renderConfirmed(roomId = "123") {
  return render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <ConfirmedPlan roomId={roomId} />
    </SWRConfig>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  insertRest.mockReset();
  fetcher.mockImplementation((path: string) => {
    if (path === "/rooms/123") return Promise.resolve(room());
    if (path === "/rooms/123/plans") return Promise.resolve(response());
    return Promise.resolve(undefined);
  });
});

afterEach(() => {
  document.body.innerHTML = "";
});

describe("ConfirmedPlan", () => {
  it("T-01: 選択済みプランの名前と時系列（開始時刻昇順）の旅程が描画される", async () => {
    renderConfirmed();

    expect(
      await screen.findByRole("heading", { name: "標準プラン" }),
    ).toBeInTheDocument();

    const timeline = screen
      .getAllByText("朝風呂")
      .map((el) => el.closest("ol"))
      .find((el): el is HTMLOListElement => el !== null);
    if (!timeline) throw new Error("timeline の <ol> が見つかりません");
    const items = within(timeline).getAllByRole("listitem");
    expect(items[0].textContent).toContain("10:30");
    expect(items[1].textContent).toContain("12:00");
    expect(items[2].textContent).toContain("14:00");
  });

  it("T-02: breakdown の内訳（歩数・時間・休憩・費用）が併記される", async () => {
    fetcher.mockImplementation((path: string) => {
      if (path === "/rooms/123") return Promise.resolve(room());
      if (path === "/rooms/123/plans")
        return Promise.resolve(
          response({
            plans: [plan({ breakdown: { steps: 5000, move_min: 40, rests: 2, cost: 12000, stairs_count: 1 } })],
          }),
        );
      return Promise.resolve(undefined);
    });

    renderConfirmed();

    await screen.findByRole("heading", { name: "標準プラン" });
    expect(screen.getByText("5,000歩")).toBeInTheDocument();
    expect(screen.getByText("40分")).toBeInTheDocument();
    expect(screen.getByText("休憩2回")).toBeInTheDocument();
    expect(screen.getByText("¥12,000")).toBeInTheDocument();
  });

  it("T-03: selected_plan_id が null なら空状態を表示し旅程は描画しない", async () => {
    fetcher.mockImplementation((path: string) => {
      if (path === "/rooms/123") return Promise.resolve(room({ selected_plan_id: null }));
      return Promise.resolve(undefined);
    });

    renderConfirmed();

    expect(
      await screen.findByText("まだ プランが 決まっていません"),
    ).toBeInTheDocument();
    expect(screen.queryByText("朝風呂")).not.toBeInTheDocument();
  });

  it("T-04: GET /rooms が 404 なら alert に「この旅行のページが見つかりません」", async () => {
    fetcher.mockRejectedValue(new ApiError(404, "not found"));

    renderConfirmed();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("この旅行のページが見つかりません");
  });

  it("T-05: 宿泊料金のカード（合計金額・支払う）が宿の下に表示される", async () => {
    renderConfirmed();

    expect(
      await screen.findByText("宿泊料金（デモ）"),
    ).toBeInTheDocument();
    expect(screen.getByText("¥26,000")).toBeInTheDocument();
    expect(screen.getByText("¥104,000")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /支払う/ }),
    ).toBeInTheDocument();
  });

  it("T-06: 支払う を押すと 支払い済み に変わる", async () => {
    renderConfirmed();

    const payButton = await screen.findByRole("button", { name: /支払う/ });
    fireEvent.click(payButton);
    expect(
      await screen.findByText("支払い済み"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /支払う/ })).not.toBeInTheDocument();
  });

  it("T-11: 描画HTMLにメンバー名・members・個人の制約値が含まれない", async () => {
    renderConfirmed();

    await screen.findByRole("heading", { name: "標準プラン" });

    const html = document.body.innerHTML;
    expect(html).not.toContain("members");
    expect(html).not.toMatch(/田中さん|鈴木さん|佐藤さん/);
    expect(html).not.toContain("stairs_count");
    expect(html).not.toContain("based_on");
  });

  it("F401-T-01: 1日の行程を時間×負担の折れ線グラフで表示し、休憩を追加できる", async () => {
    renderConfirmed();

    const graph = await screen.findByRole("img", {
      name: "時間を横軸、負担を縦軸にした折れ線グラフ",
    });
    expect(graph).toBeInTheDocument();
    expect(screen.getByText("負担 50 / 100")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "グラフを タップして 休憩を 追加" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "負担が いちばん 大きい 区間の 近くに ＋休憩",
      }),
    ).toBeInTheDocument();
  });

  it("F401-T-02: 休憩追加の返却値でグラフ・内訳・行程をすぐ更新する", async () => {
    insertRest.mockResolvedValue({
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
        bookable: true,
      },
      timeline: [
        {
          index: 0,
          type: "spot",
          name: "朝風呂",
          start_at: "10:30",
          duration_min: 60,
        },
        {
          index: 1,
          type: "rest",
          name: "休憩",
          start_at: "12:00",
          duration_min: 30,
        },
        {
          index: 2,
          type: "spot",
          name: "浜辺",
          start_at: "14:00",
          duration_min: 90,
        },
        {
          index: 3,
          type: "rest",
          name: "喫茶 みなも",
          start_at: "15:30",
          duration_min: 30,
        },
      ],
    });
    renderConfirmed();

    fireEvent.click(
      await screen.findByRole("button", {
        name: "負担が いちばん 大きい 区間の 近くに ＋休憩",
      }),
    );

    await waitFor(() => {
      expect(insertRest).toHaveBeenCalledWith(
        "123",
        "p_std",
        expect.objectContaining({ insertAt: expect.any(String) }),
        30,
      );
    });
    expect(await screen.findByText("休憩3回")).toBeInTheDocument();
    expect(screen.getAllByText("喫茶 みなも").length).toBeGreaterThan(0);
    expect(screen.getByText("負担 35 / 100")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "休憩を追加しました。からだの負担が軽くなりました。",
    );
  });

  it("F401-T-02b: グラフをタップするとタップ時刻で休憩を追加する", async () => {
    insertRest.mockResolvedValue({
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
        start_at: "12:45",
        duration_min: 30,
        bookable: true,
      },
      timeline: [
        {
          index: 0,
          type: "spot",
          name: "朝風呂",
          start_at: "10:30",
          duration_min: 60,
        },
        {
          index: 1,
          type: "rest",
          name: "休憩",
          start_at: "12:00",
          duration_min: 30,
        },
        {
          index: 2,
          type: "spot",
          name: "浜辺",
          start_at: "12:45",
          duration_min: 45,
        },
        {
          index: 3,
          type: "rest",
          name: "喫茶 みなも",
          start_at: "13:30",
          duration_min: 30,
        },
        {
          index: 4,
          type: "spot",
          name: "浜辺",
          start_at: "14:00",
          duration_min: 90,
        },
      ],
    });
    renderConfirmed();

    const graphButton = await screen.findByRole("button", {
      name: "グラフを タップして 休憩を 追加",
    });
    fireEvent.click(graphButton);

    await waitFor(() => {
      expect(insertRest).toHaveBeenCalledTimes(1);
      expect(insertRest).toHaveBeenCalledWith(
        "123",
        "p_std",
        expect.objectContaining({ insertAt: expect.any(String) }),
        30,
      );
    });
  });

  it("F401-T-03: 休憩候補が無い場合は元のグラフを保って案内する", async () => {
    insertRest.mockRejectedValue(new ApiError(409, "no rest spot"));
    renderConfirmed();

    fireEvent.click(
      await screen.findByRole("button", {
        name: "負担が いちばん 大きい 区間の 近くに ＋休憩",
      }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "休憩できる場所が見つかりませんでした。",
    );
    expect(screen.getByText("負担 50 / 100")).toBeInTheDocument();
  });

  it("F401-T-04: 2日以上の日程では日目タブが出て、選んだ日でグラフを描き分ける", async () => {
    fetcher.mockImplementation((path: string) => {
      if (path === "/rooms/123") return Promise.resolve(room());
      if (path === "/rooms/123/plans")
        return Promise.resolve(
          response({
            plans: [
              plan({
                timeline: [
                  { index: 0, day: 1, type: "spot", name: "1日目 観光", start_at: "09:00", duration_min: 120 },
                  { index: 1, day: 2, type: "spot", name: "2日目 観光", start_at: "09:30", duration_min: 90 },
                ],
              }),
            ],
          }),
        );
      return Promise.resolve(undefined);
    });

    renderConfirmed();

    const tabs = await screen.findAllByRole("tab");
    expect(tabs).toHaveLength(2);
    expect(tabs[0]).toHaveAttribute("aria-label", "1日目の 負担を みる");
    expect(tabs[1]).toHaveAttribute("aria-label", "2日目の 負担を みる");
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");

    const graph = screen.getByRole("img", {
      name: "時間を横軸、負担を縦軸にした折れ線グラフ",
    });
    expect(graph.textContent).toContain("09:00");
    expect(graph.textContent).not.toContain("2日目");

    fireEvent.click(tabs[1]);
    expect(tabs[1]).toHaveAttribute("aria-selected", "true");
    expect(graph.textContent).toContain("09:30");
  });

  it("F401-T-05: 日帰り（1日のみ）では日目タブを出さない", async () => {
    renderConfirmed();

    await screen.findByRole("heading", { name: "標準プラン" });
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
  });
});
