import { render, screen } from "@testing-library/react";
import { SWRConfig } from "swr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { RoomDetail } from "@/lib/api";
import { RoomPlanPage } from "./room-page";

const { fetcher } = vi.hoisted(() => ({ fetcher: vi.fn() }));

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return { ...actual, fetcher };
});

vi.mock("@/components/room/before-room", () => ({
  BeforeRoom: ({ room }: { room: RoomDetail }) => (
    <div data-testid="decided-before">決定前: {room.title}</div>
  ),
}));

vi.mock("@/components/room/confirmed-plan", () => ({
  ConfirmedPlan: ({ roomId }: { roomId: string }) => (
    <div data-testid="decided-after">決定後: {roomId}</div>
  ),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

function room(over: Partial<RoomDetail>): RoomDetail {
  return {
    room_id: "rm_1",
    title: "秋の熱海 family旅",
    date: "2026-11-18",
    area: "atami",
    area_name: "atami",
    headcount: 4,
    joined_count: 4,
    answered_count: 3,
    is_organizer: true,
    my_answered: true,
    plans_ready: false,
    selected_plan_id: null,
    phase: "collecting",
    purpose: { places: [], activities: [], foods: [] },
    invite_code: null,
    invite_url: null,
    ...over,
  };
}

function renderPage() {
  return render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <RoomPlanPage roomId="rm_1" />
    </SWRConfig>,
  );
}

beforeEach(() => {
  fetcher.mockReset();
});

afterEach(() => {
  document.body.innerHTML = "";
});

describe("RoomPlanPage phase 分岐", () => {
  it("F-04: phase == selected のルームは決定後コンポーネントが表示される", async () => {
    fetcher.mockResolvedValue(
      room({ phase: "selected", selected_plan_id: "p_std" }),
    );
    renderPage();

    expect(await screen.findByTestId("decided-after")).toBeInTheDocument();
    expect(screen.queryByTestId("decided-before")).not.toBeInTheDocument();
  });

  it("F-05: phase == collecting のルームは決定前コンポーネントが表示される", async () => {
    fetcher.mockResolvedValue(room({ phase: "collecting" }));
    renderPage();

    expect(await screen.findByTestId("decided-before")).toBeInTheDocument();
    expect(screen.queryByTestId("decided-after")).not.toBeInTheDocument();
  });
});