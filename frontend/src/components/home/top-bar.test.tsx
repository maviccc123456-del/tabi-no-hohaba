import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Session } from "@/lib/api";
import { SESSION_KEY } from "@/lib/api";
import { TopBar } from "./top-bar";

const { fetcher } = vi.hoisted(() => ({
  fetcher: vi.fn(),
}));

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return { ...actual, fetcher };
});

const KEY = "font-scale";

function session(overrides: Partial<Session> = {}): Session {
  return {
    authenticated: true,
    user_id: "u_tanaka",
    display_name: "田中",
    has_profile: false,
    ...overrides,
  };
}

function renderTopBar() {
  fetcher.mockImplementation((key: string) => (key === SESSION_KEY ? session() : null));
  return render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <TopBar />
    </SWRConfig>,
  );
}

function openFontScaleModal() {
  fireEvent.click(screen.getByRole("button", { name: "文字を大きくする" }));
}

describe("TopBar - 文字サイズ・つかいかた モーダル", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("T-01: 文字サイズボタンでモーダルが開き3択が表示される", () => {
    renderTopBar();
    expect(screen.queryByRole("button", { name: "大" })).toBeNull();
    openFontScaleModal();
    expect(screen.getByRole("button", { name: "標準" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "大" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "特大" })).toBeTruthy();
  });

  it("T-02: 「大」クリックで localStorage に保存されモーダルが閉じる", () => {
    renderTopBar();
    openFontScaleModal();
    fireEvent.click(screen.getByRole("button", { name: "大" }));
    expect(localStorage.getItem(KEY)).toBe("large");
    expect(screen.queryByRole("button", { name: "特大" })).toBeNull();
  });

  it("T-03: つかいかたボタンでモーダルが開き案内文が表示される", () => {
    renderTopBar();
    fireEvent.click(screen.getByRole("button", { name: "つかいかた" }));
    expect(screen.getByText(/ルームを作り/)).toBeTruthy();
    expect(screen.getByText(/みんなに あわせた 3つの 予定/)).toBeTruthy();
    expect(screen.getByText(/休憩/)).toBeTruthy();
  });

  it("T-08: storage=xl なら「特大」が選択中として強調される", () => {
    localStorage.setItem(KEY, "xl");
    renderTopBar();
    openFontScaleModal();
    expect(
      screen.getByRole("button", { name: "特大" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect(
      screen.getByRole("button", { name: "標準" }).getAttribute("aria-pressed"),
    ).toBe("false");
  });

  it("T-10: マイページボタンにユーザー名の1文字目が表示される", async () => {
    renderTopBar();
    const button = screen.getByRole("button", { name: "マイページ" });
    await waitFor(() =>
      expect(button.textContent).toContain("田"),
    );
  });
});