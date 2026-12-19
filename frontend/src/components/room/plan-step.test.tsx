import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { TimelineItem } from "@/lib/api";
import { PlanStep } from "./plan-step";

function item(over: Partial<TimelineItem> = {}): TimelineItem {
  return {
    index: 0,
    type: "rest",
    name: "お茶の ひととき",
    start_at: "15:00",
    duration_min: 30,
    ...over,
  };
}

describe("PlanStep", () => {
  it("T-10: rest 要素は時刻・タイトルが accent 色で表示され、rest であることがわかる", () => {
    const { container } = render(<PlanStep item={item()} />);

    expect(screen.getByText("15:00")).toBeInTheDocument();
    expect(screen.getByText("お茶の ひととき")).toBeInTheDocument();
    expect(screen.getByText("休憩")).toBeInTheDocument();

    const li = container.querySelector("li[data-type='rest']");
    if (!li) throw new Error("rest 要素の行がありません");
    expect(li.querySelector(".text-accent")).not.toBeNull();
  });

  it("rest 以外は accent 色を使わない", () => {
    const { container } = render(
      <PlanStep item={item({ type: "spot", name: "朝風呂" })} />,
    );

    const li = container.querySelector("li[data-type='spot']");
    if (!li) throw new Error("spot 要素の行がありません");
    expect(li.querySelector(".text-accent")).toBeNull();
    expect(screen.queryByText("休憩")).not.toBeInTheDocument();
  });
});