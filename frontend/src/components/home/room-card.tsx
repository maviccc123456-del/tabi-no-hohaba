import { ChevronRight } from "lucide-react";

import type { RoomPhase, RoomSummary } from "@/lib/api";
import { cn } from "@/lib/utils";

const PHASE_LABEL: Record<RoomPhase, string> = {
  collecting: "アンケート集計中",
  confirmed: "プランを準備中",
  planning: "プランを選ぶ番です",
  selected: "プラン決定ずみ",
  traveling: "旅行中",
  done: "終了",
};

function formatDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const week = ["日", "月", "火", "水", "木", "金", "土"];
  return `${m}月${d}日（${week[day]}）`;
}

export function RoomCard({ room, className }: { room: RoomSummary; className?: string }) {
  return (
    <a
      href={`/rooms/${room.room_id}`}
      className={cn(
        "flex items-center gap-5 rounded-[var(--radius-dxl)] bg-dcanvas p-6 ring-1 ring-dhairline ring-inset",
        className,
      )}
    >
      <div className="min-w-0 grow">
        <p className="truncate text-2xl font-bold text-dink">{room.title}</p>
        <p className="mt-3 flex items-center gap-2.5 text-xl text-dink-muted">
          <span aria-hidden="true">
            <CalendarIcon />
          </span>
          {formatDate(room.date)}
        </p>
        <p className="mt-2 flex items-center gap-2.5 text-xl text-dink-muted">
          <span aria-hidden="true">
            <PeopleIcon />
          </span>
          {room.joined_count}人 ・ {PHASE_LABEL[room.phase]}
        </p>
      </div>
      <span
        aria-hidden="true"
        className="flex size-12 shrink-0 items-center justify-center rounded-full bg-dprimary-soft text-dprimary"
      >
        <span className="inline-block">
          <ChevronRight className="size-8" />
        </span>
      </span>
    </a>
  );
}

function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-6 fill-none" stroke="currentColor" strokeWidth={2}>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  );
}

function PeopleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-6 fill-none" stroke="currentColor" strokeWidth={2}>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}