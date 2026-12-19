"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import useSWR from "swr";

import type { RoomDetail, RoomPhase } from "@/lib/api";
import { ApiError, fetcher } from "@/lib/api";
import { ErrorNotice } from "@/components/ui/error-notice";
import { BeforeRoom } from "@/components/room/before-room";
import { ConfirmedPlan } from "@/components/room/confirmed-plan";

/** 決定前の画面を表示する phase。それ以外（selected〜traveling）は決定後へ。 */
const BEFORE_PHASES: RoomPhase[] = ["collecting", "confirmed", "planning"];
/** 旅後の phase。開いたら振り返り（FB）画面へ案内する。 */
const DONE_PHASES: RoomPhase[] = ["done"];

function roomMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 404) {
    return "この旅行のページが見つかりません。もどってください。";
  }
  if (error instanceof ApiError) {
    return "かくにんできませんでした。画面を更新してください。";
  }
  return "つながりませんでした。電波の良いところでお試しください。";
}

export function RoomPlanPage({ roomId }: { roomId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const roomKey = `/rooms/${roomId}`;
  const { data: room, error, isLoading } = useSWR<RoomDetail>(
    roomKey,
    fetcher,
    { shouldRetryOnError: false },
  );

  useEffect(() => {
    if (
      room &&
      DONE_PHASES.includes(room.phase) &&
      searchParams.get("view") !== "plan"
    ) {
      router.replace(`/rooms/${roomId}/review`);
    }
  }, [room, roomId, router, searchParams]);

  if (isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-ground">
        <p className="font-head text-[23px] font-bold text-primary">確認中…</p>
      </main>
    );
  }

  if (error) {
    return (
      <main className="min-h-screen bg-ground">
        <div className="mx-auto flex w-full max-w-[600px] flex-col gap-4 px-5 py-12">
          <ErrorNotice message={roomMessage(error)} />
          <PageHomeLink />
        </div>
      </main>
    );
  }

  if (!room) {
    return null;
  }

  if (DONE_PHASES.includes(room.phase) && searchParams.get("view") !== "plan") {
    return null;
  }

  if (BEFORE_PHASES.includes(room.phase)) {
    return <BeforeRoom room={room} />;
  }
  return <ConfirmedPlan roomId={roomId} />;
}

function PageHomeLink() {
  return (
    <Link
      href="/"
      className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border-[3px] border-primary bg-surface px-6 font-head text-[20px] font-bold text-primary transition-colors hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
    >
      ホームに もどる
    </Link>
  );
}