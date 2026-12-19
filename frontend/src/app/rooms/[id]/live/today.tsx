"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  Clock,
  CloudSun,
  Coffee,
  Sun,
  Thermometer,
  Users,
  Zap,
} from "lucide-react";
import useSWR from "swr";

import type { LiveEvent, LiveEventType, LiveResponse, TimelineItem } from "@/lib/api";
import { ApiError, fetchLive, fetchPlans, fetchRoom, forceRest, nameToTodayStepState } from "@/lib/api";
import { LiveNotice } from "@/components/notice/notice";
import { TodayStep } from "@/components/plan/today-step";
import { BurdenGraph } from "@/components/room/burden-graph";
import { RestProposalModal } from "@/components/room/rest-proposal-modal";

const CONNECTION_ERROR =
  "つながりませんでした。電波のよいところで もう一度 おためしください。";
const PLAN_ERROR = "行程を よみこめませんでした。もう一度 おためしください。";

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return CONNECTION_ERROR;
  if (error instanceof TypeError) return CONNECTION_ERROR;
  return CONNECTION_ERROR;
}

/* ---------- 通知のアイコン・バリアント対応 ---------- */

const EVENT_ICON: Record<LiveEventType, typeof Coffee> = {
  rest_suggestion: Coffee,
  pace_gap: Users,
  heat_warning: Thermometer,
  weather_change: CloudSun,
};

function liveVariant(type: LiveEventType): "warn" | "high" {
  return type === "heat_warning" ? "high" : "warn";
}

type TodayProps = {
  roomId: string;
};

