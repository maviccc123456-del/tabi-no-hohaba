import { render, screen } from "@testing-library/react";
import { SWRConfig } from "swr";
import { beforeEach, describe, expect, it, vi } from "vitest";

import Home from "./page";
import type { RoomSummary } from "@/lib/api";

function renderHome() {
  return render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <Home />
    </SWRConfig>,
  );
}

const rooms: RoomSummary[] = [
  {
    room_id: "r1",
    title: "秋の熱海 family旅",
    date: "2026-11-18",
    area_name: "熱海",
    headcount: 4,
    joined_count: 4,
    phase: "collecting",
  },
  {
    room_id: "r2",
    title: "箱根 母の傘寿おいわい",
    date: "2026-12-05",
    area_name: "箱根",
    headcount: 6,
    joined_count: 6,
    phase: "planning",
  },
];

function mockFetchRooms(payload: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => payload,
    }),
  );
}

function mockFetchFail(status: number) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: false,
      status,
      json: async () => ({}),
    }),
  );
}

function mockFetchByUrl(handlers: Record<string, unknown>) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);
      const body = Object.entries(handlers).find(([key]) => url.includes(key))?.[1];
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => body,
      });
    }),
  );
}

describe("Home", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("T-01: GET /rooms がルーム2件を返すと、タイトルが2件とも表示される", async () => {
    mockFetchRooms({ rooms });
    renderHome();

    expect(await screen.findByText("秋の熱海 family旅")).toBeInTheDocument();
    expect(screen.getByText("箱根 母の傘寿おいわい")).toBeInTheDocument();
  });

  it("T-02: GET /rooms が0件を返すと、Empty Slotとボタンが表示される", async () => {
    mockFetchRooms({ rooms: [] });
    renderHome();

    expect(await screen.findByText("ここに新しい旅がならびます")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "旅をつくる" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "旅に参加する" })).toBeInTheDocument();
  });

  it("T-03: 「旅をつくる」は /rooms/new へのリンク", async () => {
    mockFetchRooms({ rooms });
    renderHome();

    const link = await screen.findByRole("link", { name: "旅をつくる" });
    expect(link).toHaveAttribute("href", "/rooms/new");
  });

  it("T-04: 「旅に参加する」は /join へのリンク", async () => {
    mockFetchRooms({ rooms });
    renderHome();

    const link = await screen.findByRole("link", { name: "旅に参加する" });
    expect(link).toHaveAttribute("href", "/join");
  });

  it("T-05: GET /rooms が500を返すと、localStorageのルームにフォールバックして表示する", async () => {
    localStorage.setItem(
      "tabi-no-hohaba.rooms",
      JSON.stringify([{ ...rooms[0] }]),
    );
    mockFetchFail(500);
    renderHome();

    expect(await screen.findByText("秋の熱海 family旅")).toBeInTheDocument();
  });

  it("T-06: GET /rooms が500を返しlocalStorageも空ならEmpty Slotを表示する", async () => {
    mockFetchFail(500);
    renderHome();

    expect(await screen.findByText("ここに新しい旅がならびます")).toBeInTheDocument();
  });

  it("T-10: 挨拶はユーザー未接続でもプレースホルダ名で表示される", async () => {
    mockFetchFail(401);
    renderHome();

    await screen.findByText("ここに新しい旅がならびます");
    expect(screen.getByText(/こんにちは、〇〇さん/)).toBeInTheDocument();
  });

  it("T-11: /auth/session が表示名を返すと、挨拶にその名前が表示される", async () => {
    mockFetchByUrl({
      "/auth/session": {
        authenticated: true,
        user_id: "u_tanaka",
        display_name: "田中",
        has_profile: false,
      },
      "/rooms": { rooms: [] },
    });
    renderHome();

    expect(await screen.findByText("こんにちは、田中さん")).toBeInTheDocument();
    expect(screen.queryByText("こんにちは、田中さんさん")).not.toBeInTheDocument();
  });
});