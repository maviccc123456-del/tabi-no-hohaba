import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { Purpose } from "@/lib/api";
import { PurposeForm } from "./purpose-form";

const EMPTY: Purpose = { places: [], activities: [], foods: [] };

function renderForm({
  purpose = EMPTY,
  disabled = false,
  onSubmit = vi.fn(),
}: {
  purpose?: Purpose;
  disabled?: boolean;
  onSubmit?: (purpose: Purpose) => void;
} = {}) {
  return {
    onSubmit,
    ...render(<PurposeForm purpose={purpose} disabled={disabled} onSubmit={onSubmit} />),
  };
}

describe("PurposeForm", () => {
  it("F-01: 2カテゴリの見出しと選択肢ボタンが表示される（行き先はAreaPicker）", () => {
    renderForm();

    expect(screen.getByText("やりたいこと")).toBeInTheDocument();
    expect(screen.getByText("食べたいもの")).toBeInTheDocument();

    expect(screen.getByRole("button", { name: "温泉" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "海鮮" })).toBeInTheDocument();
  });

  it("選択肢のトグルで最新の選択内容を onSubmit へ渡す", () => {
    const onSubmit = vi.fn();
    renderForm({ onSubmit });

    fireEvent.click(screen.getByRole("button", { name: "温泉" }));
    expect(onSubmit).toHaveBeenCalledWith({ places: [], activities: ["温泉"], foods: [] });
  });

  it("選択済みの選択肢は aria-pressed=true になる", () => {
    renderForm({ purpose: { places: [], activities: ["温泉"], foods: [] } });

    expect(screen.getByRole("button", { name: "温泉" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "景色を見る" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("disabled=true のとき選択肢が押せない", () => {
    renderForm({ disabled: true });

    expect(screen.getByRole("button", { name: "温泉" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "海鮮" })).toBeDisabled();
  });
});