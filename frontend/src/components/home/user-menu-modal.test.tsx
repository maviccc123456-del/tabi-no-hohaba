import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Session } from "@/lib/api";
import { SESSION_KEY } from "@/lib/api";
import { UserMenuModal } from "./user-menu-modal";

const { fetcher, logout } = vi.hoisted(() => ({
  fetcher: vi.fn(),
  logout: vi.fn(),
}));

const replace = vi.hoisted(() => vi.fn());

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return { ...actual, fetcher, logout };
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
}));

function session(overrides: Partial<Session> = {}): Session {
  return {
    authenticated: true,
    user_id: "u_tanaka",
    display_name: "田中",
    has_profile: false,
    ...overrides,
  };
}

function renderModal() {
  return render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <UserMenuModal open onClose={() => {}} />
    </SWRConfig>,
  );
}

describe("UserMenuModal - マイページ", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("U-01: セッションの表示名が「さん」付きで表示される", async () => {
    fetcher.mockImplementation((key: string) => (key === SESSION_KEY ? session() : null));
    renderModal();
    expect(await screen.findByText("田中さん")).toBeTruthy();
  });

  it("U-02: ログアウトボタンで POST logout → mutate → /login へ遷移する", async () => {
    fetcher.mockImplementation((key: string) => (key === SESSION_KEY ? session() : null));
    logout.mockResolvedValueOnce({ ok: true });
    renderModal();
    fireEvent.click(await screen.findByRole("button", { name: /ログアウト/ }));
    await waitFor(() => expect(logout).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
  });

  it("U-03: ログアウト失敗時は日本語のエラーを表示し /login に遷移しない", async () => {
    fetcher.mockImplementation((key: string) => (key === SESSION_KEY ? session() : null));
    logout.mockRejectedValueOnce(new Error("failed"));
    renderModal();
    fireEvent.click(await screen.findByRole("button", { name: /ログアウト/ }));
    expect(
      await screen.findByRole("alert"),
    ).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });

  it("U-04: デモ用のアカウントであることを明示し、外部サービスの連携を求めない", async () => {
    fetcher.mockImplementation((key: string) => (key === SESSION_KEY ? session() : null));
    renderModal();
    expect(await screen.findByText("デモアカウントでログイン中")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /連携する/ })).not.toBeInTheDocument();
  });
});
