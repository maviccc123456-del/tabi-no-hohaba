import Image from "next/image";
import { Coffee } from "lucide-react";

import type { Plan, PlanLabel, TimelineItem } from "@/lib/api";
import { BigButton } from "@/components/ui/big-button";
import { cn } from "@/lib/utils";
import { PlanBadge } from "./plan-badge";
import { ScoreMeter, type ScoreTone } from "./score-meter";

/* ---------- 表示整形ヘルパー（plan.test.tsx から直接テストする） ---------- */

/** 歩数 → 「5,400歩」 */
export function formatSteps(steps: number): string {
  return `${steps.toLocaleString("ja-JP")}歩`;
}

/** 移動時間（分）→ 60未満は「55分」、120は「2時間」、80は「1時間20分」 */
export function formatMoveMin(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m}分`;
  if (m === 0) return `${h}時間`;
  return `${h}時間${m}分`;
}

/** 休憩回数 → 「2回」 */
export function formatRestCount(rests: number): string {
  return `${rests}回`;
}

/** 費用 → 「26,000円」 */
export function formatCost(cost: number): string {
  return `${cost.toLocaleString("ja-JP")}円`;
}

/** 負担ラベル。数値 burden_score は出さず、プランの種類から定性ラベルへマップする。
 *  `filled` は Score Meter の5分割セグメントのうち塗る数。負担が大きいほど先頭から多く塗る。 */
const SCORE_LABEL: Record<PlanLabel, { label: string; tone: ScoreTone; filled: number }> = {
  easy: { label: "やさしい", tone: "good", filled: 2 },
  standard: { label: "ふつう", tone: "warn", filled: 3 },
  full: { label: "しっかり", tone: "accent", filled: 4 },
};

export function scoreInfo(label: PlanLabel): {
  label: string;
  tone: ScoreTone;
  filled: number;
} {
  return SCORE_LABEL[label];
}

/* ---------- PlanCard ---------- */

type PlanCardProps = {
  plan: Plan;
  reco: boolean;
  selecting: boolean;
  onSelect: () => void;
  /** 幹事のみ選択可能。false のとき「選ぶ」ボタンを出さず決定は幹事に任せる旨を表示する。 */
  selectable?: boolean;
  /** 休憩を1つふやすを押せるか（幹事のみ）。false のとき休憩ボタンを表示しない。 */
  canAddRest?: boolean;
  onAddRest?: () => void;
  /** 休憩追加中か（多重送信防止）。true のあいだ休憩ボタンを押せなくする。 */
  addingRest?: boolean;
  /** 休憩追加に失敗したときのメッセージ（空文字なら非表示）。 */
  restError?: string;
};

export function PlanCard({
  plan,
  reco,
  selecting,
  onSelect,
  selectable = true,
  canAddRest = false,
  onAddRest,
  addingRest = false,
  restError = "",
}: PlanCardProps) {
  const { label, tone, filled } = scoreInfo(plan.label);

  const facts: { label: string; value: string }[] = [
    { label: "あるく歩数", value: formatSteps(plan.breakdown.steps) },
    { label: "移動の時間", value: formatMoveMin(plan.breakdown.move_min) },
    { label: "休憩の回数", value: formatRestCount(plan.breakdown.rests) },
    { label: "1人あたり", value: formatCost(plan.breakdown.cost) },
  ];

  return (
    <section className="flex flex-col overflow-hidden rounded-[28px] border-2 border-line bg-surface shadow-sm">
      <div className="relative h-44 w-full bg-surface-2">
        {plan.hotel?.image_url ? (
          <Image
            src={plan.hotel.image_url}
            alt=""
            fill
            unoptimized
            sizes="(max-width:768px) 100vw, 33vw"
            className="object-cover"
          />
        ) : null}
      </div>

      <div className="flex flex-col gap-4 p-5">
        {reco && (
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-base font-bold text-white">
            <span aria-hidden="true" className="text-base">★</span>
            みんなに ちょうどよい
          </span>
        )}

        <div className="flex flex-col gap-1">
          <h3 className="font-head text-[27px] font-bold leading-snug text-ink">
            {plan.label_ja}
          </h3>
          <p className="text-[17px] leading-relaxed text-ink-soft">{plan.why}</p>
        </div>

        <ScoreMeter label={label} tone={tone} filled={filled} />

        <dl className="grid grid-cols-2 gap-3 rounded-[20px] bg-surface-2 p-4">
          {facts.map((f) => (
            <div key={f.label} className="flex flex-col">
              <dt className="text-base text-ink-soft">{f.label}</dt>
              <dd className="text-[20px] font-bold text-ink">{f.value}</dd>
            </div>
          ))}
        </dl>

        {plan.hotel && plan.hotel.badges.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {plan.hotel.badges.map((b) => (
              <PlanBadge key={b} label={b} />
            ))}
          </div>
        )}

        <PlanTimeline timeline={plan.timeline} />

          {canAddRest && (
          <button
            type="button"
            onClick={onAddRest}
            disabled={addingRest}
            aria-label="休憩を1つふやす"
            className="flex w-full items-center justify-center gap-2.5 rounded-full border-[3px] border-accent bg-accent-tint py-3.5 font-head text-[20px] font-bold text-accent disabled:cursor-not-allowed disabled:opacity-70"
          >
            <Coffee aria-hidden="true" className="size-[26px]" />
            休憩を 1つ ふやす
          </button>
        )}
        {restError && (
          <p
            role="status"
            className="text-center text-[17px] font-bold leading-relaxed text-warn"
          >
            {restError}
          </p>
        )}

        {selectable ? (
          <BigButton
            variant="primary"
            disabled={selecting}
            onClick={onSelect}
            className={cn(reco && "!bg-accent")}
          >
            選ぶ
          </BigButton>
        ) : (
          <p className="rounded-full border-[3px] border-frame bg-surface-2 px-4 py-3 text-center text-[17px] font-bold text-ink-soft">
            プランの決定は 幹事の方が 行います
          </p>
        )}
      </div>
    </section>
  );
}

/** タイムラインを「◯日目」ごとに区切って表示する。日帰りはそのまま1列。 */
function PlanTimeline({ timeline }: { timeline: TimelineItem[] }) {
  const groups = new Map<number, TimelineItem[]>();
  for (const item of timeline) {
    const day = item.day ?? 1;
    const list = groups.get(day) ?? [];
    list.push(item);
    groups.set(day, list);
  }
  return (
    <div className="flex flex-col gap-3">
      {[...groups.entries()].map(([day, items]) => (
        <section key={day} className="flex flex-col gap-2">
          <span className="w-fit rounded-full bg-surface-2 px-3 py-1 text-[15px] font-bold text-ink-soft">
            {day}日目
          </span>
          <ol className="flex flex-col gap-2.5">
            {items.map((s) => (
              <li key={s.index} className="flex items-baseline gap-3">
                <span className="w-12 shrink-0 font-head text-[17px] font-bold text-primary">
                  {s.start_at}
                </span>
                <span className="text-[17px] text-ink">{s.name}</span>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}