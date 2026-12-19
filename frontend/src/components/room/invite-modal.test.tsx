import { fireEvent, render, screen } from "@testing-library/react";
import type { Mock } from "vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { InviteModal } from "./invite-modal";

const { fetchRoom } = vi.hoisted(() => ({
  fetchRoom: vi.fn(),
}));

vi.mock("@/lib/api", () => ({
  fetchRoom,
}));

const ROOM = {
  room_id: "r",
  title: "秋の熱海 family旅",
  date: "2026-11-18",
  area_name: "熱海",
  headcount: 3,
  joined_count: 3,
  answered_count: 2,
  is_organizer: true,
  my_answered: true,
  plans_ready: true,
  selected_plan_id: null,
  phase: "collecting",
  purpose: { places: [], activities: [], foods: [] },
  invite_code: "482917",
  invite_url: "/invites/x",
};

function renderOpen(roomId = "r0") {
  return render(<InviteModal open onClose={vi.fn()} roomId={roomId} />);
}

beforeEach(() => {
  vi.clearAllMocks();
  (fetchRoom as Mock).mockResolvedValue(ROOM);
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
    configurable: true,
  });
});

describe("InviteModal", () => {
  it("【T-04】開くと いっしょに行く人を さそう モーダルが表示される", async () => {
    renderOpen("r0");
    expect(
      screen.getByRole("dialog", { name: "いっしょに行く人を さそう" }),
    ).toBeInTheDocument();
  });

  it("【T-05】6桁の招待番号を表示する", async () => {
    renderOpen("r1");
    expect(await screen.findByText("482917")).toBeInTheDocument();
  });

  it("【T-06】番号をコピー で招待番号をコピーする", async () => {
    renderOpen("r2");
    fireEvent.click(
      await screen.findByRole("button", { name: "番号をコピー" }),
    );
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith("482917");
  });

  it("【T-07】招待リンクをコピー は 招待URLをコピーする", async () => {
    renderOpen("r3");
    fireEvent.click(
      await screen.findByRole("button", { name: /招待リンクをコピー/ }),
    );
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith("/invites/x");
  });

  it("【T-08】とじる で onClose が1回呼ばれる", async () => {
    const onClose = vi.fn();
    render(<InviteModal open onClose={onClose} roomId="r4" />);
    fireEvent.click(
      await screen.findByRole("button", { name: "番号をコピー" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "とじる" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("【T-09】招待リンク取得失敗でエラー文言を出す", async () => {
    (fetchRoom as Mock).mockRejectedValue(new Error("network"));
    renderOpen("r5");
    expect(
      await screen.findByText(/招待リンクを取得できません/),
    ).toBeInTheDocument();
  });
});