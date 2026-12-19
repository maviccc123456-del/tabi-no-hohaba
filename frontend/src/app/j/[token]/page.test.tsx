import type { ReactElement } from "react";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import InvitePage from "./page";

type InvitePageProps = {
  params: Promise<{ token: string }>;
};

const apiFetch = vi.hoisted(() => vi.fn());

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return { ...actual, apiFetch };
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
}));

type Invite = {
  room_id: string;
  date: string;
  area_name: string | null;
  organizer_display_name: string;
  headcount: number;
  valid: boolean;
  requires_login: boolean;
};

function invite(overrides: Partial<Invite> = {}): Invite {
  return {
    room_id: "r_1",
    date: "2026-09-24",
    area_name: null,
    organizer_display_name: "佐藤",
    headcount: 2,
    valid: true,
    requires_login: false,
    ...overrides,
  };
}

async function renderPage() {
  const props: InvitePageProps = { params: Promise.resolve({ token: "tok" }) };
  const element = (await InvitePage(props)) as ReactElement;
  return render(element);
}

describe("InvitePage /j/[token]", () => {
  beforeEach(() => {
    apiFetch.mockReset();
  });

  it("S-503 T-11: area_name=null かつ valid=true でカードを表示し期限切れを出さない", async () => {
    apiFetch.mockResolvedValue(invite({ area_name: null }));

    await renderPage();

    expect(
      await screen.findByRole("heading", { name: "旅に誘われています" }),
    ).toBeInTheDocument();
    expect(screen.getByText("未定")).toBeInTheDocument();
    expect(
      screen.queryByText("このご招待は期限が過ぎています"),
    ).not.toBeInTheDocument();
  });

  it("S-503: area_name 設定済み（valid=true）は従来どおり表記", async () => {
    apiFetch.mockResolvedValue(invite({ area_name: "箱根" }));

    await renderPage();

    expect(
      await screen.findByRole("heading", {
        name: "箱根への旅に誘われています",
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("このご招待は期限が過ぎています"),
    ).not.toBeInTheDocument();
  });

  it("S-503: valid=false は従来どおり期限切れ表示", async () => {
    apiFetch.mockResolvedValue(invite({ valid: false }));

    await renderPage();

    expect(
      await screen.findByRole("heading", {
        name: "このご招待は期限が過ぎています",
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "旅に誘われています" }),
    ).not.toBeInTheDocument();
  });
});