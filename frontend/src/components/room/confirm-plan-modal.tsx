"use client";

import { useState } from "react";

import type { Plan, SelectionResult } from "@/lib/api";
import { selectPlan } from "@/lib/api";
import { BigButton } from "@/components/ui/big-button";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { ErrorNotice } from "@/components/ui/error-notice";
import { BookingNotice } from "@/components/ui/notice";
import { breakdownFacts } from "./score-meter";

type ConfirmPlanModalProps = {
  open: boolean;
  onClose: () => void;
  plan: Plan;
  roomId: string;
  onConfirmed: (result: SelectionResult) => void;
};

export function ConfirmPlanModal({
  open,
  onClose,
  plan,
  roomId,
  onConfirmed,
}: ConfirmPlanModalProps) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setError(null);
    setSubmitting(true);
    try {
      const result = await selectPlan(roomId, plan.plan_id);
      onConfirmed(result);
      onClose();
    } catch {
      setError("まだ 予約できません。しばらくしてから お試しください。");
    } finally {
      setSubmitting(false);
    }
  }

  function handleClose() {
    if (submitting) return;
    setError(null);
    onClose();
  }

  return (
    <BottomSheet
      open={open}
      onClose={handleClose}
      title="この プランで 決めますか？"
      lead="あとから 何度でも 変えられます。"
      variant="compact"
    >
      <section className="rounded-[20px] border-2 border-line bg-surface-2 p-4">
        <h3 className="font-head text-[24px] font-bold text-ink">{plan.label_ja}</h3>
        <p className="mt-1 text-[17px] leading-relaxed text-ink-soft">{plan.why}</p>
        <dl className="mt-3 grid grid-cols-2 gap-3">
          {breakdownFacts(plan.breakdown).map((f) => (
            <div key={f.label} className="flex flex-col rounded-[14px] bg-surface px-3 py-2">
              <dt className="text-base text-ink-soft">{f.label}</dt>
              <dd className="text-[20px] font-bold text-ink">{f.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {error && <ErrorNotice message={error} />}

      <BookingNotice />

      <div className="flex flex-col gap-3">
        <BigButton
          variant="primary"
          disabled={submitting}
          onClick={confirm}
        >
          この プランで 決める
        </BigButton>
        <BigButton variant="secondary" disabled={submitting} onClick={handleClose}>
          まだ 決めない
        </BigButton>
      </div>
    </BottomSheet>
  );
}