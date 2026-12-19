"use client";

import { Coffee } from "lucide-react";
import { useState, type MouseEvent } from "react";

import type { RestInsertPosition, TimelineItem } from "@/lib/api";

function daysOf(timeline: TimelineItem[]): number[] {
  return [...new Set(timeline.map((it) => it.day ?? 1))].sort((a, b) => a - b);
}

type BurdenGraphProps = {
  timeline: TimelineItem[];
  burdenScore: number;
  isAdding: boolean;
  onAddRest: (position: RestInsertPosition) => void;
  /** 表示専用（当日画面）。休憩追加ボタンとグラフのタップによる追加を無効にする。 */
  readonly?: boolean;
};

const WIDTH = 720;
const HEIGHT = 200;
const PAD_X = 14;
const PAD_TOP = 16;
const PAD_BOTTOM = 28;

function parseHM(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function toHM(totalMin: number): string {
  const h = Math.floor(totalMin / 60) % 24;
  const m = totalMin % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function loadValue(item: TimelineItem): number {
  if (typeof item.steps === "number") return item.steps;
  return item.duration_min;
}

function itemEndMin(item: TimelineItem): number {
  return parseHM(item.start_at) + item.duration_min;
}

export function BurdenGraph({
  timeline,
  burdenScore,
  isAdding,
  onAddRest,
  readonly = false,
}: BurdenGraphProps) {
  const allDays = daysOf(timeline);
  const [selectedDay, setSelectedDay] = useState<number>(allDays[0] ?? 1);
  const activeDay = allDays.includes(selectedDay) ? selectedDay : allDays[0] ?? 1;
  const dayTimeline = timeline.filter(
    (item) => (item.day ?? 1) === activeDay,
  );
  const items = dayTimeline.filter((item) => item.type !== "hotel");
  const minTime = Math.min(...items.map((it) => parseHM(it.start_at)));
  const maxTime = Math.max(...items.map((it) => itemEndMin(it)));
  const maxBurden = Math.max(1, ...items.map((it) => loadValue(it)));
  const score = Math.max(0, Math.min(100, burdenScore));

  const plotW = WIDTH - PAD_X * 2;
  const plotH = HEIGHT - PAD_TOP - PAD_BOTTOM;
  const span = Math.max(1, maxTime - minTime);
  const xOf = (t: number) => PAD_X + ((t - minTime) / span) * plotW;
  const yOf = (b: number) =>
    PAD_TOP + plotH - (maxBurden > 0 ? (Math.max(0, b) / maxBurden) * plotH : 0);

  const segments = items.flatMap((it) => {
    const start = parseHM(it.start_at);
    const end = itemEndMin(it);
    const v = loadValue(it);
    return [
      {
        type: it.type,
        x: xOf(start),
        y: yOf(v),
        x2: xOf(end),
        y2: yOf(v),
      },
    ];
  });
  const boundaryTimes = items.flatMap((it) => [
    parseHM(it.start_at),
    itemEndMin(it),
  ]);
  const boundaries = [...new Set(boundaryTimes)].sort((a, b) => a - b);

  function handleTap(event: MouseEvent<HTMLButtonElement>) {
    if (isAdding) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const relX = (event.clientX - rect.left) / rect.width;
    const time = minTime + relX * span;
    onAddRest({ insertAt: toHM(Math.round(time)) });
  }

  return (
    <section
      aria-labelledby="burden-graph-title"
      className="flex flex-col gap-3 rounded-[24px] border-2 border-line bg-surface-2 p-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="burden-graph-title"
          className="font-head text-[21px] font-bold text-ink"
        >
          1日の からだの負担
        </h2>
        <p className="text-base font-bold text-ink-soft">負担 {score} / 100</p>
      </div>

      {allDays.length > 1 && (
        <div
          role="tablist"
          aria-label="何日目の 負担を みるか"
          className="flex flex-wrap gap-2"
        >
          {allDays.map((day) => (
            <button
              key={day}
              type="button"
              role="tab"
              aria-selected={day === activeDay}
              aria-label={`${day}日目の 負担を みる`}
              onClick={() => setSelectedDay(day)}
              className={`inline-flex min-h-14 items-center justify-center rounded-full border-2 px-5 font-head text-[17px] font-bold transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                day === activeDay
                  ? "border-primary bg-primary-tint text-primary"
                  : "border-line bg-surface text-ink-soft"
              }`}
            >
              {day}日目
            </button>
          ))}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border-2 border-line bg-surface">
        {readonly ? (
          <GraphSvg
            ariaLabel="時間を横軸、負担を縦軸にした折れ線グラフ"
            boundaries={boundaries}
            segments={segments}
            xOf={xOf}
            yOf={yOf}
          />
        ) : (
          <button
            type="button"
            aria-label="グラフを タップして 休憩を 追加"
            disabled={isAdding}
            onClick={handleTap}
            className="block h-auto w-full cursor-pointer disabled:cursor-wait focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <GraphSvg
              ariaLabel="時間を横軸、負担を縦軸にした折れ線グラフ"
              boundaries={boundaries}
              segments={segments}
              xOf={xOf}
              yOf={yOf}
            />
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-x-5 gap-y-2 text-base text-ink-soft">
        <span className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block h-1.5 w-6 rounded-full bg-primary"
          />
          アクティビティ
        </span>
        <span className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block h-1.5 w-6 rounded-full bg-accent"
          />
          休憩
        </span>
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="inline-block h-3 w-px bg-line" />
          区切りの時刻
        </span>
      </div>

      {!readonly && (
        <button
          type="button"
          aria-label="負担が いちばん 大きい 区間の 近くに ＋休憩"
          disabled={isAdding}
          onClick={() =>
            onAddRest({ insertAt: toHM(Math.round((minTime + maxTime) / 2)) })
          }
          className="inline-flex min-h-14 items-center justify-center gap-2 rounded-full border-2 border-accent bg-accent-tint px-5 font-head text-[20px] font-bold text-accent transition-colors hover:bg-accent hover:text-white focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-wait disabled:opacity-60"
        >
          <Coffee aria-hidden="true" className="size-6" />
          {isAdding ? "休憩を 追加中…" : "＋ 休憩"}
        </button>
      )}
    </section>
  );
}

type GraphSvgProps = {
  ariaLabel: string;
  boundaries: number[];
  segments: { type: string; x: number; y: number; x2: number; y2: number }[];
  xOf: (min: number) => number;
  yOf: (b: number) => number;
};

function GraphSvg({ ariaLabel, boundaries, segments, xOf, yOf }: GraphSvgProps) {
  return (
    <svg
      role="img"
      aria-label={ariaLabel}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className="h-auto w-full"
      data-testid="burden-graph"
    >
      <rect
        x={0}
        y={0}
        width={WIDTH}
        height={HEIGHT}
        fill="var(--color-surface)"
      />
      <line
        x1={PAD_X}
        y1={yOf(0)}
        x2={WIDTH - PAD_X}
        y2={yOf(0)}
        stroke="var(--color-line)"
        strokeWidth={2}
      />
      {boundaries.map((b) => (
        <line
          key={`tick-${b}`}
          x1={xOf(b)}
          y1={yOf(0)}
          x2={xOf(b)}
          y2={HEIGHT - PAD_BOTTOM}
          stroke="var(--color-line)"
          strokeWidth={1}
          strokeDasharray="2 4"
        />
      ))}
      {segments.map((p, i) => (
        <line
          key={`step-${i}`}
          x1={p.x}
          y1={i === 0 ? p.y : segments[i - 1].y}
          x2={p.x}
          y2={p.y}
          stroke={p.type === "rest" ? "var(--color-accent)" : "var(--color-primary)"}
          strokeWidth={4}
          strokeLinecap="round"
        />
      ))}
      {segments.map((p, i) => (
        <line
          key={`seg-${i}`}
          x1={p.x}
          y1={p.y}
          x2={p.x2}
          y2={p.y2}
          stroke={p.type === "rest" ? "var(--color-accent)" : "var(--color-primary)"}
          strokeWidth={4}
          strokeLinecap="round"
        />
      ))}
      {segments.map((p, i) => (
        <circle
          key={`dot-${i}`}
          cx={p.x}
          cy={p.y}
          r={5}
          fill={p.type === "rest" ? "var(--color-accent)" : "var(--color-primary)"}
        />
      ))}
      {boundaries.map((b, i) =>
        i === 0 ? (
          <text
            key={b}
            x={xOf(b)}
            y={HEIGHT - 6}
            textAnchor="start"
            fontSize={20}
            fill="var(--color-ink-soft)"
          >
            {toHM(b)}
          </text>
        ) : i === boundaries.length - 1 ? (
          <text
            key={b}
            x={xOf(b)}
            y={HEIGHT - 6}
            textAnchor="end"
            fontSize={20}
            fill="var(--color-ink-soft)"
          >
            {toHM(b)}
          </text>
        ) : (
          <text
            key={b}
            x={xOf(b)}
            y={HEIGHT - 8}
            textAnchor="middle"
            fontSize={20}
            fill="var(--color-ink-soft)"
          >
            {toHM(b)}
          </text>
        ),
      )}
    </svg>
  );
}