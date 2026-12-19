"use client";

import { use, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import useSWR from "swr";

import type { RoomDetail, RoomPhase } from "@/lib/api";
import { ApiError, fetcher } from "@/lib/api";
import { ErrorNotice } from "@/components/ui/error-notice";
import { BeforeRoom } from "@/components/room/before-room";

/** 決定後の phase。決定前ページ(before)への直アクセス時は /rooms/{id} へ案内する。 */
const AFTER_PHASES: RoomPhase[] = ["selected", "traveling", "done"];

function roomMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 404) {
    return "この旅行のページが見つかりません。もどってください。";
  }
  if (error instanceof ApiError) {
    return "かくにんできませんでした。画面を更新してください。";
  }
  return "つながりませんでした。電波の良いところでお試しください。";
}

export default function RoomBeforePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const roomKey = `/rooms/${id}`;
  const { data, error, isLoading } = useSWR<RoomDetail>(roomKey, fetcher, {
    shouldRetryOnError: false,
  });

  useEffect(() => {
    if (data && AFTER_PHASES.includes(data.phase)) {
      router.replace(`/rooms/${id}`);
    }
  }, [data, id, router]);

  if (isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-ground">
        <p className="text-xl font-bold text-primary">確認中…</p>
      </main>
    );
  }

  if (error) {
    return (
      <main className="min-h-screen bg-ground">
        <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-12">
          <ErrorNotice message={roomMessage(error)} />
          <HomeLink />
        </div>
      </main>
    );
  }

  if (!data || AFTER_PHASES.includes(data.phase)) {
    return null;
  }

  return <BeforeRoom room={data} />;
}

function HomeLink() {
  return (
    <Link
      href="/"
      className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border-[3px] border-primary bg-surface px-6 font-head text-[20px] font-bold text-primary transition-colors hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
    >
      ホームに もどる
    </Link>
  );
}