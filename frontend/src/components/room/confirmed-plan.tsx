"use client";

import { BadgeCheck, Check, CreditCard, Globe, Lightbulb, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import useSWR from "swr";

import type { PlanResponse, RestInsertPosition, RoomDetail, TimelineItem } from "@/lib/api";
import { ApiError, fetcher, insertRest } from "@/lib/api";
import { ErrorNotice } from "@/components/ui/error-notice";
import { scoreInfo } from "@/components/plan/plan-card";
import { PlanBadge } from "@/components/plan/plan-badge";
import { BurdenGraph } from "./burden-graph";
import { breakdownFacts, ScoreMeter } from "./score-meter";
import { PlanStep } from "./plan-step";
import { RoomHeader } from "./room-header";

function roomMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 404) {
    return "この旅行のページが見つかりません。もどってください。";
  }
  if (error instanceof ApiError) {
    return "かくにんできませんでした。画面を更新してください。";
  }
  return "つながりませんでした。電波の良いところでお試しください。";
}

function plansMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 422) {
    return "先にメンバーを確定してください";
  }
  if (error instanceof ApiError) {
    return "条件に合う旅程が見つかりませんでした。日程を変えてお試しください";
  }
  return "つながりませんでした。電波の良いところでお試しください。";
}

export function ConfirmedPlan({ roomId }: { roomId: string }) {
  const addingRestRef = useRef(false);
  const [isAddingRest, setIsAddingRest] = useState(false);
  const [restError, setRestError] = useState<string | null>(null);
  const [restSuccess, setRestSuccess] = useState<string | null>(null);
  const [isPaid, setIsPaid] = useState(false);
  const roomKey = `/rooms/${roomId}`;
  const { data: room, error: roomError, isLoading } = useSWR<RoomDetail>(
    roomKey,
    fetcher,
    { shouldRetryOnError: false },
  );

  const selectedId = room?.selected_plan_id ?? null;
  const plansKey = selectedId ? `/rooms/${roomId}/plans` : null;
  const {
    data: plansData,
    error: plansError,
    isLoading: plansLoading,
    mutate: mutatePlans,
  } = useSWR<PlanResponse>(plansKey, fetcher, {
    shouldRetryOnError: false,
  });

  if (isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-ground">
        <p className="font-head text-[23px] font-bold text-primary">確認中…</p>
      </main>
    );
  }

  if (roomError) {
    return (
      <main className="min-h-screen bg-ground">
        <div className="mx-auto flex w-full max-w-[600px] flex-col gap-4 px-5 py-12">
          <ErrorNotice message={roomMessage(roomError)} />
          <HomeLink />
        </div>
      </main>
    );
  }

  if (!room) {
    return null;
  }

  if (!selectedId) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-ground px-5">
        <section className="flex flex-col items-center gap-3 text-center">
          <h1 className="font-head text-[27px] font-bold text-ink">まだ プランが 決まっていません</h1>
          <p className="text-[20px] leading-relaxed text-ink-soft">
            プランが 決まると ここに 旅程が まとまります。
          </p>
          <HomeLink />
        </section>
      </main>
    );
  }

  if (plansError) {
    return (
      <main className="min-h-screen bg-ground">
        <div className="mx-auto flex w-full max-w-[600px] flex-col gap-4 px-5 py-12">
          <ErrorNotice message={plansMessage(plansError)} />
          <HomeLink />
        </div>
      </main>
    );
  }

  if (plansLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-ground">
        <p className="font-head text-[23px] font-bold text-primary">確認中…</p>
      </main>
    );
  }

  const plan = plansData?.plans.find((p) => p.plan_id === selectedId);

  if (!plan) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-ground px-5">
        <section className="flex flex-col items-center gap-3 text-center">
          <h1 className="font-head text-[27px] font-bold text-ink">まだ プランが 決まっていません</h1>
          <p className="text-[20px] leading-relaxed text-ink-soft">
            プランが 決まると ここに 旅程が まとまります。
          </p>
          <HomeLink />
        </section>
      </main>
    );
  }

  const { label, tone, filled } = scoreInfo(plan.label);
  const timeline = [...plan.timeline].sort((a, b) => a.index - b.index);
  const hotel = plan.hotel;
  const confirmedPlan = plan;

  async function addRest(position: RestInsertPosition) {
    if (addingRestRef.current || !plansData) return;
    addingRestRef.current = true;
    setIsAddingRest(true);
    setRestError(null);
    setRestSuccess(null);

    try {
      const updated = await insertRest(
        roomId,
        confirmedPlan.plan_id,
        position,
        30,
      );
      await mutatePlans(
        {
          ...plansData,
          plans: plansData.plans.map((item) =>
            item.plan_id === updated.plan_id
              ? {
                  ...item,
                  burden_score: updated.burden_score,
                  breakdown: updated.breakdown,
                  timeline: updated.timeline,
                }
              : item,
          ),
        },
        false,
      );
      setRestSuccess(
        updated.burden_score < confirmedPlan.burden_score
          ? "休憩を追加しました。からだの負担が軽くなりました。"
          : "休憩を追加しました。行程を更新しました。",
      );
    } catch (error) {
      setRestError(
        error instanceof ApiError && error.status === 409
          ? "休憩できる場所が見つかりませんでした。"
          : "休憩を追加できませんでした。もう一度お試しください。",
      );
    } finally {
      addingRestRef.current = false;
      setIsAddingRest(false);
    }
  }

  return (
    <main className="min-h-screen bg-ground pb-12">
      <RoomHeader
        roomId={roomId}
        title={room.title}
        date={room.date}
        headcount={room.headcount}
        isOrganizer={Boolean(room.is_organizer)}
        badge="プラン決定ずみ"
        backHref="/"
        backLabel="ホームに もどる"
      />

      <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-6 px-5 pt-6 lg:flex-row">
        {/* 左: プランカード（旅程） */}
        <section className="flex min-w-0 flex-1 flex-col gap-4 rounded-[28px] border-2 border-line bg-surface p-5">
          <div className="flex flex-col gap-1">
            <h1 className="font-head text-[27px] font-bold leading-snug text-ink">
              {plan.label_ja}
            </h1>
            <p className="text-[17px] leading-relaxed text-ink-soft">{plan.why}</p>
          </div>

          <div className="flex flex-col gap-3">
            <ScoreMeter label={label} tone={tone} filled={filled} />
            <dl className="grid grid-cols-2 gap-3 rounded-[20px] bg-surface-2 p-4">
              {breakdownFacts(plan.breakdown).map((f) => (
                <div key={f.label} className="flex flex-col">
                  <dt className="text-base text-ink-soft">{f.label}</dt>
                  <dd className="text-[20px] font-bold text-ink">{f.value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <BurdenGraph
            timeline={timeline}
            burdenScore={plan.burden_score}
            isAdding={isAddingRest}
            onAddRest={(position) => void addRest(position)}
          />
          {restError && (
            <p
              role="alert"
              className="rounded-2xl border-2 border-high bg-high-tint p-4 text-[18px] font-bold text-high"
            >
              {restError}
            </p>
          )}
          {restSuccess && (
            <p
              role="status"
              className="rounded-2xl border-2 border-good bg-good-tint p-4 text-[18px] font-bold text-good"
            >
              {restSuccess}
            </p>
          )}

          <SegmentedPlanStep timeline={timeline} />
        </section>

        {/* 右: おしらせ・きょうのようす・宿 */}
        <aside className="flex w-full shrink-0 flex-col gap-5 lg:w-[380px]">
          {/* プランの ご提案 */}
          <section className="flex flex-col gap-3 rounded-[28px] border-2 border-line bg-surface p-5">
            <h2 className="flex items-center gap-2 font-head text-[24px] font-bold text-accent">
              <Lightbulb aria-hidden="true" className="size-6" />
              プランの ご提案
            </h2>
            <p className="text-[19px] leading-relaxed text-ink">
              {plansData?.relaxation?.message
                ? plansData.relaxation.message
                : "みんなの ようすに 合わせて、無理なく まわれる コースに しています。"}
            </p>
            <p className="text-[17px] font-bold text-ink-soft">
              どなたの ご事情かは 表示していません。
            </p>
            <Link
              href={`/rooms/${roomId}/recommend`}
              className="mt-1 inline-flex min-h-12 items-center justify-center gap-2 rounded-full border-[3px] border-accent bg-accent-tint px-5 font-head text-[20px] font-bold text-accent transition-colors hover:bg-accent hover:text-on-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
            >
              <Lightbulb aria-hidden="true" className="size-5" />
              案を 見てみる
            </Link>
          </section>

          {/* きょうの ようす（当日モードは段3 / F-301 live）。当日（traveling）のときだけ出す。 */}
          {room.phase === "traveling" && (
          <section className="flex flex-col gap-3 rounded-[28px] border-2 border-line bg-surface p-5">
            <h2 className="flex items-center gap-2 font-head text-[24px] font-bold text-ink">
              <Sparkles aria-hidden="true" className="size-6 text-primary" />
              きょうの ようす
            </h2>
            <p className="text-[19px] leading-relaxed text-ink-soft">
              みんなの 歩数や 休憩の お知らせが ここに 出ます。
            </p>
            <Link
              href={`/rooms/${roomId}/live`}
              className="mt-1 inline-flex min-h-12 items-center justify-center gap-2 rounded-full border-[3px] border-primary bg-primary-tint px-5 font-head text-[20px] font-bold text-primary transition-colors hover:bg-primary hover:text-on-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
            >
              <Sparkles aria-hidden="true" className="size-5" />
              当日の ようすを みる
            </Link>
          </section>
          )}

          {/* 宿 */}
          {hotel && (
            <section className="flex flex-col gap-3 rounded-[28px] border-2 border-line bg-surface p-5">
              <h2 className="flex items-center gap-2 font-head text-[24px] font-bold text-ink">
                <Globe aria-hidden="true" className="size-6 text-primary" />
                宿
              </h2>
              <div className="flex items-center gap-2">
                <p className="text-[22px] font-bold text-ink">{hotel.name}</p>
                <span className="inline-flex items-center gap-1 rounded-full bg-good-tint px-2.5 py-0.5 text-[15px] font-bold text-good">
                  <BadgeCheck aria-hidden="true" className="size-4" />
                  予約ずみ
                </span>
              </div>
              {hotel.badges.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {hotel.badges.map((b) => (
                    <PlanBadge key={b} label={b} />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 宿泊料金（デモ） */}
          {hotel && (
            <section className="flex flex-col gap-3 rounded-[28px] border-2 border-line bg-surface p-5">
              <h2 className="flex items-center gap-2 font-head text-[24px] font-bold text-ink">
                <CreditCard aria-hidden="true" className="size-6 text-primary" />
                宿泊料金（デモ）
              </h2>
              <dl className="flex flex-col gap-2 rounded-[20px] bg-surface-2 p-4">
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-[17px] font-bold text-ink-soft">{hotel.name}</dt>
                  <dd className="text-[20px] font-bold text-ink">
                    ¥{hotel.price.toLocaleString("ja-JP")}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-[17px] font-bold text-ink-soft">
                    合計（{room.headcount}名 / {plan.breakdown.cost > 0 ? "1泊" : "日帰り"}）
                  </dt>
                  <dd className="text-[20px] font-bold text-ink">
                    ¥{(hotel.price * room.headcount).toLocaleString("ja-JP")}
                  </dd>
                </div>
              </dl>
              <p className="text-[17px] leading-relaxed text-ink-soft">
                デモのため、実際の予約や支払いは行われません。
              </p>
              <button
                type="button"
                onClick={() => setIsPaid(true)}
                disabled={isPaid}
                className="mt-1 flex min-h-14 items-center justify-center gap-2 rounded-[20px] font-head text-[22px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)] disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isPaid ? (
                  <span className="flex w-full items-center justify-center gap-2 rounded-[20px] bg-good px-5 py-4 text-white">
                    <Check aria-hidden="true" className="size-6" />
                    支払い済み
                  </span>
                ) : (
                  <span className="flex w-full items-center justify-center gap-2 rounded-[20px] bg-primary px-5 py-4 text-on-primary">
                    <CreditCard aria-hidden="true" className="size-6" />
                    支払う
                  </span>
                )}
              </button>
            </section>
          )}
        </aside>
      </div>
    </main>
  );
}

function HomeLink() {
  return (
    <Link
      href="/"
      className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border-[3px] border-primary bg-surface px-6 font-head text-[20px] font-bold text-primary transition-colors hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
    >
      ホームに もどる
    </Link>
  );
}

/** 旅程を「◯日目」ごとに区切って表示する。日帰りはそのまま1列。 */
function SegmentedPlanStep({ timeline }: { timeline: TimelineItem[] }) {
  const groups = new Map<number, TimelineItem[]>();
  for (const item of timeline) {
    const day = item.day ?? 1;
    const list = groups.get(day) ?? [];
    list.push(item);
    groups.set(day, list);
  }
  return (
    <div className="flex flex-col gap-6 pt-1">
      {[...groups.entries()].map(([day, items]) => (
        <section key={day} className="flex flex-col gap-3">
          <span className="w-fit rounded-full bg-primary-tint px-3 py-1 text-[15px] font-bold text-primary">
            {day}日目
          </span>
          <ol className="flex flex-col gap-5">
            {items.map((item) => (
              <PlanStep key={item.index} item={item} />
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
