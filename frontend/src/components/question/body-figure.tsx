import Image from "next/image";

import type { BodyPart } from "@/lib/api";
import { cn } from "@/lib/utils";

/** 部位スポット（パーセント座標は `SP / question` の Body Figure の位置に基づく）。 */
const PARTS: { part: BodyPart; label: string; left: number; top: number }[] = [
  { part: "eye", label: "目", left: 39.8, top: 4.7 },
  { part: "shoulder", label: "かた", left: 19.4, top: 19.7 },
  { part: "lower_back", label: "こし", left: 39.8, top: 51.3 },
  { part: "knee", label: "ひざ", left: 25.8, top: 73 },
  { part: "foot", label: "あし", left: 52.5, top: 84.7 },
];

const IMG_W = 229;
const IMG_H = 450;
const SPOT_SIZE_PCT = 21.7;

type BodyFigureProps = {
  selected: BodyPart[];
  onToggle: (part: BodyPart) => void;
};

/** 人体図タップ（F-003 相当）。イラストの上に部位スポットを置き、トグル選択できる。 */
export function BodyFigure({ selected, onToggle }: BodyFigureProps) {
  return (
    <div
      className="relative mx-auto w-full max-w-[min(100%,360px)] select-none"
      style={{ aspectRatio: `${IMG_W} / ${IMG_H}` }}
    >
      <Image
        src="/body_blank_man_front.png"
        alt="からだの図"
        width={IMG_W}
        height={IMG_H}
        priority
        className="pointer-events-none absolute inset-0 h-full w-full object-contain"
      />
      {PARTS.map(({ part, label, left, top }) => {
        const isSelected = selected.includes(part);
        return (
          <button
            key={part}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onToggle(part)}
            className={cn(
              "absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full",
              "border-4 shadow-[0_3px_10px_rgba(33,29,23,0.2)] transition",
              "font-head font-bold",
              isSelected
                ? "border-accent bg-accent text-primary-foreground"
                : "border-frame bg-white/95 text-ink",
            )}
            style={{
              left: `${left}%`,
              top: `${top}%`,
              width: `${SPOT_SIZE_PCT}%`,
              aspectRatio: "1",
            }}
          >
            <span className="text-[clamp(13px,3.7vw,17px)]">{label}</span>
          </button>
        );
      })}
    </div>
  );
}