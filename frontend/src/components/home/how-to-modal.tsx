"use client";

import { BottomSheet } from "@/components/ui/bottom-sheet";

const STEPS = [
  "ルームを作り、メンバーを さそう",
  "メンバーが ひとの絵を タップして からだの 都合を こたえる",
  "みんなに あわせた 3つの 予定が 出るので えらぶ",
  "旅の 当日は 休憩や 間隔の お知らせが 届く",
];

const LEAD =
  "このアプリは、みんなの からだの 都合を かくして、合わ せた 予定を つくります。";

type HowToModalProps = {
  open: boolean;
  onClose: () => void;
};

/**
 * 使い方の案内を平易な日本語で表示するモーダル。
 * 個人名・回答対応（誰が何を選んだか）は出さない。
 */
export function HowToModal({ open, onClose }: HowToModalProps) {
  return (
    <BottomSheet open={open} onClose={onClose} title="つかいかた" lead={LEAD}>
      <ol className="flex flex-col gap-3">
        {STEPS.map((step, i) => (
          <li
            key={step}
            className="flex items-start gap-3 rounded-[20px] bg-surface-2 px-4 py-4"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-tint font-head text-[20px] font-bold text-primary">
              {i + 1}
            </span>
            <p className="text-[17px] leading-relaxed text-ink">{step}</p>
          </li>
        ))}
      </ol>
    </BottomSheet>
  );
}