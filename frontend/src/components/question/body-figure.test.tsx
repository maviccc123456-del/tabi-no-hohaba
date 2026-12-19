import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { BodyPart } from "@/lib/api";
import { BodyFigure } from "./body-figure";

describe("BodyFigure", () => {
  it("T: 5つの部位ボタン（目・かた・こし・ひざ・あし）を描画する", () => {
    render(<BodyFigure selected={[]} onToggle={() => {}} />);

    expect(screen.getByRole("button", { name: "目" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "かた" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "こし" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ひざ" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "あし" })).toBeInTheDocument();
  });

  it("T: 選択中かどうかを aria-pressed で表し、タップで onToggle に部位を渡す", () => {
    const onToggle = vi.fn();
    render(<BodyFigure selected={["knee"]} onToggle={onToggle} />);

    expect(screen.getByRole("button", { name: "ひざ" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "こし" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    fireEvent.click(screen.getByRole("button", { name: "こし" }));
    expect(onToggle).toHaveBeenCalledWith("lower_back" satisfies BodyPart);
  });
});