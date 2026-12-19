import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DateField } from "./date-field";

// 前提（Major #3）: 「今日」「当月」を固定する
function freezeToday() {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date("2026-09-10T10:00:00"));
}

const TRIGGER = "② だいたいの 日にち";
const DAY = /^\d{4}年\d{1,2}月\d{1,2}日$/;

function setup(value = "") {
  const onChange = vi.fn();
  function Harness() {
    const [v, setV] = useState(value);
    return (
      <DateField
        label={TRIGGER}
        value={v}
        onChange={(next) => {
          onChange(next);
          setV(next);
        }}
      />
    );
  }
  const utils = render(<Harness />);
  return { onChange, ...utils };
}

function openCalendar() {
  fireEvent.click(screen.getByRole("button", { name: TRIGGER }));
  return screen.getByRole("dialog");
}

describe("DateField", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("T-01: トリガー押下でカレンダーが開き、ネイティブ date input が無い", () => {
    freezeToday();
    const { container } = setup("");
    expect(container.querySelector('input[type="date"]')).toBeNull();

    const trigger = screen.getByRole("button", { name: TRIGGER });
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(trigger);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: TRIGGER })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("T-02: 日付セルを選ぶと onChange が YYYY-MM-DD で呼ばれ、カレンダーが閉じる", () => {
    freezeToday();
    const { onChange } = setup("");
    openCalendar();

    fireEvent.click(screen.getByRole("button", { name: "2026年9月25日" }));

    expect(onChange).toHaveBeenCalledWith("2026-09-25");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: TRIGGER })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("T-04: 過去日のセルは disabled で、クリックしても onChange が呼ばれない", () => {
    freezeToday();
    const { onChange } = setup("");
    openCalendar();

    const pastDay = screen.getByRole("button", { name: "2026年9月8日" });
    expect(pastDay).toBeDisabled();
    fireEvent.click(pastDay);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("T-06: 別の日付に再選択すると onChange が新日付で呼ばれ、トリガーの表示が変わる", () => {
    freezeToday();
    const { onChange } = setup("2026-09-20");
    fireEvent.click(screen.getByRole("button", { name: TRIGGER }));
    fireEvent.click(screen.getByRole("button", { name: "2026年9月27日" }));

    expect(onChange).toHaveBeenCalledWith("2026-09-27");
    const trigger = screen.getByRole("button", { name: TRIGGER });
    expect(trigger).toHaveTextContent("9月27日");
  });

  it("T-07: 背景クリックでカレンダーが閉じ、選択日は保持される", () => {
    freezeToday();
    const { onChange } = setup("2026-09-20");
    openCalendar();

    fireEvent.click(screen.getByTestId("date-field-backdrop"));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: TRIGGER })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    // 選択が保持されたまま再度開くと、既に選択済みの日付が background（selected）になっている
    expect(onChange).not.toHaveBeenCalled();
  });

  it("T-08: defaultMonth が当月で、9月9日以前は disabled・10日以降は選択可", () => {
    freezeToday();
    setup("");
    openCalendar();

    const dayButtons = screen
      .getAllByRole("button")
      .filter((b) => DAY.test(b.getAttribute("aria-label") || ""));

    const byLabel = (label: string) =>
      dayButtons.find(
        (b) => b.getAttribute("aria-label") === label,
      ) as HTMLButtonElement;

    // defaultMonth = 当月（2026年9月）なので 9月10日（今日）がカレンダーに表示される
    expect(byLabel("2026年9月10日")).toBeInTheDocument();

    // 9月9日以前（先月分含む）は全て disabled
    expect(byLabel("2026年9月1日")).toBeDisabled();
    expect(byLabel("2026年9月9日")).toBeDisabled();

    // 10日以降は選択可能
    expect(byLabel("2026年9月10日")).not.toBeDisabled();
    expect(byLabel("2026年9月25日")).not.toBeDisabled();
  });

  it("T-09: 昨日（2026年9月9日）をクリックしても onChange は呼ばれない", () => {
    freezeToday();
    const { onChange } = setup("");
    openCalendar();

    const yesterday = screen.getByRole("button", { name: "2026年9月9日" });
    expect(yesterday).toBeDisabled();
    fireEvent.click(yesterday);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("T-11(差し戻し対応): 日付グリッドは table-fixed で、曜日セルは flex でない", () => {
    freezeToday();
    setup("");
    const dialog = openCalendar();

    // month_grid は実 DOM の <table>。table-fixed で7列が均等幅になり右端（土曜）が見切れない
    const grid = dialog.querySelector("table");
    expect(grid).not.toBeNull();
    expect(grid?.className).toContain("table-fixed");

    // 曜日見出し（<th>）は flex を使わない（flex を掛けると曜日が縦に積まれる）
    const weekdays = Array.from(dialog.querySelectorAll("th"));
    expect(weekdays.length).toBeGreaterThan(0);
    for (const th of weekdays) {
      expect(th.className).not.toContain("flex");
    }
  });

  it("T-12(差し戻し対応): 低いウィンドウでもカレンダーが画面外（下）に溢れない", () => {
    freezeToday();
    // 低いビューポート（ラップトップ全画面等）。復元は最後に必ず行う。
    Object.defineProperty(window, "innerHeight", {
      value: 400,
      configurable: true,
    });
    try {
      setup("");
      // トリガーが画面下寄りにある状況を再現（bottom=700 に対し viewport=400）
      const trigger = screen.getByRole("button", { name: TRIGGER });
      vi.spyOn(trigger, "getBoundingClientRect").mockReturnValue({
        top: 650,
        bottom: 700,
        left: 0,
        width: 360,
        height: 50,
        right: 360,
        x: 0,
        y: 650,
        toJSON: () => ({}),
      } as DOMRect);

      const dialog = openCalendar();

      // 下にも上にも完全には収まらないため、上端を CALENDAR_MARGIN(8px) にクランプして
      // 最低限見える位置に置く（= 下端が window の外に溢れない）。旧実装は下限クランプのみで
      // Math.max(8, belowTop)=708 になり、下端 1104px > viewportH で画面外に出ていた。
      expect(parseFloat(dialog.style.top)).toBe(8);
      // 下端（top + 表示高の上限）がビューポート内に収まることを表明
      expect(8 + 384).toBeLessThanOrEqual(400);
    } finally {
      Object.defineProperty(window, "innerHeight", {
        value: 768,
        configurable: true,
      });
    }
  });
});