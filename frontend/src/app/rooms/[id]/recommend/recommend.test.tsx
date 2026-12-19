import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { SWRConfig } from "swr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Mock } from "vitest";

import type { Plan, PlanResponse } from "@/lib/api";
import { ApiError } from "@/lib/api";
import { Recommend, loadErrorMessage } from "./recommend";

const { selectPlan, fetcher, fetchRoom, insertRest } = vi.hoisted(() => ({
  selectPlan: vi.fn(),
  fetcher: vi.fn(),
  fetchRoom: vi.fn(),
  insertRest: vi.fn(),
}));

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return { ...actual, selectPlan, fetcher, fetchRoom, insertRest };
});

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

function plan(over: Partial<Plan> = {}): Plan {
  return {
    plan_id: "p_std",
    label: "standard",
    label_ja: "標準プラン",
    burden_score: 50,
    breakdown: { steps: 5400, move_min: 120, rests: 2, cost: 26000, stairs_count: 0 },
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
    timeline: [{ index: 0, type: "spot", name: "朝風呂", start_at: "10:30", duration_min: 60 }],
    heat_risk: [],
    ...over,
  };
}

function response(over: Partial<PlanResponse> = {}): PlanResponse {
  return {
    generated_at: "2026-01-01T09:00:00",
    group_summary: {
      based_on: "参加者4名の回答",
      max_walk_min: 30,
      stairs_ok: false,
      break_every_min: 60,
      toilet_priority: true,
    },
    relaxation: { applied: false, steps: [], message: null },
    excluded: { hotels: 2, spots: 0, reason_top: "エレベーターなし（2件）" },
    plans: [
      plan({
        plan_id: "p_easy",
        label: "easy",
        label_ja: "ゆったりプラン",
        why: "最も歩行の短い方に合わせています",
        breakdown: { steps: 2400, move_min: 55, rests: 4, cost: 34000, stairs_count: 0 },
      }),
      plan({
        plan_id: "p_std",
        label: "standard",
        label_ja: "標準プラン",
        why: "見どころを ほどよく",
        breakdown: { steps: 5400, move_min: 120, rests: 2, cost: 26000, stairs_count: 1 },
      }),
      plan({
        plan_id: "p_full",
        label: "full",
        label_ja: "しっかりプラン",
        why: "名所を たくさん",
        breakdown: { steps: 7200, move_min: 150, rests: 1, cost: 22000, stairs_count: 2 },
      }),
    ],
    ...over,
  };
}

function renderRecommend() {
  return render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <Recommend roomId="123" />
    </SWRConfig>,
  );
}

function card(labelJa: string): HTMLElement {
  const heading = screen.getByRole("heading", { name: labelJa });
  const node = heading.closest("section");
  if (!node) throw new Error(`計画カードの <section> が見つかりません: ${labelJa}`);
  return node;
}

beforeEach(() => {
  vi.clearAllMocks();
  push.mockClear();
  fetcher.mockImplementation((path: string) => {
    if (path === "/rooms/123/plans") return Promise.resolve(response());
    return Promise.resolve(undefined);
  });
  selectPlan.mockResolvedValue({
    selected_plan_id: "p_std",
    phase: "selected",
    booking: { status: "mock", message: "デモのため、実際の予約や支払いは行われません。" },
  });
  insertRest.mockResolvedValue({
    plan_id: "p_std",
    burden_score: 48,
    breakdown: { steps: 5700, move_min: 120, rests: 3, cost: 26000, stairs_count: 1 },
    inserted: { index: 1, type: "rest", name: "休憩処", start_at: "11:30", duration_min: 30, bookable: true },
    timeline: [
      { index: 0, type: "spot", name: "朝風呂", start_at: "10:30", duration_min: 60 },
      { index: 1, type: "rest", name: "休憩処", start_at: "11:30", duration_min: 30, bookable: true },
      { index: 2, type: "spot", name: "見学", start_at: "12:00", duration_min: 60 },
    ],
  });
  (fetchRoom as Mock).mockResolvedValue({
    room_id: "123",
    is_organizer: true,
  });
});

