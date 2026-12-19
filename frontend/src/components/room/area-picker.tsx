"use client";

import { MapPin } from "lucide-react";

import { AREAS } from "@/lib/api";
import { cn } from "@/lib/utils";

type AreaPickerProps = {
  area: string | null;
  disabled: boolean;
  /** 選択された行き先コードを親へ渡す（選択したら即保存する）。 */
  onSelect: (area: string) => void;
};

/** 行き先を選ぶ選択ボタン群（S-503）。表示名を選ぶとコードで保存する。 */
export function AreaPicker({ area, disabled, onSelect }: AreaPickerProps) {
  return (
    <div className="flex w-full flex-col gap-3">
      <div className="flex items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-full bg-primary-tint text-primary [&_svg]:size-5">
          <MapPin aria-hidden="true" />
        </span>
        <h2 id="area-picker-title" className="font-head text-[22px] font-bold text-ink">
          行き先
        </h2>
        <span className="text-[17px] text-ink-soft">1つえらんでください</span>
      </div>

      <div
        role="group"
        aria-labelledby="area-picker-title"
        className="grid grid-cols-2 gap-3"
      >
        {AREAS.map((areaOption) => {
          const isSelected = area === areaOption.code;
          return (
            <button
              key={areaOption.code}
              type="button"
              disabled={disabled}
              aria-pressed={isSelected}
              onClick={() => onSelect(areaOption.code)}
              className={cn(
                "flex min-h-[64px] items-center gap-3 rounded-[16px] px-4 py-3 text-left text-[18px] font-bold transition-colors",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring,#1b1a18)]",
                "disabled:cursor-not-allowed",
                isSelected
                  ? "border-[3px] border-primary bg-primary-tint text-primary"
                  : "border-2 border-line bg-surface text-ink",
              )}
            >
              <MapPin
                aria-hidden="true"
                className={cn("size-6 shrink-0", isSelected ? "text-primary" : "text-ink-soft")}
              />
              <span className="leading-snug">{areaOption.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}