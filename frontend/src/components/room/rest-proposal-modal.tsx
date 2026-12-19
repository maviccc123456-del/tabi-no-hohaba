"use client";

import { AlarmClock, Coffee } from "lucide-react";

import { BigButton } from "@/components/ui/big-button";
import { BottomSheet } from "@/components/ui/bottom-sheet";

type RestProposalModalProps = {
  open: boolean;
  onClose: () => void;
  message: string;
  label: string;
  sinceLastRestMin: number | null;
};

/** design.pen「Modal / 休憩提案」を模した休憩（カフェ）提案モーダル。 */
export function RestProposalModal({
  open,
  onClose,
  message,
  label,
  sinceLastRestMin,
}: RestProposalModalProps) {
  const note =
    typeof sinceLastRestMin === "number" && sinceLastRestMin > 0
      ? `さいごの 休憩から ${sinceLastRestMin}分。ひと休みを おすすめします。`
      : "ひと休みすると、あとの みちのりが らくに なります。";

  return (
    <BottomSheet open={open} onClose={onClose} title="そろそろ ひと休み" lead={message}>
      <section className="flex items-center gap-4 rounded-[20px] bg-accent-tint p-5">
        <div className="flex size-[72px] shrink-0 items-center justify-center rounded-full bg-surface">
          <Coffee aria-hidden="true" className="size-9 text-accent" />
        </div>
        <div className="min-w-0">
          <p className="text-[17px] text-ink-soft">おすすめの 休憩</p>
          <p className="font-head text-[24px] font-bold leading-snug text-ink">{label}</p>
        </div>
      </section>

      <section className="flex items-center gap-3 rounded-[14px] bg-surface-2 p-4">
        <AlarmClock aria-hidden="true" className="size-7 shrink-0 text-ink-soft" />
        <p className="text-[18px] leading-relaxed text-ink">{note}</p>
      </section>

      <div className="flex flex-col gap-3">
        <BigButton variant="primary" icon={<Coffee />} onClick={onClose}>
          ここで休憩する
        </BigButton>
        <BigButton variant="secondary" onClick={onClose}>
          もう少し歩く
        </BigButton>
      </div>
    </BottomSheet>
  );
}