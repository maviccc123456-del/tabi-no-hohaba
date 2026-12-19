import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  formatCost,
  formatMoveMin,
  formatRestCount,
  formatSteps,
  scoreInfo,
} from "./plan-card";
import { ScoreMeter } from "./score-meter";

describe("plan-card formatting helpers", () => {
  it("T-02-helper: formatSteps はカンマ付きで「5,400歩」になる", () => {
    expect(formatSteps(5400)).toBe("5,400歩");
    expect(formatSteps(2400)).toBe("2,400歩");
  });

  it("T-02-helper: formatRestCount は「2回」になる", () => {
    expect(formatRestCount(2)).toBe("2回");
    expect(formatRestCount(0)).toBe("0回");
  });

  it("T-02-helper: formatCost は「26,000円」になる", () => {
    expect(formatCost(26000)).toBe("26,000円");
  });

  it("T-09-helper: formatMoveMin は60未満なら「55分」・120は「2時間」・80は「1時間20分」", () => {
    expect(formatMoveMin(55)).toBe("55分");
    expect(formatMoveMin(120)).toBe("2時間");
    expect(formatMoveMin(80)).toBe("1時間20分");
    expect(formatMoveMin(60)).toBe("1時間");
  });

  it("scoreInfo は label から負担ラベル・トーン・塗り数（filled）を導出する", () => {
    expect(scoreInfo("easy")).toEqual({ label: "やさしい", tone: "good", filled: 2 });
    expect(scoreInfo("standard")).toEqual({ label: "ふつう", tone: "warn", filled: 3 });
    expect(scoreInfo("full")).toEqual({ label: "しっかり", tone: "accent", filled: 4 });
  });

  it("ScoreMeter は先頭 filled 本だけを塗り、残りは無彩色（line）で描く", () => {
    const { rerender } = render(
      <ScoreMeter label="ふつう" tone="warn" filled={3} />,
    );
    const bars = document.querySelectorAll<HTMLElement>("[aria-hidden=true] div");
    const grey = Array.from(bars).filter((el) => el.className.includes("bg-line"));
    const filledOnes = Array.from(bars).filter((el) => el.className.includes("bg-warn"));
    expect(grey.length).toBe(2);
    expect(filledOnes.length).toBe(3);

    rerender(<ScoreMeter label="やさしい" tone="good" filled={1} />);
    const bars2 = document.querySelectorAll<HTMLElement>("[aria-hidden=true] div");
    const grey2 = Array.from(bars2).filter((el) => el.className.includes("bg-line"));
    const filled2 = Array.from(bars2).filter((el) => el.className.includes("bg-good"));
    expect(grey2.length).toBe(4);
    expect(filled2.length).toBe(1);
  });
});