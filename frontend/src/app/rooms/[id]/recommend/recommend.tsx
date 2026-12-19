"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import useSWR, { useSWRConfig } from "swr";

import type { Plan, PlanResponse } from "@/lib/api";
import { ApiError, fetcher, fetchRoom, insertRest, selectPlan } from "@/lib/api";
import { BigButton } from "@/components/ui/big-button";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { ErrorNotice } from "@/components/ui/error-notice";
import { PlanCard } from "@/components/plan/plan-card";
import { cn } from "@/lib/utils";

export function loadErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === "AREA_NOT_SET") {
      return "行き先を 決めてから もう一度お試しください。";
    }
    if (error.code === "NO_CANDIDATE") {
      return "条件に合う旅程が 見つかりませんでした。もう一度お試しください。";
    }
    if (error.status === 422) {
      return "メンバーを 確定してから もう一度お試しください。";
    }
    return "プランを 読みこめませんでした。もう一度お試しください。";
  }
  return "つながりませんでした。電波の良い場所でお試しください。";
}

function submitErrorMessage(): string {
  return "プランを 決められませんでした。もう一度お試しください。";
}

type RecommendProps = {
  roomId: string;
};

export function Recommend({ roomId }: RecommendProps) {
  const router = useRouter();
  const { mutate: globalMutate } = useSWRConfig();
  const plansKey = `/rooms/${roomId}/plans`;
  const { data, error, isLoading, mutate } = useSWR<PlanResponse>(plansKey, fetcher, {
    shouldRetryOnError: false,
  });
  const roomKey = `/rooms/${roomId}`;
  const { data: room } = useSWR(roomKey, () => fetchRoom(roomId));

  const [confirming, setConfirming] = useState<Plan | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [addingRestPlanId, setAddingRestPlanId] = useState<string | null>(null);
  const [restErrorByPlan, setRestErrorByPlan] = useState<Record<string, string>>(
    {},
  );
  const [restCountByPlan, setRestCountByPlan] = useState<Record<string, number>>(
    {},
  );

  const isOrganizer = Boolean(room?.is_organizer);

  const relaxation = data?.relaxation;
  const plans = data?.plans ?? [];
  const recoPlanId =
    plans.find((p) => p.label === "standard")?.plan_id ?? plans[0]?.plan_id;

  function openConfirm(plan: Plan) {
    setConfirming(plan);
    setSubmitError(null);
  }

  function closeConfirm() {
    if (submitting) return;
    setConfirming(null);
    setSubmitError(null);
  }

  async function submitSelection() {
    if (!confirming) return;
    setSubmitError(null);
    setSubmitting(true);
    try {
      const restCount = restCountByPlan[confirming.plan_id] ?? 0;
      await selectPlan(roomId, confirming.plan_id, restCount);
      setRestCountByPlan({});
      await globalMutate(`/rooms/${roomId}`);
      await globalMutate(`/rooms/${roomId}/plans`);
      router.push(`/rooms/${roomId}`);
    } catch {
      setSubmitError(submitErrorMessage());
    } finally {
      setSubmitting(false);
    }
  }

  async function addRest(plan: Plan) {
    if (addingRestPlanId) return;
    setAddingRestPlanId(plan.plan_id);
    setRestErrorByPlan((prev) => ({ ...prev, [plan.plan_id]: "" }));
    const count = (restCountByPlan[plan.plan_id] ?? 0) + 1;
    setRestCountByPlan((prev) => ({ ...prev, [plan.plan_id]: count }));
    try {
      const updated = await insertRest(roomId, plan.plan_id, undefined, 30, count);
      await mutate(
        (prev?: PlanResponse) =>
          prev && {
            ...prev,
            plans: prev.plans.map((item) =>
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
    } catch (error) {
      const message =
        error instanceof ApiError && error.status === 409
          ? "これ以上 休憩を ふやせません。"
          : "休憩を 追加できませんでした。もう一度お試しください。";
      setRestErrorByPlan((prev) => ({ ...prev, [plan.plan_id]: message }));
    } finally {
      setAddingRestPlanId(null);
    }
  }

  return (
    <main className="flex min-h-screen flex-col bg-ground">
      <header className="border-b-2 border-line bg-surface">
        <div className="mx-auto flex w-full max-w-[1080px] items-center gap-2 px-4 py-2">
          <Link
            href={`/rooms/${roomId}`}
            aria-label="もどる"
            className="-ml-2 inline-flex size-11 items-center justify-center rounded-full text-primary"
          >
            <ChevronLeft aria-hidden="true" className="size-7" />
          </Link>
          <h1 className="flex-1 font-head text-[22px] font-bold text-ink">
            プラン発表
          </h1>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[1040px] grow flex-col px-5 pb-10 pt-6">
        <section className="flex flex-col gap-3">
          <h2 className="font-head text-[30px] font-bold leading-tight text-ink sm:text-[34px]">
            3つの プランから えらんでください
          </h2>
          <p className="text-[18px] leading-[30px] text-ink-soft">
            みんなの からだに ちょうどいい コースを 3つ 用意しました。
            いちばん よいものを えらんでください。
          </p>
        </section>

        {room && !isOrganizer && (
          <p
            role="status"
            className="mt-4 rounded-[14px] border border-frame bg-surface-2 px-4 py-3 text-[17px] font-bold leading-relaxed text-ink-soft"
          >
            プランは ご覧いただけます。決定は 幹事の方が 行います。
          </p>
        )}

        {relaxation?.applied && relaxation.message && (
          <div className="mt-5">
            <p
              role="status"
              className={cn(
                "rounded-[14px] border border-warn/40 bg-warn-tint px-4 py-3 text-[17px] font-bold leading-relaxed text-warn",
              )}
            >
              {relaxation.message}
            </p>
          </div>
        )}

        <div className="mt-6" aria-busy={isLoading}>
          {isLoading ? (
            <p className="py-16 text-center text-[20px] text-ink-soft">
              プランを つくっています…
            </p>
          ) : error ? (
            <div className="flex flex-col gap-4">
              <ErrorNotice message={loadErrorMessage(error)} />
              <BigButton variant="secondary" onClick={() => mutate()}>
                再読み込み
              </BigButton>
            </div>
          ) : plans.length === 0 ? (
            <p className="py-16 text-center text-[20px] text-ink-soft">
              プランを 用意できませんでした。時間をあけて もう一度お試しください。
            </p>
          ) : (
            <div className="grid items-start gap-6 md:grid-cols-3">
              {plans.map((plan) => (
                <PlanCard
                  key={plan.plan_id}
                  plan={plan}
                  reco={plan.plan_id === recoPlanId}
                  selecting={submitting && confirming?.plan_id === plan.plan_id}
                  onSelect={() => openConfirm(plan)}
                  selectable={isOrganizer}
                  canAddRest={isOrganizer}
                  onAddRest={() => addRest(plan)}
                  addingRest={addingRestPlanId === plan.plan_id}
                  restError={restErrorByPlan[plan.plan_id] ?? ""}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <BottomSheet
        open={confirming !== null}
        onClose={closeConfirm}
        title="このプランに 決めますか？"
        lead={
          confirming ? (
            <span>
              <span className="font-bold text-ink">{confirming.label_ja}</span>
              {" に 決定します。"}
            </span>
          ) : null
        }
      >
        {submitError && <ErrorNotice message={submitError} />}
        <BigButton
          variant="primary"
          disabled={submitting}
          onClick={submitSelection}
        >
          このプランに決める
        </BigButton>
        <p className="text-center text-[17px] text-ink-soft">
          決定すると 行程表に まとまります。
        </p>
      </BottomSheet>
    </main>
  );
}