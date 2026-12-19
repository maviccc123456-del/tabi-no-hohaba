import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PlanStep } from "./plan-step";

describe("PlanStep (C / Plan Step)", () => {
  it("行程の時刻と名前を表示する", () => {
    render(<PlanStep startAt="10:30" name="朝風呂" />);
    expect(screen.getByText("10:30")).toBeInTheDocument();
    expect(screen.getByText("朝風呂")).toBeInTheDocument();
  });

  it("過去の行程には「おわりました」を付けて表示できる", () => {
    render(<PlanStep startAt="09:00" name="散歩" state="past" />);
    expect(screen.getByText("おわりました")).toBeInTheDocument();
  });

  it("現在の行程には「いま ここ」を付けて強調表示できる", () => {
    render(<PlanStep startAt="10:30" name="温泉" state="current" />);
    expect(screen.getByText("いま ここ")).toBeInTheDocument();
  });
});