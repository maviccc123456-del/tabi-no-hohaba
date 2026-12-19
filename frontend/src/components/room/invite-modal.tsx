"use client";

import { Copy, Link2, Mail, MessageCircle, Phone } from "lucide-react";
import { useState } from "react";
import useSWR from "swr";

import { BottomSheet } from "@/components/ui/bottom-sheet";
import { BigButton } from "@/components/ui/big-button";
import { fetchRoom, type RoomDetail } from "@/lib/api";

type InviteModalProps = {
  open: boolean;
  onClose: () => void;
  roomId: string;
};

const WAYS = [
  {
    key: "line",
    label: "LINEでおくる",
    sub: "いつものトーク画面がひらきます",
    icon: MessageCircle,
  },
  {
    key: "mail",
    label: "メールでおくる",
    sub: "宛先をえらぶだけ",
    icon: Mail,
  },
  {
    key: "phone",
    label: "電話でつたえる",
    sub: "番号を大きく表示します",
    icon: Phone,
  },
  {
    key: "link",
    label: "招待リンクをコピー",
    sub: "コピーして、好きなアプリに貼り付けられます",
    icon: Link2,
  },
] as const;

/**
 * 幹事だけが見られる招待モーダル。番号コードと共有方法を表示する。
 * invite_code / invite_url は幹事のみ返るため、モーダルを開けるのは幹事画面に限る。
 */
export function InviteModal({ open, onClose, roomId }: InviteModalProps) {
  const roomKey = `/rooms/${roomId}`;
  const { data: room, error, mutate } = useSWR<RoomDetail>(roomKey, () =>
    fetchRoom(roomId),
  );

  const invite =
    room?.invite_code && room?.invite_url
      ? { code: room.invite_code, url: room.invite_url }
      : null;

  const [copiedTarget, setCopiedTarget] = useState<string | null>(null);

  async function copy(value: string, target: string) {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      return;
    }
    setCopiedTarget(target);
    setTimeout(() => setCopiedTarget(null), 2000);
  }

  const notReady = error || !invite;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="いっしょに行く人を さそう"
      lead="おくる方法を えらんでください。"
      variant="compact"
    >
      <div className="rounded-[20px] bg-primary-tint px-5 py-6">
        <p className="text-[20px] font-bold text-primary">
          この番号を つたえてください
        </p>
        {notReady ? (
          <p className="mt-3 text-[20px] font-bold text-ink">
            招待リンクを取得できません。しばらくしてからお試しください
          </p>
        ) : (
          <>
            <p
              aria-label="招待番号"
              className="mt-3 font-head text-[48px] font-bold tracking-widest text-primary"
            >
              {invite.code}
            </p>
            <button
              type="button"
              onClick={() => copy(invite.code, "code")}
              className="mt-3 inline-flex items-center gap-2 rounded-full border-[2px] border-primary bg-surface px-6 py-3 font-head text-[20px] font-bold text-primary transition-colors hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
            >
              <Copy aria-hidden="true" className="size-5" />
              {copiedTarget === "code" ? "コピーしました" : "番号をコピー"}
            </button>
          </>
        )}
        {error && (
          <button
            type="button"
            onClick={() => mutate()}
            className="mt-3 block text-[17px] font-bold text-primary underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
          >
            再試行
          </button>
        )}
      </div>

      <p className="pt-1 text-[23px] font-bold text-ink">おくる方法</p>

      {WAYS.map((way) => (
        <button
          key={way.key}
          type="button"
          onClick={() => {
            if (invite) copy(invite.url, way.key);
          }}
          className="flex items-center justify-between gap-4 rounded-[14px] border-[2px] border-frame bg-surface px-5 py-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
        >
          <span className="flex items-center gap-3">
            <way.icon aria-hidden="true" className="size-6 shrink-0 text-primary" />
            <span className="flex flex-col">
              <span className="text-[24px] font-bold text-ink">{way.label}</span>
              <span className="text-[18px] text-ink-soft">{way.sub}</span>
            </span>
          </span>
          {copiedTarget === way.key && (
            <span className="text-[17px] font-bold text-good">
              コピーしました
            </span>
          )}
        </button>
      ))}

      <BigButton onClick={onClose} variant="secondary">
        とじる
      </BigButton>
    </BottomSheet>
  );
}