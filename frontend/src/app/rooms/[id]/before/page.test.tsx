import { act, render, screen, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { RoomDetail } from "@/lib/api";
import RoomBeforePage from "./page";

const { fetcher } = vi.hoisted(() => ({ fetcher: vi.fn() }));
const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));

vi.mock("next/navigation", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/navigation")>();
  return { ...actual, useRouter: () => ({ replace }) };
});

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return { ...actual, fetcher };
});

vi.mock("@/components/room/before-room", () => ({
  BeforeRoom: ({ room }: { room: RoomDetail }) => (
    <div data-testid="before-room">決定前: {room.title}</div>
  ),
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

async function renderPage() {
  await act(async () => {
    render(
      <SWRConfig value={{ provider: () => new Map() }}>
        <RoomBeforePage params={Promise.resolve({ id: "rm_1" })} />
      </SWRConfig>,
    );
  });
}

beforeEach(() => {
  fetcher.mockReset();
  replace.mockReset();
});

afterEach(() => {
  document.body.innerHTML = "";
});

describe("RoomBeforePage 決定前ガード", () => {
  it("ROOM-BEFORE-01: phase == collecting なら決定前コンポーネントを表示し、遷移しない", async () => {
    fetcher.mockResolvedValue(room({ phase: "collecting" }));
    await renderPage();

    expect(await screen.findByTestId("before-room")).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it("ROOM-BEFORE-02: phase == selected なら /rooms/{id} へ遷移し、決定前は表示しない", async () => {
    fetcher.mockResolvedValue(
      room({ phase: "selected", selected_plan_id: "p_std" }),
    );
    await renderPage();

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/rooms/rm_1"));
    expect(screen.queryByTestId("before-room")).not.toBeInTheDocument();
  });

  it("ROOM-BEFORE-03: phase == done なら /rooms/{id} へ遷移する", async () => {
    fetcher.mockResolvedValue(room({ phase: "done" }));
    await renderPage();

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/rooms/rm_1"));
  });
});