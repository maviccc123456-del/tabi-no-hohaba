"use client";

import { CalendarDays } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DayPicker } from "react-day-picker";

// "YYYY-MM-DD" 文字列と Date の相互変換。タイムゾーン非依存にするためローカル成分で組む。
function formatYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseYmd(ymd: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) {
    return undefined;
  }
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

type DateFieldProps = {
  label: string; // "② だいたいの 日にち"
  value: string; // "YYYY-MM-DD"（空文字は未選択）
  onChange: (value: string) => void; // 選択した日付を "YYYY-MM-DD" で返す
};

// カレンダーの想定高さ。トリガー下に置いて下端を超えるときに上に反転する判定に使う。
const CALENDAR_HEIGHT = 396;
const CALENDAR_MARGIN = 8;

export function DateField({ label, value, onChange }: DateFieldProps) {
  const triggerId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);

  // Esc キーで閉じる（公開する閉じる導線のひとつ）
  useEffect(() => {
    if (!open) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  // カレンダーは open={true} のときだけ描画される。open はユーザーのクリックでしか
  // true にならないため、`new Date()`（当日・当月）や position の実測は SSR 中には
  // 一切評価されない（hydration 安全・frontend/AGENTS.md §3）。
  const selected = value ? parseYmd(value) : undefined;

  const display =
    selected != null
      ? `${selected.getMonth() + 1}月${selected.getDate()}日`
      : "";

  // トリガーへの参照（ref.current）はレンダー時には読まず、タップのイベントハンドラ内でのみ読む
  // （react-hooks/refs）。座標は開く瞬間に確定して state に持ち、以降のレンダーは state を使う。
  const handleToggle = () => {
    if (!open) {
      const rect = triggerRef.current?.getBoundingClientRect();
      const viewportW =
        typeof window !== "undefined" ? window.innerWidth : 0;
      const viewportH =
        typeof window !== "undefined" ? window.innerHeight : 0;
      if (!rect) {
        setPos({ top: CALENDAR_MARGIN, left: CALENDAR_MARGIN, width: 320 });
      } else {
        const width = Math.min(
          Math.max(320, rect.width),
          viewportW - CALENDAR_MARGIN * 2,
        );
        const left = Math.min(
          Math.max(CALENDAR_MARGIN, rect.left),
          viewportW - width - CALENDAR_MARGIN,
        );
        // カレンダーがビューポートの下（window の外）に溢れないよう、高さも考慮して配置する。
        // 下に置いて上端・下端ともに収まるなら下優先、駄目なら上、どちらも収まらなければ
        // 下端にクランプ（最低限見える位置）にする。
        const fitsBelow =
          rect.bottom + CALENDAR_MARGIN >= CALENDAR_MARGIN &&
          rect.bottom + CALENDAR_MARGIN + CALENDAR_HEIGHT <=
            viewportH - CALENDAR_MARGIN;
        const fitsAbove =
          rect.top - CALENDAR_MARGIN - CALENDAR_HEIGHT >= CALENDAR_MARGIN &&
          rect.top - CALENDAR_MARGIN <= viewportH - CALENDAR_MARGIN;
        const clampTop = (t: number) =>
          Math.max(
            CALENDAR_MARGIN,
            Math.min(t, viewportH - CALENDAR_HEIGHT - CALENDAR_MARGIN),
          );
        let top: number;
        if (fitsBelow) {
          top = rect.bottom + CALENDAR_MARGIN;
        } else if (fitsAbove) {
          top = rect.top - CALENDAR_HEIGHT - CALENDAR_MARGIN;
        } else {
          // ビューポートが低すぎて上下とも収まらない → 下端に張り付けて最大限表示する
          top = clampTop(rect.bottom + CALENDAR_MARGIN);
        }
        setPos({ top, left, width });
      }
    }
    setOpen((prev) => !prev);
  };

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <label
        htmlFor={triggerId}
        className="font-head text-[23px] font-bold text-ink"
      >
        {label}
      </label>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={label}
        onClick={handleToggle}
        className="flex min-h-14 w-full items-center justify-between rounded-[14px] border-[3px] border-frame bg-surface-2 px-4 py-3 text-left text-[23px] font-bold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring,#1b1a18)]"
      >
        <span className={display ? "" : "text-ink-soft"}>
          {display || "日にちをえらぶ"}
        </span>
        <CalendarDays aria-hidden="true" className="size-6 shrink-0 text-primary" />
      </button>

      {open && pos && typeof document !== "undefined"
        ? createPortal(
            <>
              <div
                data-testid="date-field-backdrop"
                aria-hidden="true"
                className="fixed inset-0 z-[60]"
                onClick={() => setOpen(false)}
              />
              <div
                role="dialog"
                aria-modal="true"
                aria-label={`${label}のカレンダー`}
                style={pos}
                className="fixed z-[61] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-[24px] border-2 border-[#8f8a82] bg-[#ffffff] p-2 shadow-lg"
              >
                {(() => {
                  // createPortal で document.body 直下に描画するため、開くときに
                  // `new Date()` を評価しても SSR には影響しない（hydration 安全）。
                  const today = new Date();
                  const defaultMonth =
                    selected ?? new Date(today.getFullYear(), today.getMonth(), 1);
                  return (
                    <DayPicker
                      mode="single"
                      required
                      selected={selected}
                      defaultMonth={defaultMonth}
                      disabled={{ before: today }}
                      onSelect={(date) => {
                        if (date) {
                          onChange(formatYmd(date));
                          setOpen(false);
                        }
                      }}
                      labels={{
                        labelDayButton: (day) =>
                          `${day.getFullYear()}年${day.getMonth() + 1}月${day.getDate()}日`,
                      }}
                      classNames={{
                        month: "flex w-full flex-col gap-2",
                        month_caption: "flex items-center justify-between px-1",
                        caption_label: "font-head text-[18px] font-bold text-ink",
                        nav: "flex items-center gap-2",
                        chevron: "size-4",
                        button_previous:
                          "flex size-11 items-center justify-center rounded-full border-2 border-[#8f8a82] bg-[#ffffff] text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring,#1b1a18)]",
                        button_next:
                          "flex size-11 items-center justify-center rounded-full border-2 border-[#8f8a82] bg-[#ffffff] text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring,#1b1a18)]",
                        // month_grid は実 DOM の <table>。table-fixed で7列が均等幅になり、
                        // 右端の土曜日がはみ出さない。セル（th/td）には flex を掛けず table の
                        // レイアウトに任せる（flex を掛けると曜日が縦積み・土曜が見切れる）。
                        month_grid: "w-full table-fixed border-separate border-spacing-0",
                        weekdays: "border-b-2 border-[#8f8a82]",
                        weekday:
                          "h-14 p-0 text-center font-head text-[18px] font-bold text-ink-soft",
                        week: "w-full",
                        day: "p-0",
                        day_button:
                          "flex aspect-square w-full items-center justify-center rounded-[16px] p-0 font-head text-[18px] font-bold text-ink disabled:text-[#8f8a82] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring,#1b1a18)]",
                        selected: "bg-[#173f6e] text-[#ffffff]",
                        today: "border-2 border-[#173f6e]",
                      }}
                    />
                  );
                })()}
              </div>
            </>,
            document.body,
          )
        : null}
    </div>
  );
}