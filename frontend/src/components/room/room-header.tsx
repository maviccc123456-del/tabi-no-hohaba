"use client";

import { Calendar, Check, ChevronLeft, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";

import { fetchRoomMembers, type MemberItem } from "@/lib/api";
import { cn } from "@/lib/utils";
import { InviteModal } from "@/components/room/invite-modal";

/** 日付 "2026-11-18" → "11月18日（火）" */
export function formatRoomDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const week = ["日", "月", "火", "水", "木", "金", "土"];
  return `${m}月${d}日（${week[day]}）`;
}

type RoomHeaderProps = {
  roomId: string;
  title: string;
  date: string;
  headcount: number;
  /** 決定後など、状態を示すバッジ文言。無ければ非表示。 */
  badge?: string;
  /** 戻る先。無ければ戻るボタンを出さない。 */
  backHref?: string;
  backLabel?: string;
  /** 幹事かどうか。true のときだけ「メンバーをさそう」を出す（非幹事に招待は漏らさない）。 */
  isOrganizer?: boolean;
};

/**
 * ルーム詳細画面の共通ヘッダー。決定前・決定後のどちらでも使う。
 * プラン名・日付・人数・招待ボタンを表示する。
 * 参加者全員のイニシャルを重ねて表示する（`GET /rooms/{id}/members`。
 * 表示名のみ＝会員間で共有される参加者リスト。回答・制約は含めない）。
 */
export function RoomHeader({
  roomId,
  title,
  date,
  headcount,
  badge,
  backHref,
  backLabel = "もどる",
  isOrganizer = false,
}: RoomHeaderProps) {
  const [inviteOpen, setInviteOpen] = useState(false);
  const membersKey = `/rooms/${roomId}/members`;
  const { data: members } = useSWR<MemberItem[]>(membersKey, () =>
    fetchRoomMembers(roomId),
  );

  return (
    <header className="border-b-2 border-line bg-surface">
      <div className="mx-auto flex w-full max-w-[1100px] items-center gap-2 px-4 py-2">
        {backHref && (
          <Link
            href={backHref}
            aria-label={backLabel}
            className="-ml-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-primary"
          >
            <ChevronLeft aria-hidden="true" className="size-7" />
          </Link>
        )}

        <div className="min-w-0 flex-1">
          <h1 className="truncate font-head text-[22px] font-bold leading-tight text-ink sm:text-[26px]">
            {title}
          </h1>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[17px] text-ink-soft">
            <span className="inline-flex items-center gap-1.5">
              <Calendar aria-hidden="true" className="size-[18px]" />
              {formatRoomDate(date)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Users aria-hidden="true" className="size-[18px]" />
              {headcount}人
              {badge && (
                <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-good-tint px-2.5 py-0.5 text-[15px] font-bold text-good">
                  <Check aria-hidden="true" className="size-3.5" />
                  {badge}
                </span>
              )}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className={cn(
                  "inline-flex items-center rounded-full px-2.5 py-0.5 text-[15px] font-bold",
                  isOrganizer
                    ? "bg-primary-tint text-primary"
                    : "bg-surface-2 text-ink-soft",
                )}
              >
                {isOrganizer ? "幹事" : "参加者"}
              </span>
            </span>
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          {members && members.length > 0 && (
            <div className="flex items-center">
              {members.map((member, i) => (
                <span
                  key={`${member.display_name}-${i}`}
                  aria-hidden
                  className="flex size-12 shrink-0 items-center justify-center rounded-full border-[3px] border-surface bg-primary-tint font-head text-[24px] font-bold text-primary"
                  style={{ marginLeft: i === 0 ? 0 : -14 }}
                >
                  {member.display_name.trim().charAt(0)}
                </span>
              ))}
            </div>
          )}

          {isOrganizer && (
            <button
              type="button"
              onClick={() => setInviteOpen(true)}
              aria-label="メンバーを さそう"
              className="inline-flex shrink-0 items-center gap-2.5 rounded-full border-[3px] border-primary bg-surface px-[26px] py-[15px] font-head text-[23px] font-bold text-primary transition-colors hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
            >
              <UserPlus aria-hidden="true" className="size-[26px]" />
              メンバーをさそう
            </button>
          )}
        </div>
      </div>
      <InviteModal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        roomId={roomId}
      />
    </header>
  );
}