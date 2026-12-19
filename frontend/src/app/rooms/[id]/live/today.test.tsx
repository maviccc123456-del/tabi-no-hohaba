import { act, render, screen } from "@testing-library/react";
import { SWRConfig } from "swr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {
  LiveEvent,
  LiveResponse,
  PlanResponse,
  RoomDetail,
  TimelineItem,
} from "@/lib/api";
import { ApiError } from "@/lib/api";
import { Today } from "./today";

const { fetchRoom, fetchLive, fetchPlans, forceRest } = vi.hoisted(() => ({
  fetchRoom: vi.fn(),
  fetchLive: vi.fn(),
  fetchPlans: vi.fn(),
  forceRest: vi.fn(),
}));

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return { ...actual, fetchRoom, fetchLive, fetchPlans, forceRest };
});

function timelineItem(over: Partial<TimelineItem> = {}): TimelineItem {
  return {
    index: 0,
    type: "spot",
    name: "朝風呂",
    start_at: "10:00",
    duration_min: 60,
    ...over,
  };
}

const TIMELINE = [
  timelineItem({ index: 0, name: "朝風呂", start_at: "10:00", duration_min: 60 }),
  timelineItem({ index: 1, name: "散歩", start_at: "11:00", duration_min: 120 }),
  timelineItem({ index: 2, name: "温泉", start_at: "13:00", duration_min: 60 }),
];

function room(over: Partial<RoomDetail> = {}): RoomDetail {
  return {
room_id: "123",
    title: "箱根の旅",
    date: "2026-11-18",
    area: "hakone",
    area_name: "箱根",
    headcount: 4,
    joined_count: 4,
    answered_count: 4,
    is_organizer: true,
    my_answered: true,
    plans_ready: true,
    selected_plan_id: "p_easy",
    phase: "traveling",
    purpose: { places: [], activities: [], foods: [] },
    invite_code: null,
    invite_url: null,
    ...over,
  };
}

function plans(over: Partial<PlanResponse> = {}): PlanResponse {
  return {
    generated_at: "2026-01-01T09:00:00",
    group_summary: { based_on: "参加者4名の回答" },
    relaxation: { applied: false, steps: [], message: null },
    excluded: { hotels: 0, spots: 0, reason_top: "" },
    plans: [
      {
        plan_id: "p_easy",
        label: "easy",
        label_ja: "ゆったりプラン",
        burden_score: 20,
        breakdown: { steps: 5000, move_min: 55, rests: 4, cost: 34000, stairs_count: 0 },
        why: "最も歩行の短い方に合わせています",
        hotel: null,
        timeline: TIMELINE,
        heat_risk: [],
      },
    ],
    ...over,
  };
}

const restSuggestion: LiveEvent = {
  event_id: "ev_2",
  type: "rest_suggestion",
  created_at: "2026-01-01T11:21:00",
  message: "そろそろ休憩しませんか",
  action: { label: "Cafe R（箱根湯本）", spot_id: "spot_hakone_cafe_r" },
};

const heatWarning: LiveEvent = {
  event_id: "ev_1",
  type: "heat_warning",
  created_at: "2026-01-01T10:30:00",
  message: "暑さ指数が高くなります",
  action: null,
};

const paceGap: LiveEvent = {
  event_id: "ev_3",
  type: "pace_gap",
  created_at: "2026-01-01T11:10:00",
  message: "少し間隔が開いています",
  action: null,
};

function liveResponse(over: Partial<LiveResponse> = {}): LiveResponse {
  return {
    server_time: "2026-01-01T11:20:00",
    events: [],
    next_since: "s2",
    state: { cumulative_steps: 4200, since_last_rest_min: 30 },
    ...over,
  };
}

/** fake timer で SWR の非同期（microtask / 依存の再帰フェッチ）を流し切る。 */
async function settle() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(50);
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
}

function renderToday() {
  vi.useFakeTimers();
  render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <Today roomId="123" />
    </SWRConfig>,
  );
}

/** 描画して room→live/plans の初期フェッチを完了させる。 */
async function mount() {
  renderToday();
  await settle();
}

