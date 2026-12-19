import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ConsolePanel } from "./console-panel";

function mockFetchSuccess(payload: unknown, status = 200) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      status,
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

function focusedFetch() {
  return fetch as ReturnType<typeof vi.fn>;
}

function stepBody() {
  const [url, init] = focusedFetch().mock.calls[0] as [string, RequestInit];
  return { url, init };
}

function renderPanel() {
  render(<ConsolePanel />);
}

const stepsPayload = {
  cumulative_steps: [1200, 1200, 1200],
  triggered_events: [],
};

const stepsPayloadWithEvent = {
  cumulative_steps: [800],
  triggered_events: ["rest_suggestion"],
};

const clockPayload = {
  server_time: "2026-09-09T12:30:00",
  triggered_events: ["pace_gap"],
};

describe("ConsolePanel", () => {
  beforeEach(() => {
    vi.stubGlobal("confirm", vi.fn(() => true));
  });

  it("T-01: 歩数を加算すると POST /_mock/steps を正しい body で呼び、cumulative_steps と triggered_events が表示される", async () => {
    mockFetchSuccess(stepsPayload);
    renderPanel();

    fireEvent.change(screen.getByLabelText("ルームID"), {
      target: { value: "rm_1" },
    });
    fireEvent.change(screen.getByLabelText("加算歩数"), {
      target: { value: "1000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "歩数を加算" }));

    await waitFor(() => expect(focusedFetch()).toHaveBeenCalledTimes(1));
    const { url, init } = stepBody();
    expect(url).toContain("/_mock/steps");
    expect(init.method).toBe("POST");
    const body = JSON.parse(String(init.body));
    expect(body.room_id).toBe("rm_1");
    expect(body.add_steps).toBe(1000);
    expect(body.member_index).toBeNull();

    expect(screen.getAllByText(/1200/).length).toBeGreaterThan(0);
  });

  it("T-02: 時刻を進めると POST /_mock/clock を POST で呼び、server_time と triggered_events が表示される", async () => {
    mockFetchSuccess(clockPayload);
    renderPanel();

    fireEvent.change(screen.getByLabelText("ルームID"), {
      target: { value: "rm_1" },
    });
    fireEvent.change(screen.getByLabelText("進める分数"), {
      target: { value: "90" },
    });
    fireEvent.click(screen.getByRole("button", { name: "時刻を進める" }));

    await waitFor(() => expect(focusedFetch()).toHaveBeenCalledTimes(1));
    const { url, init } = stepBody();
    expect(url).toContain("/_mock/clock");
    expect(init.method).toBe("POST");
    const body = JSON.parse(String(init.body));
    expect(body.room_id).toBe("rm_1");
    expect(body.advance_min).toBe(90);

    expect(screen.getByText(/2026-09-09T12:30:00/)).toBeInTheDocument();
    expect(screen.getByText("pace_gap")).toBeInTheDocument();
  });

  it("T-03: 入力したルームIDが body.room_id に反映される", async () => {
    mockFetchSuccess(stepsPayload);
    renderPanel();

    fireEvent.change(screen.getByLabelText("ルームID"), {
      target: { value: "custom_room" },
    });
    fireEvent.change(screen.getByLabelText("加算歩数"), {
      target: { value: "500" },
    });
    fireEvent.click(screen.getByRole("button", { name: "歩数を加算" }));

    await waitFor(() => expect(focusedFetch()).toHaveBeenCalledTimes(1));
    const { init } = stepBody();
    const body = JSON.parse(String(init.body));
    expect(body.room_id).toBe("custom_room");
  });

  it("T-04: 対象メンバー欄が空なら body.member_index は null（全員）", async () => {
    mockFetchSuccess(stepsPayload);
    renderPanel();

    fireEvent.change(screen.getByLabelText("ルームID"), {
      target: { value: "rm_1" },
    });
    fireEvent.change(screen.getByLabelText("加算歩数"), {
      target: { value: "1000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "歩数を加算" }));

    await waitFor(() => expect(focusedFetch()).toHaveBeenCalledTimes(1));
    const { init } = stepBody();
    const body = JSON.parse(String(init.body));
    expect(body.member_index).toBeNull();
  });

  it("T-05: 対象メンバー欄に 0 を入れると body.member_index は 0", async () => {
    mockFetchSuccess(stepsPayload);
    renderPanel();

    fireEvent.change(screen.getByLabelText("ルームID"), {
      target: { value: "rm_1" },
    });
    fireEvent.change(screen.getByLabelText("加算歩数"), {
      target: { value: "1000" },
    });
    fireEvent.change(screen.getByLabelText("対象メンバー"), {
      target: { value: "0" },
    });
    fireEvent.click(screen.getByRole("button", { name: "歩数を加算" }));

    await waitFor(() => expect(focusedFetch()).toHaveBeenCalledTimes(1));
    const { init } = stepBody();
    const body = JSON.parse(String(init.body));
    expect(body.member_index).toBe(0);
  });

  it("T-06: 409 のとき role=alert にエラーが表示され、cumulative_steps は出ない", async () => {
    mockFetchFail(409);
    renderPanel();

    fireEvent.change(screen.getByLabelText("ルームID"), {
      target: { value: "rm_1" },
    });
    fireEvent.change(screen.getByLabelText("加算歩数"), {
      target: { value: "1000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "歩数を加算" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });
    expect(screen.getByRole("alert")).toHaveTextContent("409");
    expect(screen.queryByText(/cumulative_steps|1200/)).not.toBeInTheDocument();
  });

  it("T-07: 401 / 400 のとき role=alert にエラーが表示される", async () => {
    mockFetchFail(401);
    renderPanel();

    fireEvent.change(screen.getByLabelText("ルームID"), {
      target: { value: "rm_1" },
    });
    fireEvent.change(screen.getByLabelText("進める分数"), {
      target: { value: "90" },
    });
    fireEvent.click(screen.getByRole("button", { name: "時刻を進める" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("401");
    });
  });

  it("T-08: リセットで confirm に OK を選ぶと POST /_mock/reset を呼ぶ", async () => {
    mockFetchSuccess({ reset: true });
    const confirmSpy = vi.fn(() => true);
    vi.stubGlobal("confirm", confirmSpy);
    renderPanel();

    fireEvent.change(screen.getByLabelText("ルームID"), {
      target: { value: "rm_1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "デモデータをリセット" }));

    await waitFor(() => expect(focusedFetch()).toHaveBeenCalledTimes(1));
    const { url, init } = stepBody();
    expect(url).toContain("/_mock/reset");
    expect(init.method).toBe("POST");
    expect(confirmSpy).toHaveBeenCalledTimes(1);
  });

  it("T-09: リセットで confirm にキャンセルを選ぶと POST /_mock/reset を呼ばない", async () => {
    vi.stubGlobal("confirm", vi.fn(() => false));
    renderPanel();

    fireEvent.change(screen.getByLabelText("ルームID"), {
      target: { value: "rm_1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "デモデータをリセット" }));

    expect(focusedFetch()).not.toHaveBeenCalled();
  });

  it("T-10: triggered_events の要素（rest_suggestion）がテキストとして表示される", async () => {
    mockFetchSuccess(stepsPayloadWithEvent);
    renderPanel();

    fireEvent.change(screen.getByLabelText("ルームID"), {
      target: { value: "rm_1" },
    });
    fireEvent.change(screen.getByLabelText("加算歩数"), {
      target: { value: "800" },
    });
    fireEvent.click(screen.getByRole("button", { name: "歩数を加算" }));

    await waitFor(() => {
      expect(screen.getByText("rest_suggestion")).toBeInTheDocument();
    });
  });
});