export function Today({ roomId }: TodayProps) {
  /* ルーム詳細：phase が traveling のときだけ live を有効化する（conditional fetching）。 */
  const roomKey = `/rooms/${roomId}`;
  const {
    data: room,
    error: roomError,
    isLoading: roomLoading,
    mutate: roomMutate,
  } = useSWR(roomKey, () => fetchRoom(roomId));

  const traveling = room?.phase === "traveling";
  const selectedPlanId = room?.selected_plan_id;

  /* 確定プラン：タイムラインと歩数目標。 */
  const plansKey = `/rooms/${roomId}/plans`;
  const {
    data: plans,
    error: plansError,
    mutate: plansMutate,
  } = useSWR(traveling ? plansKey : null, () => fetchPlans(roomId));

  /* live ポーリング。`next_since` を useRef で保持し、次回の ?since に渡す。 */
  const sinceRef = useRef<string | null>(null);
  const liveKey = traveling ? `/rooms/${roomId}/live` : null;

  /* 休憩提案モーダル：デモボタンや届いた rest_suggestion を起点に明示的に開く state で制御する。
     （latestEvent に合わせると、ポーリングで events を消化した瞬間に閉じてしまうため） */
  type RestProposal = { id: string; message: string; label: string };
  const [restProposal, setRestProposal] = useState<RestProposal | null>(null);
  const [dismissedRestEventId, setDismissedRestEventId] = useState<string | null>(null);

  /* 実運用（ポーリング）で rest_suggestion が届いたら、まだ表示していなければモーダルで開く。
     onSuccess で拾うのは画面が events を消化してもモーダルを閉じない（明示 state で制御）ため。 */
  const handleLiveSuccess = useCallback((data: LiveResponse) => {
    const ev = data.events[data.events.length - 1];
    setRestProposal((current) => {
      if (
        current !== null ||
        !ev ||
        ev.type !== "rest_suggestion" ||
        !ev.action?.label ||
        ev.event_id === dismissedRestEventId
      ) {
        return current;
      }
      return { id: ev.event_id, message: ev.message, label: ev.action.label };
    });
  }, [dismissedRestEventId]);

  const {
    data: live,
    error: liveError,
    mutate: liveMutate,
  } = useSWR<LiveResponse>(
    liveKey,
    () => fetchLive(roomId, sinceRef.current),
    { refreshInterval: 2000, shouldRetryOnError: false, onSuccess: handleLiveSuccess },
  );

  useEffect(() => {
    if (live?.next_since) sinceRef.current = live.next_since;
  }, [live]);

  /* iOS スリープでポーリングが止まる対策：復帰時に即時 revalidate */
  useEffect(() => {
    function onVisibilityChange() {
      if (document.visibilityState === "visible") {
        liveMutate();
        plansMutate();
      }
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [liveMutate, plansMutate]);

  /* ---------- 派生値 ---------- */
  const selectedPlan =
    plans?.plans.find((p) => p.plan_id === selectedPlanId) ?? null;
  const timeline = selectedPlan?.timeline ?? [];

  const serverTime = live?.server_time ?? "";
  const clock = serverTime.slice(11, 16);

  const stepStates = nameToTodayStepState(serverTime, timeline);
  const currentIdx = stepStates.indexOf("current");
  const currentStep: TimelineItem | undefined =
    currentIdx >= 0 ? timeline[currentIdx] : undefined;
  const nextStep: TimelineItem | undefined =
    currentIdx >= 0 ? timeline[currentIdx + 1] : undefined;

  /* 当日の日：いまいる行程の日にち。無ければ1日目（当日画面の既定）。 */
  const todayDay =
    currentStep?.day ?? (currentIdx >= 0 ? timeline[currentIdx].day : 1) ?? 1;
  const todayTimeline = timeline.filter((i) => (i.day ?? 1) === todayDay);
  const burdenScore = selectedPlan?.burden_score ?? 0;

  const cumulativeSteps = live?.state.cumulative_steps ?? 0;
  const targetSteps = selectedPlan?.breakdown.steps ?? 0;
  const pct =
    targetSteps > 0 ? Math.min(100, Math.max(0, Math.round((cumulativeSteps / targetSteps) * 100))) : 0;
  const reachedTarget = targetSteps > 0 && cumulativeSteps >= targetSteps;

  /* 最新1件のイベント通知 */
  const latestEvent: LiveEvent | undefined =
    live && live.events.length > 0 ? live.events[live.events.length - 1] : undefined;

  const closeRestModal = useCallback(() => {
    if (restProposal) setDismissedRestEventId(restProposal.id);
    /* ポーリング側の該当イベントが残っていても再表示しないように、いまの event_id も覚える。 */
    if (latestEvent?.type === "rest_suggestion") {
      setDismissedRestEventId(latestEvent.event_id);
    }
    setRestProposal(null);
  }, [restProposal, latestEvent]);

  /* デモ用：歩数カード下のボタンで休憩案内を強制発火する。 */
  const [restTriggering, setRestTriggering] = useState(false);
  const [restError, setRestError] = useState<string | null>(null);
  const handleForceRest = useCallback(async () => {
    if (restTriggering) return;
    setRestTriggering(true);
    setRestError(null);
    try {
      const res = await forceRest({ room_id: roomId });
      /* レスポンスに action（推奨カフェ）が含まれるので、ポーリングを待たず即座に表示。 */
      if (res.action?.label) {
        setRestProposal({
          id: `local:${Date.now()}`,
          message: res.message,
          label: res.action.label,
        });
      }
      sinceRef.current = null;
      await liveMutate();
    } catch {
      setRestError("お知らせを出せませんでした。もう一度おためしください。");
    } finally {
      setRestTriggering(false);
    }
  }, [roomId, restTriggering, liveMutate]);

  /* ---------- 出し分け ---------- */

  if (roomLoading && !room) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-ground" aria-busy="true">
        <Zap aria-hidden="true" className="size-11 text-primary" />
        <p className="text-[20px] text-ink-soft">よみこんでいます…</p>
      </main>
    );
  }

  if (roomError) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-[640px] flex-col justify-center gap-4 px-5">
        <LiveNotice variant="high" icon={<Zap />}>
          {errorMessage(roomError)}
        </LiveNotice>
        <button
          type="button"
          onClick={() => {
            sinceRef.current = null;
            roomMutate();
          }}
          className="rounded-[20px] bg-primary py-4 font-head text-[20px] font-bold text-on-primary"
        >
          再読み込み
        </button>
        <BackToRoom roomId={roomId} />
      </main>
    );
  }

  if (!traveling) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-[640px] flex-col justify-center px-5">
        <LiveNotice variant="warn" icon={<Clock />}>
          まだ当日ではありません。当日にお ひらきください。
        </LiveNotice>
        <BackToRoom roomId={roomId} />
      </main>
    );
  }

  /* ---------- 当日画面本体 ---------- */

  const flowCard = plansError ? (
    <div className="flex flex-col gap-3">
      <LiveNotice variant="high" icon={<Zap />}>{PLAN_ERROR}</LiveNotice>
      <button
        type="button"
        onClick={() => plansMutate()}
        className="rounded-[20px] bg-primary py-4 font-head text-[20px] font-bold text-on-primary"
      >
        再読み込み
      </button>
    </div>
  ) : (
    <section className="rounded-[20px] border-2 border-line bg-surface p-5">
      <h2 className="font-head text-[22px] font-bold text-ink">きょうの ながれ</h2>
      <div className="mt-4">
        <TodayStep timeline={timeline} states={stepStates} />
      </div>
    </section>
  );

  const nowCard = (
    <section className="rounded-[20px] bg-primary p-5 text-on-primary">
      <p className="text-[17px] font-bold opacity-80">いま</p>
      <p className="mt-2 font-head text-[27px] font-bold leading-snug">
        {currentStep ? currentStep.name : "予定はすべておわりました"}
      </p>
      {nextStep && (
        <p className="mt-2 text-[17px] opacity-80">
          つぎは {nextStep.start_at} {nextStep.name}
        </p>
      )}
    </section>
  );

  const stepsCard = (
    <section className="rounded-[20px] border-2 border-line bg-surface p-5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[17px] text-ink-soft">あなたの歩数</span>
        <span className="font-head text-[27px] font-bold text-ink">
          {live ? `${cumulativeSteps.toLocaleString("ja-JP")}歩` : "—"}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="きょうの歩数の進みぐあい"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className="mt-3 h-3 overflow-hidden rounded-full bg-line"
      >
        <div className="h-full rounded-full bg-good" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-3 text-[17px] text-ink-soft">
        {reachedTarget
          ? "きょうの めやすに たりました。"
          : `きょうの めやす ${targetSteps.toLocaleString("ja-JP")}歩 に 近づいています。`}
      </p>
      {typeof live?.state.since_last_rest_min === "number" && (
        <p className="mt-1 text-[15px] text-ink-soft">
          さいごの 休憩から {live.state.since_last_rest_min}分
        </p>
      )}
      <button
        type="button"
        disabled={restTriggering}
        onClick={handleForceRest}
        aria-label="休憩のお知らせを デモで 表示する"
        className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[20px] border-[3px] border-accent bg-accent-tint font-head text-[20px] font-bold text-ink transition-colors hover:bg-accent/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)] disabled:opacity-50"
      >
        {restTriggering ? "お知らせ中…" : "そろそろ休憩を お知らせ"}
      </button>
      {restError && (
        <p className="mt-2 text-[15px] font-bold text-[var(--color-high)]">{restError}</p>
      )}
    </section>
  );

  const noticeArea = liveError ? (
    <div className="flex flex-col gap-3">
      <LiveNotice variant="high" icon={<Zap />}>{errorMessage(liveError)}</LiveNotice>
      <button
        type="button"
        onClick={() => liveMutate()}
        className="rounded-[20px] bg-primary py-4 font-head text-[20px] font-bold text-on-primary"
      >
        再読み込み
      </button>
    </div>
  ) : latestEvent && latestEvent.type !== "rest_suggestion" ? (
    <LiveNotice variant={liveVariant(latestEvent.type)} icon={<LatestIcon type={latestEvent.type} />}>
      {latestEvent.message}
    </LiveNotice>
  ) : null;

  const graphCard = !plansError && timeline.length > 0 ? (
    <BurdenGraph
      timeline={todayTimeline}
      burdenScore={burdenScore}
      isAdding={false}
      readonly
      onAddRest={() => undefined}
    />
  ) : null;

  return (
    <main className="min-h-screen bg-ground">
      <header className="border-b-2 border-line bg-surface">
        <div className="mx-auto flex w-full max-w-[1080px] items-center justify-between gap-2 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Link
              href={`/rooms/${roomId}`}
              aria-label="まえの 画面にもどる"
              className="-ml-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-primary"
            >
              <ChevronLeft aria-hidden="true" className="size-7" />
            </Link>
            <h1 className="font-head text-[22px] font-bold text-ink">きょうの 旅</h1>
            <span className="rounded-full bg-primary-tint px-3 py-1 text-[15px] font-bold text-primary">
              {todayDay}日目
            </span>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full bg-primary-tint px-4 py-2 font-head text-[20px] font-bold text-primary">
            <Clock aria-hidden="true" className="size-5" />
            いま {clock}
          </span>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[1080px] flex-col gap-5 px-3 pb-10 pt-5 md:flex-row md:items-start">
        {/* Flow Column */}
        <div className="flex flex-1 flex-col gap-4">
          {graphCard}
          {flowCard}
        </div>

        {/* Side Column */}
        <div className="flex w-full flex-col gap-4 md:w-[360px] md:shrink-0">
          {nowCard}
          {stepsCard}
          {noticeArea && <div className="md:sticky md:top-4">{noticeArea}</div>}
        </div>
      </div>

      <RestProposalModal
        open={restProposal !== null}
        onClose={closeRestModal}
        message={restProposal?.message ?? ""}
        label={restProposal?.label ?? ""}
        sinceLastRestMin={live?.state.since_last_rest_min ?? null}
      />
    </main>
  );
}

function LatestIcon({ type }: { type: LiveEventType }) {
  const Icon = EVENT_ICON[type] ?? Sun;
  return <Icon aria-hidden="true" />;
}

function BackToRoom({ roomId }: { roomId: string }) {
  return (
    <Link
      href={`/rooms/${roomId}`}
      className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[20px] border-[3px] border-primary bg-surface font-head text-[20px] font-bold text-primary transition-colors hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
    >
      <ChevronLeft aria-hidden="true" className="size-6" />
      ルームに もどる
    </Link>
  );
}