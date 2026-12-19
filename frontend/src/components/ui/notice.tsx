import type { ReactNode } from "react";
import { Info } from "lucide-react";

/**
 * C / Notice 相当。アイコン + 見出し + 本文の情報カード。
 * 同日 2種の Notice が存在する（ui の情報カード / notice の当日注意喚起）。名前衝突を避けるため
 * こちらは **InfoNotice**（情報カード）として export する。
 */
export function InfoNotice({
  icon,
  heading,
  children,
}: {
  icon?: ReactNode;
  heading: string;
  children: ReactNode;
}) {
  return (
    <section className="flex gap-3 rounded-[20px] bg-primary-tint px-4 py-4">
      <div aria-hidden="true" className="mt-0.5 shrink-0 text-primary [&_svg]:size-7">
        {icon ?? <Info />}
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="font-head text-[20px] font-bold text-primary">{heading}</h3>
        <p className="text-[17px] leading-relaxed text-ink">{children}</p>
      </div>
    </section>
  );
}

export function BookingNotice() {
  return (
    <InfoNotice heading="予約について">
      デモのため、実際の予約や支払いは行われません。
    </InfoNotice>
  );
}
