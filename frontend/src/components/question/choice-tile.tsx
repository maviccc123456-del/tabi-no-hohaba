import { CircleCheckBig, Check } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type ChoiceTileProps = {
  value: string;
  label: string;
  icon?: ReactNode;
  selected: boolean;
  onSelect: (value: string) => void;
};

/** 大ボタン選択式質問（`C / Choice Tile`）。選択状態を aria-pressed で表す。 */
export function ChoiceTile({
  value,
  label,
  selected,
  onSelect,
}: ChoiceTileProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => onSelect(value)}
      className={cn(
        "flex w-full items-center gap-3 rounded-[20px] border-[3px] px-5 py-4 text-left text-[19px] font-bold transition",
        selected
          ? "border-primary bg-primary-tint text-primary"
          : "border-line bg-surface text-ink",
      )}
    >
      <CircleCheckBig
        aria-hidden="true"
        className={cn(
          "size-7 shrink-0",
          selected ? "text-primary" : "text-ink-soft",
        )}
      />
      <span className="flex-1">{label}</span>
      {selected && <Check aria-hidden="true" className="size-6 shrink-0" />}
    </button>
  );
}