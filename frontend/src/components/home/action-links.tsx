import { CalendarPlus, UserPlus } from "lucide-react";
import Link from "next/link";

export function ActionLinks() {
  return (
    <nav aria-label="旅のはじまり" className="grid grid-cols-2 gap-4">
      <Link
        href="/rooms/new"
        className="flex min-h-16 flex-col items-center justify-center gap-2 rounded-lg border-2 border-dprimary bg-dprimary px-6 py-4 text-center text-[22px] font-bold leading-[1.3] text-don-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring,#1b1a18)]"
      >
        <span aria-hidden="true">
          <CalendarPlus className="size-10" />
        </span>
        旅をつくる
      </Link>
      <Link
        href="/join"
        className="flex min-h-14 flex-col items-center justify-center gap-2 rounded-lg border-2 border-dprimary bg-dcanvas px-6 py-4 text-center text-[20px] font-bold leading-[1.3] text-dprimary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring,#1b1a18)]"
      >
        <span aria-hidden="true">
          <UserPlus className="size-10" />
        </span>
        旅に参加する
      </Link>
    </nav>
  );
}