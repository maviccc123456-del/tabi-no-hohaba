import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Session, UsersResponse } from "@/lib/api";
import { USERS_KEY } from "@/lib/api";
import { LoginPanel } from "./login-panel";

const { login, fetcher } = vi.hoisted(() => ({
  login: vi.fn(),
  fetcher: vi.fn(),
}));

const DEMO_USERS = [
  { user_id: "u_tanaka", display_name: "田中" },
  { user_id: "u_suzuki", display_name: "鈴木" },
  { user_id: "u_sato", display_name: "佐藤" },
];

const replace = vi.hoisted(() => vi.fn());

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return { ...actual, login, fetcher };
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
}));

function unauthenticated(): Session {
  return {
    authenticated: false,
    user_id: null,
    display_name: null,
    has_profile: false,
  };
}

function usersResponse(): UsersResponse {
  return { users: DEMO_USERS };
}

function routeFetcher(session: Session = unauthenticated()) {
  fetcher.mockImplementation((key: string) =>
    key === USERS_KEY ? usersResponse() : session,
  );
}

function renderPanel() {
  return render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <LoginPanel />
    </SWRConfig>,
  );
}

describe("LoginPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("T-01 renders both login buttons when unauthenticated", async () => {
    routeFetcher();
    renderPanel();

    expect(
      await screen.findByRole("button", { name: "デモではじめる" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "電話番号ではじめる" }),
    ).toBeInTheDocument();
  });

  it("T-02 opens the demo accounts without asking for personal details", async () => {
    routeFetcher();
    renderPanel();

    fireEvent.click(await screen.findByRole("button", { name: "デモではじめる" }));
    expect(await screen.findByRole("button", { name: "田中さん" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "鈴木さん" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "佐藤さん" })).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
  });

  it("T-03 opens the phone number sheet from the phone button", async () => {
    routeFetcher();
    renderPanel();

    fireEvent.click(
      await screen.findByRole("button", { name: "電話番号ではじめる" }),
    );

    expect(
      await screen.findByRole("button", { name: "この電話番号ではじめる" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "デモアカウントでログイン" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "田中さん" }),
    ).not.toBeInTheDocument();
  });

  it("T-03b opens the demo user sheet from the phone number sheet demo link", async () => {
    routeFetcher();
    renderPanel();

    fireEvent.click(
      await screen.findByRole("button", { name: "電話番号ではじめる" }),
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "デモアカウントでログイン" }),
    );

    expect(await screen.findByRole("button", { name: "田中さん" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "鈴木さん" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "佐藤さん" })).toBeInTheDocument();
  });

  it("T-04 logs in and navigates home on user selection", async () => {
    routeFetcher();
    login.mockResolvedValue({
      user_id: "u_suzuki",
      display_name: "鈴木",
    });
    renderPanel();

    fireEvent.click(
      await screen.findByRole("button", { name: "電話番号ではじめる" }),
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "デモアカウントでログイン" }),
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "鈴木さん" }),
    );

    await waitFor(() => expect(login).toHaveBeenCalledTimes(1));
    expect(login).toHaveBeenCalledWith("u_suzuki");
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
  });

  it("T-05 redirects to home when already authenticated", async () => {
    routeFetcher({
      authenticated: true,
      user_id: "u_tanaka",
      display_name: "田中",
      has_profile: true,
    });
    renderPanel();

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
    expect(
      screen.queryByRole("button", { name: "デモではじめる" }),
    ).not.toBeInTheDocument();
  });

  it("T-06 shows a friendly error when login fails", async () => {
    routeFetcher();
    const { ApiError } = await import("@/lib/api");
    login.mockRejectedValue(new ApiError(500, "server error"));
    renderPanel();

    fireEvent.click(
      await screen.findByRole("button", { name: "デモではじめる" }),
    );
    fireEvent.click(await screen.findByRole("button", { name: "田中さん" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("もう一度");
    expect(replace).not.toHaveBeenCalled();
  });

  it("T-07 re-enables the retry button after a login failure", async () => {
    routeFetcher();
    const { ApiError } = await import("@/lib/api");
    login.mockRejectedValue(new ApiError(500, "server error"));
    renderPanel();

    fireEvent.click(
      await screen.findByRole("button", { name: "デモではじめる" }),
    );
    fireEvent.click(await screen.findByRole("button", { name: "田中さん" }));
    await screen.findByRole("alert");

    const tanaka = await screen.findByRole("button", { name: "田中さん" });
    expect(tanaka).not.toBeDisabled();

    login.mockResolvedValue({
      user_id: "u_tanaka",
      display_name: "田中",
    });
    fireEvent.click(tanaka);

    await waitFor(() => expect(login).toHaveBeenCalledTimes(2));
  });

  it("T-08 falls back to the login UI without an alert when session fetch fails", async () => {
    fetcher.mockRejectedValue(new Error("network"));
    renderPanel();

    expect(
      await screen.findByRole("button", { name: "デモではじめる" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("T-09 shows a loading state while the session is pending", async () => {
    fetcher.mockReturnValue(new Promise<Session>(() => {}));
    renderPanel();

    expect(screen.getByText("確認中…")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "デモではじめる" }),
    ).not.toBeInTheDocument();
  });

  it("T-10 disables all demo buttons while a login request is in flight", async () => {
    routeFetcher();
    login.mockReturnValue(new Promise(() => {}));
    renderPanel();

    fireEvent.click(
      await screen.findByRole("button", { name: "デモではじめる" }),
    );
    fireEvent.click(await screen.findByRole("button", { name: "田中さん" }));

    await waitFor(() => expect(login).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("button", { name: "田中さん" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "鈴木さん" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "佐藤さん" })).toBeDisabled();
  });
});