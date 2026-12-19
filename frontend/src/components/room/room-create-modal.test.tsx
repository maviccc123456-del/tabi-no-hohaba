import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RoomCreateModal } from "./room-create-modal";

const PICKED_DATE = "2026-09-25";

// 「今日」「当月」を固定して Deterministic に（testspec 前提・Major #3）
function freezeToday() {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date("2026-09-10T10:00:00"));
}

// DateField（トリガー → カレンダー → 日付選択）で日付を設定する
function pickDate() {
  fireEvent.click(screen.getByRole("button", { name: "② だいたいの 日にち" }));
  fireEvent.click(screen.getByRole("button", { name: "2026年9月25日" }));
}

function mockFetchSuccess(payload: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => payload,
    }),
  );
}

function mockFetchFail(status: number) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: false,
      status,
      json: async () => ({}),
    }),
  );
}

const roomPayload = {
  room_id: "rm_1",
  invite_token: "inv_1",
  invite_url: "https://example.com/invite/inv_1",
  phase: "collecting",
  expires_at: "2026-12-31T00:00:00+09:00",
};

describe("RoomCreateModal", () => {
  beforeEach(() => {
    freezeToday();
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("T-01(T-03): 作成すると POST /rooms を正しい payload で呼ぶ", async () => {
    mockFetchSuccess(roomPayload);
    render(<RoomCreateModal open onClose={() => {}} onCreated={() => {}} />);

    // ネイティブ日付 input は存在しない
    expect(
      document.querySelector('input[type="date"]'),
    ).toBeNull();

    pickDate();
    fireEvent.click(screen.getByRole("button", { name: "この内容でつくる" }));

    await waitFor(() => {
      expect(fetch).toHaveBeenCalledTimes(1);
    });
    const [url, init] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(url).toContain("/rooms");
    expect(init.method).toBe("POST");
    const body = JSON.parse(String(init.body));
    // testspec T-03: body.date が選択日の "YYYY-MM-DD"
    expect(body.date).toBe(PICKED_DATE);
    expect(body.headcount).toBe(4);
    expect(body.budget_per_person).toBe(10000);
    expect(body.activity).toBe("onsen");
    expect(body.nights).toBe(1);
  });

  it("T-02: 作成成功で onCreated が呼ばれる", async () => {
    mockFetchSuccess(roomPayload);
    const onCreated = vi.fn();
    render(
      <RoomCreateModal open onClose={() => {}} onCreated={onCreated} />,
    );

    pickDate();
    fireEvent.click(screen.getByRole("button", { name: "この内容でつくる" }));

    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(roomPayload));
  });

  it("T-03: 401 のとき role=alert にエラーが表示される", async () => {
    mockFetchFail(401);
    render(<RoomCreateModal open onClose={() => {}} onCreated={() => {}} />);

    pickDate();
    fireEvent.click(screen.getByRole("button", { name: "この内容でつくる" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "作成できませんでした",
      );
    });
  });

  it("T-04: 候補チップを押すと名前欄に入る", () => {
    mockFetchSuccess(roomPayload);
    render(<RoomCreateModal open onClose={() => {}} onCreated={() => {}} />);

    fireEvent.click(screen.getByRole("button", { name: "家族旅行" }));

    expect(screen.getByLabelText("① 旅の名前")).toHaveValue("家族旅行");
  });

  it("T-05: 人数が下限2でマイナス、上限8でプラスが無効になる", () => {
    mockFetchSuccess(roomPayload);
    render(<RoomCreateModal open onClose={() => {}} onCreated={() => {}} />);

    const minus = screen.getByRole("button", { name: "人数を減らす" });
    const plus = screen.getByRole("button", { name: "人数を増やす" });

    for (let i = 0; i < 10; i++) {
      fireEvent.click(minus);
    }
    expect(screen.getByText("2人")).toBeInTheDocument();
    expect(minus).toBeDisabled();

    for (let i = 0; i < 10; i++) {
      fireEvent.click(plus);
    }
    expect(screen.getByText("8人")).toBeInTheDocument();
    expect(plus).toBeDisabled();
  });

  it("T-05(境界): 日付未選択のとき作成ボタンは無効", () => {
    mockFetchSuccess(roomPayload);
    render(<RoomCreateModal open onClose={() => {}} onCreated={() => {}} />);

    expect(
      screen.getByRole("button", { name: "この内容でつくる" }),
    ).toBeDisabled();
  });

  it("T-10(差し戻し対応): カレンダーはモーダルの外（body 直下）に描画される", () => {
    mockFetchSuccess(roomPayload);
    render(<RoomCreateModal open onClose={() => {}} onCreated={() => {}} />);

    // BottomSheet のメインの dialog（モーダルの枠）
    const sheet = screen.getByRole("dialog", { name: "旅をつくる" });

    fireEvent.click(screen.getByRole("button", { name: "② だいたいの 日にち" }));

    const calendar = screen.getByRole("dialog", {
      name: "② だいたいの 日にちのカレンダー",
    });

    // ポータル先 = document.body 直下。モーダルの overflow / max-h でクリップされないことの
    // 表明（jsdom は実ピクセルを測れないため「body 直下に属する」ことを確かめる）。
    expect(calendar.parentElement).toBe(document.body);
    // モーダルの枠（スクロール領域）の子孫ではない
    expect(sheet.contains(calendar)).toBe(false);
  });
});