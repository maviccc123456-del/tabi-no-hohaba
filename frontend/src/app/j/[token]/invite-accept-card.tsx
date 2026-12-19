"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { ApiError, apiFetch } from "@/lib/api";

type InviteAcceptCardProps = {
  token: string;
  roomId: string;
  date: string;
  areaName: string | null;
  organizerName: string;
  headcount: number;
  requiresLogin: boolean;
};

type JoinResponse = {
  joined: boolean;
  room_id: string;
  my_answered: boolean;
};

const ERROR_MESSAGES: Record<number, string> = {
  401: "参加するにはログインしてください",
  404: "このご招待は期限が過ぎています",
  409: "定員に達したか、参加の受付が終了しています",
};

// 招待画面のCTA。invite.module.css の `.loginLink/.primaryButton/.secondaryButton` の
// 見た目を Tailwind + frontend/DESIGN.md トークンで再現する（並びの大きいボタンの既存流儀）。
const INVITE_BUTTON =
  "inline-flex min-h-16 w-full items-center justify-center whitespace-normal rounded-[1rem] px-6 py-4 text-[22px] font-bold leading-[1.3] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-dink";

export function InviteAcceptCard({
  token,
  roomId,
  date,
  areaName,
  organizerName,
  headcount,
  requiresLogin,
}: InviteAcceptCardProps) {
  const router = useRouter();
  const submittingRef = useRef(false);
  const [confirming, setConfirming] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loginHref = "/login";

  async function joinRoom() {
    if (submittingRef.current) return;

    submittingRef.current = true;
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const result = await apiFetch<JoinResponse>(
        `/rooms/${encodeURIComponent(roomId)}/join`,
        {
          method: "POST",
          credentials: "include",
          body: JSON.stringify({ invite_token: token }),
        },
      );

      if (!result.joined || result.room_id !== roomId) {
        throw new Error("Unexpected join response");
      }

      router.replace(`/rooms/${encodeURIComponent(roomId)}`);
    } catch (error) {
      if (error instanceof ApiError) {
        setErrorMessage(
          ERROR_MESSAGES[error.status] ?? "少し時間をおいてお試しください",
        );
      } else {
        setErrorMessage("少し時間をおいてお試しください");
      }
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <section
      className="mx-auto w-full max-w-[37.5rem] rounded-dxl border border-dhairline bg-dcanvas p-8 max-[31.25rem]:p-6"
      aria-labelledby="invite-title"
    >
      <p className="mb-2 text-dprimary text-[18px] font-bold leading-[1.4]">
        旅のお誘い
      </p>
      <h1
        id="invite-title"
        className="text-[28px] font-bold leading-[1.4] wrap-anywhere"
      >
        {areaName ? `${areaName}への旅に誘われています` : "旅に誘われています"}
      </h1>
      <p className="mt-4 text-dink-secondary text-[18px] leading-[1.7]">
        {organizerName}さんからのお誘いです。内容を確認して参加してください。
      </p>

      <dl className="mt-6 border-t border-dhairline">
        <div className="grid grid-cols-[5rem_minmax(0,1fr)] gap-4 border-b border-dhairline py-4 text-[20px] leading-[1.7] max-[31.25rem]:grid-cols-[4.5rem_minmax(0,1fr)]">
          <dt className="font-bold text-dink-secondary">日程</dt>
          <dd className="wrap-anywhere">{date}</dd>
        </div>
<div className="grid grid-cols-[5rem_minmax(0,1fr)] gap-4 border-b border-dhairline py-4 text-[20px] leading-[1.7] max-[31.25rem]:grid-cols-[4.5rem_minmax(0,1fr)]">
          <dt className="font-bold text-dink-secondary">行き先</dt>
          <dd className="wrap-anywhere">{areaName ?? "未定"}</dd>
        </div>
        <div className="grid grid-cols-[5rem_minmax(0,1fr)] gap-4 border-b border-dhairline py-4 text-[20px] leading-[1.7] max-[31.25rem]:grid-cols-[4.5rem_minmax(0,1fr)]">
          <dt className="font-bold text-dink-secondary">人数</dt>
          <dd className="wrap-anywhere">{headcount}人</dd>
        </div>
      </dl>

      {errorMessage && (
        <p
          className="mt-6 rounded-md border-2 border-derror bg-derror-soft px-4 py-4 text-[18px] font-bold leading-[1.7] text-derror"
          role="alert"
        >
          {errorMessage}
        </p>
      )}

      {confirming ? (
        <div className="mt-6 rounded-[1rem] bg-dprimary-soft p-6">
          <h2 className="text-[24px] leading-[1.5]">この旅に参加しますか？</h2>
          <p className="mt-2 text-[18px] leading-[1.7]">
            参加すると、この旅があなたの一覧に追加されます。
          </p>
          <div className="mt-6 grid gap-4">
            <button
              type="button"
              className={`${INVITE_BUTTON} bg-dprimary text-don-primary disabled:cursor-not-allowed disabled:bg-dprimary-pressed disabled:text-white/70`}
              disabled={isSubmitting}
              onClick={joinRoom}
            >
              {isSubmitting ? "参加しています…" : "この旅に参加する"}
            </button>
            <button
              type="button"
              className={`${INVITE_BUTTON} border-2 border-dprimary bg-dcanvas text-dprimary disabled:cursor-not-allowed disabled:opacity-60`}
              disabled={isSubmitting}
              onClick={() => setConfirming(false)}
            >
              もどる
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-6 grid gap-4">
          <Link
            className={`${INVITE_BUTTON} no-underline bg-dprimary text-don-primary hover:bg-dprimary-pressed active:bg-dprimary-pressed`}
            href={loginHref}
          >
            ログインして参加
          </Link>
          {!requiresLogin && (
            <button
              type="button"
              className={`${INVITE_BUTTON} border-2 border-dprimary bg-dcanvas text-dprimary`}
              onClick={() => setConfirming(true)}
            >
              ゲストとして参加
            </button>
          )}
        </div>
      )}
    </section>
  );
}