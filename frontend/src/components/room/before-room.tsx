"use client";

import { ArrowRight, Hand, HeartPulse } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import type { Purpose, RoomDetail } from "@/lib/api";
import { ApiError, confirmRoom, saveArea, savePurpose } from "@/lib/api";
import { BigButton } from "@/components/ui/big-button";
import { ErrorNotice } from "@/components/ui/error-notice";
import { cn } from "@/lib/utils";
import { AreaPicker } from "./area-picker";
import { PurposeForm } from "./purpose-form";
import { RoomHeader } from "./room-header";

function errorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 404) {
    return "この旅行のページが見つかりません。もどってください。";
  }
  if (error instanceof ApiError && error.code === "AREA_NOT_SET") {
    return "行き先を 決めてから もう一度お試しください。";
  }
  if (error instanceof ApiError) {
    return "保存できませんでした。もう一度お試しください。";
  }
  return "つながりませんでした。電波の良いところでお試しください。";
}

const FLOW_STEPS = ["やりたいことを えらぶ", "3つのプランから えらぶ", "予約して 出発"];

type BeforeRoomProps = {
  room: RoomDetail;
};

export function BeforeRoom({ room }: BeforeRoomProps) {
  const router = useRouter();
  const [draft, setDraft] = useState<Purpose>(room.purpose);
  const [area, setArea] = useState<string | null>(room.area);
  const [savingArea, setSavingArea] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [answeredHint, setAnsweredHint] = useState<string | null>(null);

  const isOrganizer = room.is_organizer;
  const isConfirmed = room.phase === "confirmed";
  // プランを選ぶと（selected 以降）目的・行き先は変更できない。回答収集（collecting）と
  // メンバー確定直後（confirmed・プラン未選択）は編集できる。
  const purposeLocked = !["collecting", "confirmed"].includes(room.phase);
  const answered = room.answered_count;
  const total = room.headcount;

  async function handleAreaSelect(code: string) {
    if (savingArea) return;
    setSavingArea(true);
    setSubmitError(null);
    try {
      const saved = await saveArea(room.room_id, code);
      setArea(saved.area);
    } catch (error: unknown) {
      setSubmitError(errorMessage(error));
    } finally {
      setSavingArea(false);
    }
  }

  async function handleNext() {
    if (submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    setAnsweredHint(null);
    try {
      // 目的・行き先は collecting / confirmed（プラン未選択）の間は編集できる。
      // 確定済み（confirmed）でも編集が反映されるよう、まず保存する。
      const saved = await savePurpose(room.room_id, draft);
      setDraft(saved);
      // 回答収集中（collecting）で回答が1件以上あるときだけ確定へ進む。
      // 0件は POST /confirm が 422 になるため。確定済み（confirmed）は再確定しない。
      if (!isConfirmed && answered >= 1) {
        await confirmRoom(room.room_id);
        router.push(`/rooms/${room.room_id}/recommend`);
      } else if (!isConfirmed) {
        // 回答がまだ無いため確定できないことを明示して、何が足りないかを伝える。
        setAnsweredHint(
          "まだ回答がありません。メンバーの方は「こたえる」から回答してください。",
        );
      } else {
        router.push(`/rooms/${room.room_id}/recommend`);
      }
    } catch (error: unknown) {
      setSubmitError(errorMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-ground pb-14">
      <RoomHeader
        roomId={room.room_id}
        title={room.title}
        date={room.date}
        headcount={room.headcount}
        isOrganizer={room.is_organizer}
        backHref="/"
        backLabel="ホームに もどる"
      />

      <div className="mx-auto flex w-full max-w-[1080px] flex-col items-start gap-6 px-5 pt-6 md:flex-row">
        {/* 左: 目的アンケート + CTA */}
        <div className="w-full flex-1">
          <section className="rounded-[28px] border-2 border-line bg-surface p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-head text-[27px] font-bold text-ink">
                この旅の目的は？
              </h2>
            </div>
            <p className="mt-2 text-[18px] leading-relaxed text-ink-soft">
              気になるものを ぜんぶ おしてください。答えは ほかの人に 見えません。
            </p>

{isConfirmed && (
              <p
                role="status"
                className="mt-3 rounded-[16px] border-2 border-line bg-ground px-4 py-3 text-[17px] font-bold text-ink"
              >
                すでに メンバーは 確定済みです。目的は プランを えらぶまで 変えられます。
              </p>
            )}

            <div className="mt-5 border-b-2 border-line pb-6">
              <AreaPicker
                area={area}
                disabled={!isOrganizer || purposeLocked || savingArea}
                onSelect={handleAreaSelect}
              />
            </div>

            <div className="mt-6">
              <PurposeForm
                purpose={draft}
                disabled={!isOrganizer || purposeLocked}
                onSubmit={setDraft}
              />
            </div>

            {isOrganizer && (
              <div className="mt-6 flex flex-col gap-2">
                {area === null && (
                  <ErrorNotice message="行き先を えらんでください。" />
                )}
                {answeredHint && <ErrorNotice message={answeredHint} />}
                {submitError && <ErrorNotice message={submitError} />}
                <BigButton
                  variant="primary"
                  icon={<ArrowRight />}
                  disabled={submitting || savingArea || area === null}
                  onClick={handleNext}
                >
                  {submitting
                    ? "保存中…"
                    : isConfirmed
                      ? "プランを見る"
                      : "えらんだ内容で プランを見る"}
                </BigButton>
                {!isConfirmed && (
                  <p className="text-center text-[17px] text-ink-soft">
                    あとから 何度でも 変えられます。
                  </p>
                )}
              </div>
            )}
          </section>
        </div>

        {/* 右: 回答状況・からだの調子・ながれ（SP では本体の下へ） */}
        <aside className="flex w-full flex-col gap-5 md:w-[400px] md:shrink-0">
          <section className="rounded-[20px] border-[3px] border-frame bg-surface-2 p-5">
            <h2 className="font-head text-[23px] font-bold text-ink">
              みんなの答え
            </h2>
            <p className="mt-2 text-[20px] leading-relaxed text-ink-soft">
              {total}人のうち {answered}人が こたえました
            </p>
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={answered}
              aria-label="回答の進みぐあい"
              className="mt-4 h-[18px] w-full overflow-hidden rounded-full bg-frame"
            >
              <div
                className="h-full rounded-full bg-[var(--color-good,#4c8f52)]"
                style={{ width: total > 0 ? `${(answered / total) * 100}%` : "0%" }}
              />
            </div>
          </section>

          <section className="rounded-[20px] border-[3px] border-primary bg-primary p-5">
            <div className="flex items-center gap-3">
              <span className="flex size-12 items-center justify-center rounded-full bg-white/15 text-primary-foreground [&_svg]:size-6">
                <HeartPulse aria-hidden="true" />
              </span>
              <h2 className="font-head text-[24px] font-bold text-primary-foreground">
                からだの調子
              </h2>
            </div>
            <p className="mt-3 text-[18px] leading-relaxed text-[#D5E3EC]">
              気になるところを タップするだけ。1分で おわります。
            </p>
            <Link href={`/rooms/${room.room_id}/constraint`}>
              <span className="mt-4 flex min-h-[56px] items-center justify-center gap-2 rounded-[20px] bg-surface px-6 py-3 font-head text-[24px] font-bold text-primary">
                <Hand aria-hidden="true" className="size-6" />
                こたえる
              </span>
            </Link>
            <p className="mt-3 text-[17px] leading-relaxed text-[#C3D6E1]">
              だれが 何と答えたかは、ほかの人には わかりません。
            </p>
          </section>

          <section className="rounded-[20px] border-[3px] border-frame bg-surface-2 p-5">
            <h2 className="font-head text-[23px] font-bold text-ink">
              これからの ながれ
            </h2>
            <ol className="mt-3 flex flex-col gap-3">
              {FLOW_STEPS.map((step, index) => (
                <li key={step} className="flex items-center gap-3">
                  <span
                    className={cn(
                      "flex size-9 shrink-0 items-center justify-center rounded-full font-head text-[19px] font-bold",
                      index === 0 ? "bg-accent text-primary-foreground" : "bg-frame text-ink-soft",
                    )}
                  >
                    {index + 1}
                  </span>
                  <span
                    className={cn(
                      "text-[20px] font-bold",
                      index === 0 ? "text-ink" : "text-ink-soft",
                    )}
                  >
                    {step}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </main>
  );
}