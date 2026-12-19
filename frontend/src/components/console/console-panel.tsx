"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  addMockSteps,
  advanceMockClock,
  resetMock,
  type MockClockResult,
  type MockEventType,
  type MockStepsResult,
} from "@/lib/api";

function EventsDisplay({ events }: { events: MockEventType[] }) {
  if (!events || events.length === 0) return null;
  return (
    <ul className="space-y-1">
      {events.map((event, i) => (
        <li key={i} className="rounded bg-muted px-3 py-1.5 font-mono text-xs">
          {event}
        </li>
      ))}
    </ul>
  );
}

function FieldLabel({
  htmlFor,
  children,
}: {
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-sm font-medium">
      {children}
    </label>
  );
}

function PanelSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-4 rounded-xl border p-4">
      <h2 className="text-base font-bold">{title}</h2>
      {children}
    </section>
  );
}

export function ConsolePanel() {
  const [roomId, setRoomId] = useState("");
  const [addSteps, setAddSteps] = useState("1000");
  const [memberIndex, setMemberIndex] = useState(""); // 空 = 全員
  const [advanceMin, setAdvanceMin] = useState("90");

  const [stepsResult, setStepsResult] = useState<MockStepsResult | null>(null);
  const [clockResult, setClockResult] = useState<MockClockResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<unknown>) {
    setError(null);
    setBusy(true);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "操作に失敗しました");
    } finally {
      setBusy(false);
    }
  }

  function submitSteps(e: FormEvent) {
    e.preventDefault();
    void run(async () => {
      const member =
        memberIndex.trim() === "" ? null : Number(memberIndex);
      const res = await addMockSteps({
        room_id: roomId,
        add_steps: Number(addSteps),
        member_index: member,
      });
      setStepsResult(res);
    });
  }

  function submitClock(e: FormEvent) {
    e.preventDefault();
    void run(async () => {
      const res = await advanceMockClock({
        room_id: roomId,
        advance_min: Number(advanceMin),
      });
      setClockResult(res);
    });
  }

  function submitReset() {
    if (!window.confirm("デモデータを初期状態に戻します。よろしいですか？")) {
      return;
    }
    void run(async () => {
      await resetMock();
      setStepsResult(null);
      setClockResult(null);
    });
  }

  return (
    <div className="mx-auto w-full max-w-xl space-y-6">
      <div>
        <FieldLabel htmlFor="room-id">ルームID</FieldLabel>
        <input
          id="room-id"
          className="w-full rounded-lg border bg-background px-3 py-2"
          value={roomId}
          placeholder="例: rm_1"
          onChange={(e) => setRoomId(e.target.value)}
        />
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </div>
      )}

      <PanelSection title="歩数注入">
        <form onSubmit={submitSteps} className="space-y-4">
          <div className="grid grid-cols-[120px_1fr] items-center gap-x-3 gap-y-4">
            <FieldLabel htmlFor="add-steps">加算歩数</FieldLabel>
            <input
              id="add-steps"
              type="number"
              min={1}
              className="w-full rounded-lg border bg-background px-3 py-2"
              value={addSteps}
              onChange={(e) => setAddSteps(e.target.value)}
            />

            <FieldLabel htmlFor="member-index">対象メンバー</FieldLabel>
            <input
              id="member-index"
              type="number"
              min={0}
              placeholder="空=全員"
              className="w-full rounded-lg border bg-background px-3 py-2"
              value={memberIndex}
              onChange={(e) => setMemberIndex(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={busy || roomId === ""}>
            歩数を加算
          </Button>
          {stepsResult && (
            <div className="space-y-1 text-xs text-muted-foreground">
              <div>歩数: {stepsResult.cumulative_steps.join(", ") || "—"}</div>
              <EventsDisplay events={stepsResult.triggered_events} />
            </div>
          )}
        </form>
      </PanelSection>

      <PanelSection title="時刻送り">
        <form onSubmit={submitClock} className="space-y-4">
          <div className="grid grid-cols-[120px_1fr] items-center gap-x-3 gap-y-4">
            <FieldLabel htmlFor="advance-min">進める分数</FieldLabel>
            <input
              id="advance-min"
              type="number"
              min={1}
              className="w-full rounded-lg border bg-background px-3 py-2"
              value={advanceMin}
              onChange={(e) => setAdvanceMin(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={busy || roomId === ""}>
            時刻を進める
          </Button>
          {clockResult && (
            <div className="space-y-1 text-xs text-muted-foreground">
              <div>server_time: {clockResult.server_time || "—"}</div>
              <EventsDisplay events={clockResult.triggered_events} />
            </div>
          )}
        </form>
      </PanelSection>

      <PanelSection title="リセット">
        <Button variant="destructive" disabled={busy} onClick={submitReset}>
          デモデータをリセット
        </Button>
      </PanelSection>
    </div>
  );
}