"use client";

import { Minus, Plus } from "lucide-react";
import { useState } from "react";

import { BigButton } from "@/components/ui/big-button";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { ErrorNotice } from "@/components/ui/error-notice";
import { createRoom, ApiError, type Room } from "@/lib/api";
import { saveRoom, saveRoomInvite, type RoomSummary } from "@/lib/rooms";

import { DateField } from "./date-field";

const TITLE_SUGGESTIONS = ["家族旅行", "母のおいわい", "同窓会"] as const;

// モックデータが無い間のフォールバック値。backend/data にモックができたら差し替える。
const DEFAULT_BUDGET = 10000;
const DEFAULT_NIGHTS = 1;

const MIN_HEADCOUNT = 2;
const MAX_HEADCOUNT = 8;

type RoomCreateModalProps = {
  open: boolean;
  onClose: () => void;
  onCreated: (room: Room) => void;
};

export function RoomCreateModal({
  open,
  onClose,
  onCreated,
}: RoomCreateModalProps) {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [headcount, setHeadcount] = useState(4);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canSubmit = !submitting && date.length > 0;

  const reset = () => {
    setTitle("");
    setDate("");
    setHeadcount(4);
    setSubmitting(false);
    setErrorMessage(null);
  };

  const handleClose = () => {
    if (submitting) {
      return;
    }
    reset();
    onClose();
  };

  const handleSubmit = () => {
    if (!canSubmit) {
      return;
    }
    setSubmitting(true);
    setErrorMessage(null);
    createRoom({
      title: title.length > 0 ? title : null,
      date,
      headcount,
      budget_per_person: DEFAULT_BUDGET,
      activity: "onsen",
      nights: DEFAULT_NIGHTS,
    })
      .then((room) => {
        const summary: RoomSummary = {
          room_id: room.room_id,
          title: title.length > 0 ? title : "新しい旅",
          date,
          area_name: null,
          headcount,
          joined_count: 1,
          phase: "collecting",
        };
        saveRoom(summary);
        saveRoomInvite(room.room_id, room.invite_url);
        reset();
        onCreated(room);
      })
      .catch((error: unknown) => {
        setErrorMessage(
          error instanceof ApiError
            ? "作成できませんでした。入力内容をご確認ください。"
            : "つながりませんでした。電波の良い場所でお試しください。",
        );
        setSubmitting(false);
      });
  };

  return (
    <BottomSheet
      open={open}
      onClose={handleClose}
      title="旅をつくる"
      lead="3つ答えるだけ。あとから変えられます。"
      variant="compact"
    >
      {errorMessage && <ErrorNotice message={errorMessage} />}

      <div className="flex flex-col gap-3">
        {/* ① 旅の名前 */}
        <div className="flex flex-col gap-3">
          <label
            htmlFor="room-title"
            className="font-head text-[23px] font-bold text-ink"
          >
            ① 旅の名前
          </label>
          <input
            id="room-title"
            type="text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="例）秋の熱海 家族旅"
            className="min-h-14 rounded-[14px] border-[3px] border-frame bg-surface-2 px-4 py-3 text-[23px] text-ink placeholder:text-ink-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring,#1b1a18)]"
          />
          <div className="flex flex-wrap gap-2" role="group" aria-label="旅の名前の候補">
            {TITLE_SUGGESTIONS.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => setTitle(suggestion)}
                className="rounded-full bg-primary-tint px-[16px] py-[8px] text-[17px] font-bold text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring,#1b1a18)]"
              >
                {suggestion}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
        {/* ② だいたいの 日にち */}
        <DateField label="② だいたいの 日にち" value={date} onChange={setDate} />

        {/* ③ 人数 */}
        <div className="flex min-w-0 flex-col gap-3">
          <span className="font-head text-[23px] font-bold text-ink">
            ③ 人数
          </span>
          <div className="flex items-center justify-between gap-1" aria-label="人数">
            <button
              type="button"
              onClick={() => setHeadcount((n) => Math.max(MIN_HEADCOUNT, n - 1))}
              disabled={headcount <= MIN_HEADCOUNT}
              aria-label="人数を減らす"
              className="flex size-11 shrink-0 items-center justify-center rounded-full border-[3px] border-primary bg-surface text-primary disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Minus aria-hidden="true" className="size-6" />
            </button>
            <span className="min-w-0 flex-1 text-center font-head text-[24px] font-bold text-ink">
              {headcount}人
            </span>
            <button
              type="button"
              onClick={() => setHeadcount((n) => Math.min(MAX_HEADCOUNT, n + 1))}
              disabled={headcount >= MAX_HEADCOUNT}
              aria-label="人数を増やす"
              className="flex size-11 shrink-0 items-center justify-center rounded-full border-[3px] border-primary bg-surface text-primary disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Plus aria-hidden="true" className="size-6" />
            </button>
          </div>
        </div>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <BigButton variant="primary" onClick={handleSubmit} disabled={!canSubmit}>
          {submitting ? "作成中…" : "この内容でつくる"}
        </BigButton>
      </div>
    </BottomSheet>
  );
}