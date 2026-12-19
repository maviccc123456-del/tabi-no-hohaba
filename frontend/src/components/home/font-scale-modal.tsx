"use client";

import { useState } from "react";

import { BottomSheet } from "@/components/ui/bottom-sheet";
import { cn } from "@/lib/utils";

const KEY = "font-scale";
const SCALES = ["standard", "large", "xl"] as const;
type FontScale = (typeof SCALES)[number];

const SCALE_LABELS: { value: FontScale; label: string }[] = [
  { value: "standard", label: "標準" },
  { value: "large", label: "大" },
  { value: "xl", label: "特大" },
];

function isScale(value: unknown): value is FontScale {
  return SCALES.includes(value as FontScale);
}

function readStoredScale(): FontScale {
  try {
    const raw = localStorage.getItem(KEY);
    return isScale(raw) ? (raw as FontScale) : "standard";
  } catch {
    return "standard";
  }
}

type FontScaleModalProps = {
  open: boolean;
  onClose: () => void;
  onSelect?: (scale: FontScale) => void;
};

/**
 * 文字サイズの3択（標準 / 大 / 特大）を選ぶモーダル。
 * 選んだ値を localStorage に保存し、閉じる。マウント時に現在値を読むため、
 * 直前に保存された値が選択中として強調される。
 */
export function FontScaleModal({ open, onClose, onSelect }: FontScaleModalProps) {
  const [selected, setSelected] = useState<FontScale>(() => readStoredScale());

  function choose(scale: FontScale) {
    setSelected(scale);
    const oldValue = localStorage.getItem(KEY);
    try {
      localStorage.setItem(KEY, scale);
    } catch {
      /* 保存できなくても選択は完了させる */
    }
    try {
      window.dispatchEvent(
        new StorageEvent("storage", { key: KEY, oldValue, newValue: scale }),
      );
    } catch {
      /* StorageEvent が使えない環境では same-tab 通知を見送る（保存は済んでいる） */
    }
    onSelect?.(scale);
    onClose();
  }

  return (
    <BottomSheet open={open} onClose={onClose} title="文字サイズ">
      <p className="text-[17px] leading-relaxed text-ink-soft">
        文字の おおきさを えらんで ください。
      </p>
      <div className="flex flex-col gap-3">
        {SCALE_LABELS.map(({ value, label }) => {
          const active = selected === value;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={active}
              onClick={() => choose(value)}
              className={cn(
                "inline-flex items-center justify-center rounded-full border-[3px] px-6 py-4 font-head text-[23px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2",
                active
                  ? "border-primary bg-primary-tint text-primary"
                  : "border-frame bg-surface text-ink hover:bg-surface-2",
              )}
            >
              {label}
            </button>
          );
        })}
      </div>
    </BottomSheet>
  );
}