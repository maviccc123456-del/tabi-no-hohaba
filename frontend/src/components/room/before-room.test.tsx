import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { RoomDetail } from "@/lib/api";
import { BeforeRoom } from "./before-room";

const { savePurpose, confirmRoom, saveArea } = vi.hoisted(() => ({
  savePurpose: vi.fn(),
  confirmRoom: vi.fn(),
  saveArea: vi.fn(),
}));

const push = vi.hoisted(() => vi.fn());

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return { ...actual, savePurpose, confirmRoom, saveArea };
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

function room(overrides: Partial<RoomDetail> = {}): RoomDetail {
  return {
    room_id: "rm_1",
    title: "秋の熱海 family旅",
    date: "2026-11-18",
    area: "atami",
    area_name: "熱海",
    headcount: 4,
    joined_count: 4,
    answered_count: 3,
    is_organizer: true,
    my_answered: true,
    plans_ready: false,
    selected_plan_id: null,
    phase: "collecting",
    purpose: { places: [], activities: [], foods: [] },
    invite_code: null,
    invite_url: null,
    ...overrides,
  };
}

const CTA = "えらんだ内容で プランを見る";

describe("BeforeRoom", () => {
  beforeEach(() => {
    savePurpose.mockReset();
    confirmRoom.mockReset();
    saveArea.mockReset();
    push.mockReset();
  });

  it("F-01: 幹事の決定前ページに目的カテゴリと選択肢が表示される", () => {
    render(<BeforeRoom room={room()} />);

    expect(screen.getByText("この旅の目的は？")).toBeInTheDocument();
    expect(screen.getByText("行き先")).toBeInTheDocument();
    expect(screen.getByText("やりたいこと")).toBeInTheDocument();
    expect(screen.getByText("食べたいもの")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "熱海" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "温泉" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "海鮮" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: CTA })).toBeInTheDocument();
  });

  it("F-02: 目的保存 → メンバー確定 の順に呼び出し、推薦ページへ遷移する", async () => {
    savePurpose.mockResolvedValue(room().purpose);
    confirmRoom.mockResolvedValue({ phase: "confirmed", member_count: 4, answered_count: 3, unanswered_count: 1 });
    render(<BeforeRoom room={room()} />);

    fireEvent.click(screen.getByRole("button", { name: CTA }));

    await waitFor(() => expect(confirmRoom).toHaveBeenCalledWith("rm_1"));
    expect(savePurpose).toHaveBeenCalledWith("rm_1", {
      places: [],
      activities: [],
      foods: [],
    });
    expect(savePurpose.mock.invocationCallOrder[0]).toBeLessThan(
      confirmRoom.mock.invocationCallOrder[0],
    );
    await waitFor(() => expect(push).toHaveBeenCalledWith("/rooms/rm_1/recommend"));
  });

  it("F-02b: 回答が0件のときは目的保存のみ行い確定は呼ばない", async () => {
    savePurpose.mockResolvedValue(room().purpose);
    render(<BeforeRoom room={room({ answered_count: 0 })} />);

    fireEvent.click(screen.getByRole("button", { name: CTA }));

    await waitFor(() => expect(savePurpose).toHaveBeenCalledTimes(1));
    expect(confirmRoom).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it("F-02c: 回答が0件のとき、未回答の理由が明示メッセージで表示される", async () => {
    savePurpose.mockResolvedValue(room().purpose);
    render(<BeforeRoom room={room({ answered_count: 0 })} />);

    fireEvent.click(screen.getByRole("button", { name: CTA }));

    await waitFor(() => expect(savePurpose).toHaveBeenCalledTimes(1));
    expect(confirmRoom).not.toHaveBeenCalled();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("まだ回答がありません");
  });

  it("T-02: confirmed の部屋では目的を保存して recommend へ遷移する（再確定はしない）", async () => {
    savePurpose.mockResolvedValue(room({ phase: "confirmed", purpose: { places: ["atami"], activities: ["onsen"], foods: ["seafood"] } }).purpose);
    render(<BeforeRoom room={room({ phase: "confirmed", purpose: { places: ["atami"], activities: ["onsen"], foods: ["seafood"] } })} />);

    const cta = screen.getByRole("button", { name: "プランを見る" });
    expect(cta).not.toBeDisabled();
    fireEvent.click(cta);

    await waitFor(() => expect(savePurpose).toHaveBeenCalled());
    expect(confirmRoom).not.toHaveBeenCalled();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/rooms/rm_1/recommend"));
  });

  it("T-05: confirmed の部屋ではプランを選ぶまで選択肢を変更できる（読み取り専用にならない）", () => {
    render(<BeforeRoom room={room({ phase: "confirmed" })} />);

    expect(screen.getByRole("button", { name: "熱海" })).not.toBeDisabled();
    expect(screen.getByRole("button", { name: "温泉" })).not.toBeDisabled();
    expect(screen.getByRole("button", { name: "海鮮" })).not.toBeDisabled();
    expect(screen.getByText(/メンバーは 確定済みです/)).toBeInTheDocument();
  });

  it("F-02d: 回答が1件以上あれば未回答メッセージは表示されない", async () => {
    savePurpose.mockResolvedValue(room().purpose);
    confirmRoom.mockResolvedValue({ phase: "confirmed", member_count: 4, answered_count: 1, unanswered_count: 3 });
    render(<BeforeRoom room={room({ answered_count: 1 })} />);

    fireEvent.click(screen.getByRole("button", { name: CTA }));

    await waitFor(() => expect(confirmRoom).toHaveBeenCalledWith("rm_1"));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("F-03: 参加者は選択肢が押せず、CTAボタンが表示されない", () => {
    render(<BeforeRoom room={room({ is_organizer: false })} />);

    expect(screen.getByRole("button", { name: "熱海" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "温泉" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: CTA })).not.toBeInTheDocument();
  });

  it("F-BEFORE-01: 回答状況の進捗バーが人数比で描画される", () => {
    render(<BeforeRoom room={room({ answered_count: 3, headcount: 4 })} />);

    const bar = screen.getByRole("progressbar", { name: "回答の進みぐあい" });
    expect(bar).toHaveAttribute("aria-valuenow", "3");
    expect(bar).toHaveAttribute("aria-valuemax", "4");
    const fill = bar.firstElementChild as HTMLElement;
    expect(fill.style.width).toBe("75%");
    expect(screen.getByText("4人のうち 3人が こたえました")).toBeInTheDocument();
  });

  it("保存に失敗したとき日本語のエラーを表示する", async () => {
    savePurpose.mockRejectedValue(new TypeError("network error"));
    render(<BeforeRoom room={room()} />);

    fireEvent.click(screen.getByRole("button", { name: CTA }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("つながりませんでした");
  });

  it("S-503 T-09: 行き先未設定のときCTAは無効になり案内を表示する", () => {
    render(<BeforeRoom room={room({ area: null, area_name: null })} />);

    expect(screen.getByRole("button", { name: CTA })).toBeDisabled();
    expect(
      screen.getByRole("alert"),
    ).toHaveTextContent("行き先を えらんでください");
  });

  it("S-503: 行き先を選ぶと saveArea が呼ばれCTAが有効になる", async () => {
    render(<BeforeRoom room={room({ area: null, area_name: null })} />);

    expect(screen.getByRole("button", { name: CTA })).toBeDisabled();

    saveArea.mockResolvedValue({ area: "hakone", area_name: "箱根" });
    fireEvent.click(screen.getByRole("button", { name: "箱根" }));

    await waitFor(() => expect(saveArea).toHaveBeenCalledWith("rm_1", "hakone"));
    expect(screen.getByRole("button", { name: CTA })).not.toBeDisabled();
  });
});