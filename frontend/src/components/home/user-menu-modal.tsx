"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import useSWR from "swr";

import { BottomSheet } from "@/components/ui/bottom-sheet";
import { ApiError, logout, SESSION_KEY, fetcher, type Session } from "@/lib/api";

type UserMenuModalProps = {
  open: boolean;
  onClose: () => void;
};

/**
 * マイページ＝ユーザー情報とログアウトを表示するモーダル。
 * 身体制約の個人対応（誰が何を回答したか）は一切表示しない。
 */
export function UserMenuModal({ open, onClose }: UserMenuModalProps) {
  const { data, mutate } = useSWR<Session>(SESSION_KEY, fetcher);
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const displayName = data?.display_name;

  async function handleLogout() {
    if (isLoggingOut) {
      return;
    }
    setIsLoggingOut(true);
    setErrorMessage(null);
    try {
      await logout();
      await mutate();
      router.replace("/login");
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? "ログアウトできませんでした。もう一度お試しください。"
          : "つながりませんでした。電波の良い場所でお試しください。",
      );
      setIsLoggingOut(false);
    }
  }

  return (
    <BottomSheet open={open} onClose={onClose} title="マイページ" variant="compact">
      <div className="flex items-center gap-4 rounded-[20px] bg-surface-2 px-5 py-4">
        <span
          aria-hidden
          className="flex size-14 shrink-0 items-center justify-center rounded-full border-[3px] border-surface bg-primary-tint font-head text-[24px] font-bold text-primary"
        >
          {displayName ? displayName.trim().charAt(0) : "〇"}
        </span>
        <div className="min-w-0">
          <p className="truncate font-head text-[23px] font-bold text-ink">
            {displayName ? `${displayName}さん` : "読み込み中..."}
          </p>
          <p className="text-[17px] text-ink-soft">デモアカウントでログイン中</p>
        </div>
      </div>

      {errorMessage && (
        <p
          role="alert"
          className="rounded-[20px] bg-high-tint px-4 py-3 text-[17px] text-high"
        >
          {errorMessage}
        </p>
      )}

      <button
        type="button"
        onClick={handleLogout}
        disabled={isLoggingOut}
        className="flex w-full items-center justify-center gap-3 rounded-[20px] border-[3px] border-high bg-surface px-5 py-5 font-head text-[22px] font-bold text-high transition-colors hover:bg-high-tint disabled:cursor-not-allowed disabled:opacity-50"
      >
        <LogOut aria-hidden="true" className="size-6" />
        {isLoggingOut ? "ログアウト中..." : "ログアウト"}
      </button>
    </BottomSheet>
  );
}