beforeEach(() => {
  vi.clearAllMocks();
  fetchRoom.mockResolvedValue(room());
  fetchPlans.mockResolvedValue(plans());
  fetchLive.mockImplementation((_roomId: string, since: string | null) =>
    since === null
      ? Promise.resolve(liveResponse())
      : Promise.resolve(
          liveResponse({
            next_since: "s3",
            events: [restSuggestion],
            server_time: "2026-01-01T11:21:00",
          }),
        ),
  );
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.useRealTimers();
});

describe("Today", () => {
  it("T-01: 当日画面が表示され、fetchLive は初回 since なしで呼ばれる", async () => {
    await mount();

    expect(screen.getByRole("heading", { name: "きょうの 旅" })).toBeInTheDocument();
    expect(screen.getByText(/いま \d{2}:\d{2}/)).toBeInTheDocument();
    expect(screen.getAllByText("散歩").length).toBeGreaterThan(0);
    expect(screen.getByRole("progressbar")).toBeInTheDocument();

    expect(fetchLive).toHaveBeenCalledTimes(1);
    expect(fetchLive).toHaveBeenCalledWith("123", null);
  });

  it("T-02: 2秒ポーリングで前回の next_since を ?since に付け、新イベントを表示する", async () => {
    await mount();
    expect(fetchLive).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    await settle();

    expect(fetchLive).toHaveBeenCalledTimes(2);
    expect(fetchLive).toHaveBeenLastCalledWith("123", "s2");
    expect(screen.getByText("そろそろ休憩しませんか")).toBeInTheDocument();
  });

  it("T-03: 現在行程に「いま ここ」、前は「おわりました」、後は通常表示、Now Card に現在地とつぎを出す", async () => {
    await mount();

    expect(screen.getAllByText("いま ここ").length).toBeGreaterThan(0);
    expect(screen.getByText("おわりました")).toBeInTheDocument();
    expect(screen.getByText("つぎは 13:00 温泉")).toBeInTheDocument();
  });

  it("T-04: heat_warning は high バリアントの Notice（role=alert）で表示される", async () => {
    fetchLive.mockResolvedValue(
      liveResponse({ events: [heatWarning], server_time: "2026-01-01T11:20:00" }),
    );
    await mount();

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("暑さ指数が高くなります");
    expect(alert).toHaveAttribute("data-notice-variant", "high");
  });

  it("T-05: events が空なら Notice（通知エリア）は描画されない", async () => {
    await mount();

    expect(screen.getByText("きょうの ながれ")).toBeInTheDocument();
    expect(screen.getByText("あなたの歩数")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("T-06: visibilitychange で visible になったら即時 revalidate される", async () => {
    await mount();
    expect(fetchLive).toHaveBeenCalledTimes(1);

    Object.defineProperty(document, "visibilityState", {
      value: "visible",
      configurable: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
    await settle();

    expect(fetchLive).toHaveBeenCalledTimes(2);
  });

  it("T-07: phase が traveling 以外では「まだ当日ではありません」を表示し fetchLive は呼ばない", async () => {
    fetchRoom.mockResolvedValue(room({ phase: "collecting" }));
    await mount();

    expect(
      screen.getByText("まだ当日ではありません。当日にお ひらきください。"),
    ).toBeInTheDocument();
    expect(fetchLive).not.toHaveBeenCalled();
  });

  it("T-08: live が500で失敗しても行程カードは残り、エラー Notice と再読み込みが出る", async () => {
    fetchLive.mockRejectedValue(new ApiError(500, "boom"));
    await mount();

    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain(
      "つながりませんでした。電波のよいところで もう一度 おためしください。",
    );
    expect(screen.getByRole("button", { name: "再読み込み" })).toBeInTheDocument();
    expect(screen.getByText("きょうの ながれ")).toBeInTheDocument();
  });

  it("T-09: ルーム取得が401で失敗すればエラー Notice と再読み込みだけが表示される", async () => {
    fetchRoom.mockRejectedValue(new ApiError(401, "unauthorized"));
    await mount();

    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("もう一度 おためしください。");
    expect(screen.getByRole("button", { name: "再読み込み" })).toBeInTheDocument();
    expect(screen.queryByText("きょうの ながれ")).not.toBeInTheDocument();
  });

  it("T-10: 歩数が目標を超えても1万%にならず aria-valuenow は100にクランプされる", async () => {
    fetchLive.mockResolvedValue(
      liveResponse({
        server_time: "2026-01-01T11:20:00",
        state: { cumulative_steps: 5200, since_last_rest_min: 30 },
      }),
    );
    await mount();

    expect(screen.getByText("5,200歩")).toBeInTheDocument();
    const bar = screen.getByRole("progressbar");
    expect(bar).toHaveAttribute("aria-valuenow", "100");
  });

  it("T-12: pace_gap 文言をそのまま表示し、個人特定語や「みんなの平均 歩数」を出さない", async () => {
    fetchLive.mockResolvedValue(
      liveResponse({ events: [paceGap], server_time: "2026-01-01T11:20:00" }),
    );
    await mount();

    expect(screen.getByText("少し間隔が開いています")).toBeInTheDocument();
    expect(screen.queryByText("みんなの平均 歩数")).not.toBeInTheDocument();
    expect(screen.queryByText(/さん/)).not.toBeInTheDocument();
  });

  it("T-13: 歩数カード下のデモボタンで休憩案内を強制発火し、since をリセットして再取得する", async () => {
    forceRest.mockResolvedValue({
      event_type: "rest_suggestion",
      message: "そろそろ休憩しませんか",
      action: { label: "Cafe R（箱根湯本）", spot_id: "spot_hakone_cafe_r" },
      triggered: true,
    });
    await mount();

    const button = screen.getByRole("button", {
      name: /休憩のお知らせを デモで 表示する/,
    });
    expect(button).toBeInTheDocument();

    await act(async () => {
      button.click();
    });
    await settle();

    expect(forceRest).toHaveBeenCalledWith({ room_id: "123" });
    expect(fetchLive).toHaveBeenLastCalledWith("123", null);
    /* レスポンスの action を使って即座に開く（ポーリングを待たない）。 */
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText(/Cafe R（箱根湯本）/)).toBeInTheDocument();
  });

  it("T-14: rest_suggestion に休憩案(action)があれば 提案モーダルでカフェ名とボタンを表示する", async () => {
    fetchLive.mockResolvedValue(
      liveResponse({
        events: [
          {
            ...restSuggestion,
            action: { label: "Cafe R（箱根湯本）", spot_id: "spot_hakone_cafe_r" },
          },
        ],
      }),
    );
    await mount();

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "そろそろ ひと休み" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Cafe R（箱根湯本）/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "ここで休憩する" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "もう少し歩く" })).toBeInTheDocument();
    expect(screen.queryByText(/カフェで 休みませんか/)).not.toBeInTheDocument();
  });

  it("T-15: 休憩提案モーダルを閉じると同じ提案では再度開かず、別イベントなら開く", async () => {
    const withEvent = (updatedAt: string, eventId: string) =>
      liveResponse({
        server_time: updatedAt,
        next_since: "s3",
        events: [
          {
            ...restSuggestion,
            event_id: eventId,
            created_at: updatedAt,
          },
        ],
        state: { cumulative_steps: 4200, since_last_rest_min: 30 },
      });
    let next: LiveResponse = withEvent("2026-01-01T11:21:00", "ev_2");
    fetchLive.mockImplementation((_id: string, since: string | null) =>
      Promise.resolve(since === null ? liveResponse({ next_since: "s2" }) : next),
    );

    await mount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    await settle();

    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await act(async () => {
      screen.getByRole("button", { name: "もう少し歩く" }).click();
    });
    await settle();

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    next = withEvent("2026-01-01T11:40:00", "ev_5");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    await settle();

    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("T-16: 休憩提案モーダルは、その後のポーリングで events が空になっても勝手に閉じない", async () => {
    /* 初回は休憩提案、以後は空（消化済み）を返す。 */
    const empty = liveResponse({ next_since: "s3" });
    fetchLive.mockImplementation((_id: string, since: string | null) =>
      Promise.resolve(
        since === null
          ? liveResponse({
              next_since: "s2",
              events: [
                {
                  ...restSuggestion,
                  event_id: "ev_2",
                },
              ],
            })
          : empty,
      ),
    );

    await mount();

    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    await settle();

    expect(fetchLive).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText(/Cafe R（箱根湯本）/)).toBeInTheDocument();
  });
});