import { fireEvent, render, screen } from "@testing-library/react";
import type { Mock } from "vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { RoomHeader } from "./room-header";

const { fetchRoomMembers, fetchRoom } = vi.hoisted(() => ({
  fetchRoomMembers: vi.fn(),
  fetchRoom: vi.fn(),
}));

vi.mock("@/lib/api", () => ({
  fetchRoomMembers,
  fetchRoom,
}));

function renderHeader(roomId = "123", isOrganizer = true) {
  return render(
    <RoomHeader
      roomId={roomId}
      title="秋の熱海 family旅"
      date="2026-11-18"
      headcount={3}
      badge="プラン決定ずみ"
      backHref="/"
      backLabel="ホームに もどる"
      isOrganizer={isOrganizer}
    />,
  );
}

const ORGANIZER_ROOM = {
  room_id: "999",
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
  invite_url: "/invites/xyz",
};

beforeEach(() => {
  vi.clearAllMocks();
  (fetchRoomMembers as Mock).mockResolvedValue([{ display_name: "田中さん" }]);
  (fetchRoom as Mock).mockResolvedValue(ORGANIZER_ROOM);
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
    configurable: true,
  });
});

describe("RoomHeader", () => {
  it("参加者のイニシャルを重ねて表示する", async () => {
    (fetchRoomMembers as Mock).mockResolvedValue([
      { display_name: "田中さん" },
      { display_name: "鈴木さん" },
      { display_name: "佐藤さん" },
    ]);

    renderHeader();

    const avatars = await screen.findAllByText(/^[田鈴佐]$/);
    expect(avatars.map((a) => a.textContent)).toEqual(["田", "鈴", "佐"]);
  });

  it("メンバーの回答・制約は一切表示しない（表示名のみ）", async () => {
    (fetchRoomMembers as Mock).mockResolvedValue([
      { display_name: "田中さん" },
    ]);

    renderHeader();

    const avatars = await screen.findAllByText(/^田$/);
    expect(avatars).toHaveLength(1);
  });

  it("メンバーをさそうボタンを表示する", () => {
    renderHeader();
    expect(
      screen.getByRole("button", { name: "メンバーを さそう" }),
    ).toBeInTheDocument();
  });

  it("非幹事には『メンバーをさそう』ボタンを表示しない", () => {
    renderHeader("123", false);
    expect(
      screen.queryByRole("button", { name: "メンバーを さそう" }),
    ).not.toBeInTheDocument();
  });

  it("幹事には『幹事』バッジを表示する", () => {
    renderHeader();
    expect(screen.getByText("幹事")).toBeInTheDocument();
  });

  it("非幹事には『参加者』バッジを表示する", () => {
    renderHeader("123", false);
    expect(screen.getByText("参加者")).toBeInTheDocument();
    expect(screen.queryByText("幹事")).not.toBeInTheDocument();
  });
});

describe("InviteModal（メンバーをさそうから開く）", () => {
  it("【T-04】ボタンを押すと 招待モーダルが開く", async () => {
    renderHeader("r-invite-0");
    await screen.findByRole("button", { name: "メンバーを さそう" });

    fireEvent.click(
      screen.getByRole("button", { name: "メンバーを さそう" }),
    );

    expect(
      screen.getByRole("dialog", { name: "いっしょに行く人を さそう" }),
    ).toBeInTheDocument();
  });

  it("【T-05】6桁の招待番号が表示される", async () => {
    renderHeader("r-invite-1");
    await screen.findByRole("button", { name: "メンバーを さそう" });

    fireEvent.click(
      screen.getByRole("button", { name: "メンバーを さそう" }),
    );

    expect(await screen.findByText("482917")).toBeInTheDocument();
  });

  it("【T-06】番号コピーで招待番号をコピーする", async () => {
    renderHeader("r-invite-2");
    await screen.findByRole("button", { name: "メンバーを さそう" });
    fireEvent.click(screen.getByRole("button", { name: "メンバーを さそう" }));
    const copyBtn = await screen.findByRole("button", { name: "番号をコピー" });

    fireEvent.click(copyBtn);

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith("482917");
  });

  it("【T-07】招待リンクをコピー は 招待URLをコピーする", async () => {
    renderHeader("r-invite-3");
    await screen.findByRole("button", { name: "メンバーを さそう" });
    fireEvent.click(screen.getByRole("button", { name: "メンバーを さそう" }));
    const copyLink = await screen.findByRole("button", {
      name: /招待リンクをコピー/,
    });

    fireEvent.click(copyLink);

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith("/invites/xyz");
  });

  it("【T-08】とじる でモーダルが閉じ、タイトルが消える", async () => {
    renderHeader("r-invite-4");
    await screen.findByRole("button", { name: "メンバーを さそう" });

    fireEvent.click(
      screen.getByRole("button", { name: "メンバーを さそう" }),
    );
    expect(
      screen.getByRole("dialog", { name: "いっしょに行く人を さそう" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "とじる" }));

    expect(
      screen.queryByRole("dialog", { name: "いっしょに行く人を さそう" }),
    ).not.toBeInTheDocument();
  });

  it("【T-09】招待リンクが取れないときエラー文言を出す", async () => {
    (fetchRoom as Mock).mockRejectedValue(new Error("unreachable"));

    renderHeader("r-invite-5");
    await screen.findByRole("button", { name: "メンバーを さそう" });

    fireEvent.click(
      screen.getByRole("button", { name: "メンバーを さそう" }),
    );

    expect(
      await screen.findByText(/招待リンクを取得できません/),
    ).toBeInTheDocument();
  });
});