afterEach(() => {
  document.body.innerHTML = "";
});

describe("Recommend", () => {
  it("T-01: relaxation.applied=false で3案のカードと見出しが表示される", async () => {
    renderRecommend();

    expect(
      screen.getByRole("heading", { name: "3つの プランから えらんでください" }),
    ).toBeInTheDocument();

    const cards = await screen.findAllByRole("heading", { level: 3 });
    expect(cards).toHaveLength(3);
    expect(
      screen.getByRole("heading", { name: "ゆったりプラン" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "標準プラン" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "しっかりプラン" })).toBeInTheDocument();
  });

  it("T-02: 標準プランの内訳に歩数4項目が併記される", async () => {
    renderRecommend();

    await screen.findByRole("heading", { name: "標準プラン" });
    const std = within(card("標準プラン"));
    expect(std.getByText("5,400歩")).toBeInTheDocument();
    expect(std.getByText("2時間")).toBeInTheDocument();
    expect(std.getByText("2回")).toBeInTheDocument();
    expect(std.getByText("26,000円")).toBeInTheDocument();
  });

  it("T-03: 各カードに why（なぜこの案か）が表示される", async () => {
    renderRecommend();

    await screen.findByRole("heading", { name: "ゆったりプラン" });
    expect(
      within(card("ゆったりプラン")).getByText("最も歩行の短い方に合わせています"),
    ).toBeInTheDocument();
    expect(within(card("標準プラン")).getByText("見どころを ほどよく")).toBeInTheDocument();
    expect(within(card("しっかりプラン")).getByText("名所を たくさん")).toBeInTheDocument();
  });

  it("T-04: リコバッジは p_std にだけ表示される", async () => {
    renderRecommend();

    await screen.findByRole("heading", { name: "標準プラン" });
    expect(within(card("標準プラン")).getByText("みんなに ちょうどよい")).toBeInTheDocument();
    expect(within(card("ゆったりプラン")).queryByText("みんなに ちょうどよい")).not.toBeInTheDocument();
    expect(within(card("しっかりプラン")).queryByText("みんなに ちょうどよい")).not.toBeInTheDocument();
  });

  it("T-05: relaxation.applied=true なら message を表示する", async () => {
    fetcher.mockResolvedValue(
      response({
        relaxation: { applied: true, steps: ["shuttle_required"], message: "送迎なしの宿も含めています。" },
      }),
    );
    renderRecommend();

    expect(
      await screen.findByText("送迎なしの宿も含めています。"),
    ).toBeInTheDocument();
  });

  it("T-06: p_std を選ぶ→確認→selectPlan('123','p_std') が1回・遷移先 /rooms/123", async () => {
    renderRecommend();

    await screen.findByRole("heading", { name: "標準プラン" });
    fireEvent.click(within(card("標準プラン")).getByRole("button", { name: "選ぶ" }));

    const confirm = screen.getByRole("button", { name: "このプランに決める" });
    fireEvent.click(confirm);

    await waitFor(() => expect(selectPlan).toHaveBeenCalledTimes(1));
    expect(selectPlan).toHaveBeenCalledWith("123", "p_std", 0);
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith("/rooms/123"),
    );
  });

  it("T-07: 選択が403で失敗→モーダルが開いたままエラー帯が出て再試行できる", async () => {
    selectPlan.mockRejectedValue(new ApiError(403, "forbidden"));
    renderRecommend();

    await screen.findByRole("heading", { name: "しっかりプラン" });
    fireEvent.click(within(card("しっかりプラン")).getByRole("button", { name: "選ぶ" }));
    fireEvent.click(screen.getByRole("button", { name: "このプランに決める" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("プランを 決められませんでした。もう一度お試しください。");

    const confirm = screen.getByRole("button", { name: "このプランに決める" });
    expect(confirm).not.toBeDisabled();
    expect(screen.getByRole("button", { name: "閉じる" })).toBeInTheDocument();
  });

  it("T-08: GET plans が500で失敗→エラー帯と再読み込みボタンが出てプランカードは無い", async () => {
    fetcher.mockRejectedValue(new ApiError(500, "boom"));
    renderRecommend();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("プランを 読みこめませんでした。もう一度お試しください。");
    expect(
      screen.getByRole("button", { name: "再読み込み" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "標準プラン" }),
    ).not.toBeInTheDocument();
  });

  it("T-12: GET plans が 422 NOT_CONFIRMED → 専用文言と再読み込みボタン", async () => {
    fetcher.mockRejectedValue(new ApiError(422, "not_confirmed"));
    renderRecommend();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("メンバーを 確定してから もう一度お試しください。");
    expect(
      screen.getByRole("button", { name: "再読み込み" }),
    ).toBeInTheDocument();
  });

  it("T-13: GET plans が通信断 (TypeError) → つながりません の文言", async () => {
    fetcher.mockRejectedValue(new TypeError("fetch failed"));
    renderRecommend();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("つながりませんでした。電波の良い場所でお試しください。");
    expect(
      screen.getByRole("button", { name: "再読み込み" }),
    ).toBeInTheDocument();
  });

  it("S-503 T-10: AREA_NOT_SET のエラーコードは行き先の文言を返す", () => {
    const message = loadErrorMessage(new ApiError(422, "行き先を決めてください", "AREA_NOT_SET"));
    expect(message).toContain("行き先を 決めてから");
    expect(message).not.toContain("メンバーを 確定してから");
  });

  it("T-09: move_min=55 は「55分」になり cost=28000 は「28,000円」になる", async () => {
    fetcher.mockResolvedValue(
      response({
        plans: [
          plan({ plan_id: "p_easy", label: "easy", label_ja: "ゆったりプラン", breakdown: { steps: 3200, move_min: 55, rests: 3, cost: 28000, stairs_count: 0 } }),
          plan({ plan_id: "p_std", label: "standard", label_ja: "標準プラン", breakdown: { steps: 5400, move_min: 120, rests: 2, cost: 26000, stairs_count: 1 } }),
          plan({ plan_id: "p_full", label: "full", label_ja: "しっかりプラン", breakdown: { steps: 7200, move_min: 150, rests: 1, cost: 22000, stairs_count: 2 } }),
        ],
      }),
    );
    renderRecommend();

    await screen.findByRole("heading", { name: "ゆったりプラン" });
    const easy = within(card("ゆったりプラン"));
    expect(easy.getByText("55分")).toBeInTheDocument();
    expect(easy.getByText("28,000円")).toBeInTheDocument();
    expect(easy.queryByText("1時間")).not.toBeInTheDocument();
    expect(easy.queryByText("0時間55分")).not.toBeInTheDocument();
  });

  it("T-10: 取得後は「プランを つくっています…」が表示されない", async () => {
    renderRecommend();

    await screen.findByRole("heading", { name: "標準プラン" });
    await waitFor(() =>
      expect(screen.queryByText("プランを つくっています…")).not.toBeInTheDocument(),
    );
    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(3);
  });

  it("T-11: group_summary の個別数値ラベル・個人名を表示しない", async () => {
    renderRecommend();

    await screen.findByRole("heading", { name: "標準プラン" });
    expect(screen.queryByText(/参加者\d+名/)).not.toBeInTheDocument();
    expect(screen.queryByText(/何歩まで/)).not.toBeInTheDocument();
    expect(screen.queryByText("階段")).not.toBeInTheDocument();
    expect(screen.queryByText("田中さん")).not.toBeInTheDocument();
  });

  it("T-14: 非幹事には『選ぶ』ボタンが出ず、幹事が決定すると告知される", async () => {
    (fetchRoom as Mock).mockResolvedValue({
      room_id: "123",
      is_organizer: false,
    });

    renderRecommend();

    await screen.findByRole("heading", { name: "標準プラン" });
    expect(screen.queryByRole("button", { name: "選ぶ" })).not.toBeInTheDocument();
    expect(
      screen.getAllByText(/プランの決定は 幹事の方が 行います/),
    ).toHaveLength(3);
    expect(
      screen.getByText(/ご覧いただけます。決定は 幹事の方が 行います/),
    ).toBeInTheDocument();
  });

  it("T-F01: 幹事が休憩をふやすと insertRest('123','p_std') が位置指定なしで呼ばれ該当カードだけ更新される", async () => {
    renderRecommend();

    await screen.findByRole("heading", { name: "標準プラン" });
    const std = within(card("標準プラン"));
    expect(std.getByText("2回")).toBeInTheDocument();

    fireEvent.click(std.getByRole("button", { name: "休憩を1つふやす" }));

    await waitFor(() => expect(insertRest).toHaveBeenCalledTimes(1));
    // 位置指定なしで count=1 を渡して呼ばれる（メインの休憩ボタンは累積の1回目）
    expect(insertRest).toHaveBeenCalledWith("123", "p_std", undefined, 30, 1);
    await waitFor(() => expect(std.getByText("3回")).toBeInTheDocument());
    // 他のカードは変わらない
    expect(within(card("ゆったりプラン")).getByText("4回")).toBeInTheDocument();
  });

  it("T-F05: 2回目以降は累積 count を送る（1→2）", async () => {
    renderRecommend();

    await screen.findByRole("heading", { name: "標準プラン" });
    const std = within(card("標準プラン"));
    const button = std.getByRole("button", { name: "休憩を1つふやす" });

    fireEvent.click(button);
    await waitFor(() => expect(insertRest).toHaveBeenCalledTimes(1));
    expect(insertRest).toHaveBeenLastCalledWith("123", "p_std", undefined, 30, 1);

    // 2回目の操作は count=2（最初の検索結果に2つ休憩を足す）
    fireEvent.click(button);
    await waitFor(() => expect(insertRest).toHaveBeenCalledTimes(2));
    expect(insertRest).toHaveBeenLastCalledWith("123", "p_std", undefined, 30, 2);
  });

  it("T-F02: 休憩が409で失敗すると『これ以上 休憩を ふやせません。』が出てボタンは押せるまま", async () => {
    insertRest.mockRejectedValue(new ApiError(409, "no_rest_spot"));
    renderRecommend();

    await screen.findByRole("heading", { name: "標準プラン" });
    const std = within(card("標準プラン"));
    const button = std.getByRole("button", { name: "休憩を1つふやす" });
    fireEvent.click(button);

    expect(await std.findByText("これ以上 休憩を ふやせません。")).toBeInTheDocument();
    expect(button).not.toBeDisabled();
  });

  it("T-F03: 非幹事には『休憩を1つふやす』ボタンが表示されない", async () => {
    (fetchRoom as Mock).mockResolvedValueOnce({
      room_id: "123",
      is_organizer: false,
    });

    renderRecommend();

    await screen.findByRole("heading", { name: "標準プラン" });
    expect(
      screen.queryByRole("button", { name: "休憩を1つふやす" }),
    ).not.toBeInTheDocument();
  });

  it("T-F04: 休憩追加中は連打しても insertRest は1回しか呼ばれない", async () => {
    renderRecommend();

    await screen.findByRole("heading", { name: "標準プラン" });
    const std = within(card("標準プラン"));
    const button = std.getByRole("button", { name: "休憩を1つふやす" });

    fireEvent.click(button);
    fireEvent.click(button);
    fireEvent.click(button);

    await waitFor(() => expect(insertRest).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(std.getByText("3回")).toBeInTheDocument());
  });
});