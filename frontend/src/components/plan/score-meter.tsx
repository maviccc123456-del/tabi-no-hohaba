import { cn } from "@/lib/utils";

export type ScoreTone = "good" | "warn" | "accent";

const TONE_TEXT: Record<ScoreTone, string> = {
  good: "text-good",
  warn: "text-warn",
  accent: "text-accent",
};

const TONE_SEG: Record<ScoreTone, string> = {
  good: "bg-good",
  warn: "bg-warn",
  accent: "bg-accent",
};

/**
 * からだの負担ゲージ。数値（burden_score）は出さず、5分割セグメントのうち
 * 先頭 `filled` 本だけを強調色で塗り（負担の程度＝塗りの長さ）、残りは無彩色にする。
 * 「色が変わる」のではなく「いくつまで進むか」で負担を表す。
 */
export function ScoreMeter({
  label,
  tone,
  filled,
}: {
  label: string;
  tone: ScoreTone;
  filled: number;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[17px] text-ink-soft">からだの負担</span>
        <span className={cn("font-head text-[23px] font-bold", TONE_TEXT[tone])}>
          {label}
        </span>
      </div>
      <div className="mt-2 flex gap-1" aria-hidden="true">
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className={cn(
              "h-2.5 flex-1 rounded-full",
              i < filled ? TONE_SEG[tone] : "bg-line",
            )}
          />
        ))}
      </div>
    </div>
  );
}