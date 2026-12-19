import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Plan } from "@/lib/api";
import { ApiError } from "@/lib/api";
import { ConfirmPlanModal } from "./confirm-plan-modal";

const { selectPlan } = vi.hoisted(() => ({
  selectPlan: vi.fn(),
}));

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return { ...actual, selectPlan };
});

function plan(over: Partial<Plan> = {}): Plan {
  return {
    plan_id: "p_std",
    label: "standard",
    label_ja: "標準プラン",
    burden_score: 50,
    breakdown: { steps: 5000, move_min: 40, rests: 2, cost: 12000, stairs_count: 1 },
    why: "見どころを ほどよく",
    hotel: null,
    timeline: [{ index: 0, type: "spot", name: "朝風呂", start_at: "10:30", duration_min: 60 }],
    heat_risk: [],
    ...over,
  };
}

function renderModal(
  over: { open?: boolean; onClose?: () => void } = {},
  onConfirmed = vi.fn(),
) {
  return render(
    <ConfirmPlanModal
      open={over.open ?? true}
      onClose={over.onClose ?? vi.fn()}
      plan={plan()}
      roomId="123"
      onConfirmed={onConfirmed}
    />,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  selectPlan.mockResolvedValue({
    selected_plan_id: "p_std",
    phase: "selected",
    booking: { status: "mock", message: "デモのため、実際の予約や支払いは行われません。" },
  });
});

afterEach(() => {
  document.body.innerHTML = "";
});

describe("ConfirmPlanModal", () => {
  it("T-06: プラン名・why・breakdown 4項目・決めるボタン・予約案内 が表示される", () => {
    renderModal();

    expect(
      screen.getByText("この プランで 決めますか？"),
    ).toBeInTheDocument();
    expect(screen.getByText("標準プラン")).toBeInTheDocument();
    expect(screen.getByText("見どころを ほどよく")).toBeInTheDocument();
    expect(screen.getByText("5,000歩")).toBeInTheDocument();
    expect(screen.getByText("40分")).toBeInTheDocument();
    expect(screen.getByText("休憩2回")).toBeInTheDocument();
    expect(screen.getByText("¥12,000")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "この プランで 決める" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/デモのため、実際の予約や支払いは行われません/),
    ).toBeInTheDocument();
  });

  it("T-07: 確定中は disabled になり、成功後に onConfirmed が結果付きで1回呼ばれる", async () => {
    let resolveSelection: (v: unknown) => void = () => {};
    const pending = new Promise((resolve) => {
      resolveSelection = resolve;
    });
    selectPlan.mockReturnValue(pending);

    const onConfirmed = vi.fn();
    renderModal({}, onConfirmed);

    const confirm = screen.getByRole("button", { name: "この プランで 決める" });
    fireEvent.click(confirm);

    expect(confirm).toBeDisabled();
    resolveSelection({
      selected_plan_id: "p_std",
      phase: "selected",
      booking: { status: "mock", message: "" },
    });

    await new Promise((r) => setTimeout(r, 0));
    expect(onConfirmed).toHaveBeenCalledTimes(1);
    expect(onConfirmed).toHaveBeenCalledWith({
      selected_plan_id: "p_std",
      phase: "selected",
      booking: { status: "mock", message: "" },
    });
    expect(selectPlan).toHaveBeenCalledWith("123", "p_std");
  });

  it("T-08: 確定が失敗するとモーダルが閉じず alert が表示され onConfirmed は呼ばれない", async () => {
    selectPlan.mockRejectedValue(new ApiError(500, "backend not ready"));

    const onConfirmed = vi.fn();
    renderModal({}, onConfirmed);

    fireEvent.click(
      screen.getByRole("button", { name: "この プランで 決める" }),
    );

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("まだ 予約できません");
    expect(
      screen.getByText("この プランで 決めますか？"),
    ).toBeInTheDocument();
    expect(onConfirmed).not.toHaveBeenCalled();
  });

  it("T-09: まだ 決めない で onClose が1回呼ばれ selectPlan は呼ばれない", () => {
    const onClose = vi.fn();
    renderModal({ onClose });

    fireEvent.click(screen.getByRole("button", { name: "まだ 決めない" }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(selectPlan).not.toHaveBeenCalled();
  });
});