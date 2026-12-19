import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Session } from "@/lib/api";
import { ConstraintForm } from "./constraint-form";

const SUCCESS_MESSAGE =
  "回答をお預かりしました。内容は誰にも表示されません。";
const ALREADY_ANSWERED_MESSAGE = "すでに回答済みです。内容は誰にも表示されません。";

const { putConstraint, fetcher } = vi.hoisted(() => ({
  putConstraint: vi.fn(),
  fetcher: vi.fn(),
}));

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return { ...actual, putConstraint, fetcher };
});

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

function session(over: Partial<Session> = {}): Session {
  return {
    authenticated: true,
    user_id: "u_tanaka",
    display_name: "田中",
    has_profile: false,
    ...over,
  };
}

function room(over: { my_answered?: boolean } = {}) {
  return {
    room_id: "123",
    answered_count: 1,
    my_answered: false,
    phase: "collecting",
    ...over,
  };
}

function renderForm() {
  return render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <ConstraintForm roomId="123" />
    </SWRConfig>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  fetcher.mockImplementation((path: string) => {
    if (path === "/auth/session") return Promise.resolve(session());
    if (path === "/rooms/123") return Promise.resolve(room());
    return Promise.resolve(undefined);
  });
  putConstraint.mockResolvedValue({
    accepted: true,
    answered_count: 1,
    message: SUCCESS_MESSAGE,
  });
});

describe("ConstraintForm", () => {
  it("T-01: has_profile=false で部位5つ・つぎへが表示され、前回と同じは出ない", () => {
    renderForm();

    expect(
      screen.getByRole("heading", {
        name: "からだの調子を おしえてください",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "目" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "かた" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "こし" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ひざ" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "あし" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "つぎへ" })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "前回と同じで回答する" }),
    ).not.toBeInTheDocument();
  });

  it("T-02: こし・ひざを選択し、歩行・階段を選んでつぎへ→正しいボディで1回送信", async () => {
    renderForm();

    fireEvent.click(screen.getByRole("button", { name: "こし" }));
    fireEvent.click(screen.getByRole("button", { name: "ひざ" }));
    fireEvent.click(screen.getByRole("button", { name: "30分ぐらい" }));
    fireEvent.click(screen.getByRole("button", { name: "手すりが要る" }));
    fireEvent.click(screen.getByRole("button", { name: "つぎへ" }));

    await waitFor(() => expect(putConstraint).toHaveBeenCalledTimes(1));
    expect(putConstraint).toHaveBeenCalledWith(
      "123",
      expect.objectContaining({
        source: "tap",
        tapped_parts: ["lower_back", "knee"],
        answers: expect.objectContaining({
          walk_limit_min: 30,
          stairs_ok: false,
        }),
        save_to_profile: true,
      }),
    );
  });

  it("T-03: 送信成功→messageとホームへもどるが出て、選択部位名は出ない", async () => {
    renderForm();

    fireEvent.click(screen.getByRole("button", { name: "こし" }));
    fireEvent.click(screen.getByRole("button", { name: "ひざ" }));
    fireEvent.click(screen.getByRole("button", { name: "つぎへ" }));

    expect(await screen.findByText(SUCCESS_MESSAGE)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "ホームへもどる" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("こし")).not.toBeInTheDocument();
    expect(screen.queryByText("ひざ")).not.toBeInTheDocument();
  });

  it("T-04: 送信が500で失敗→もう一度を含むエラー帯が出て、つぎへは再送信可能", async () => {
    const { ApiError } = await import("@/lib/api");
    putConstraint.mockRejectedValue(new ApiError(500, "boom"));
    renderForm();

    fireEvent.click(screen.getByRole("button", { name: "つぎへ" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("もう一度");
    expect(screen.getByRole("button", { name: "つぎへ" })).not.toBeDisabled();
  });

  it("T-05: ルーム取得が500でもフォームは表示され、エラー帯は出ない", async () => {
    fetcher.mockImplementation((path: string) => {
      if (path === "/auth/session") return Promise.resolve(session());
      if (path === "/rooms/123") throw new Error("boom");
      return Promise.resolve(undefined);
    });
    renderForm();

    expect(screen.getByRole("button", { name: "目" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "つぎへ" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "とばす（わからないので とばす）" }),
    ).toBeInTheDocument();
    await waitFor(() => expect(putConstraint).not.toHaveBeenCalled());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("T-06: 何も選ばずとばす→tapped_parts:[] で送信される", async () => {
    renderForm();

    fireEvent.click(
      screen.getByRole("button", { name: "とばす（わからないので とばす）" }),
    );

    await waitFor(() => expect(putConstraint).toHaveBeenCalledTimes(1));
    expect(putConstraint).toHaveBeenCalledWith(
      "123",
      expect.objectContaining({ source: "tap", tapped_parts: [] }),
    );
  });

  it("T-07: かた・あし選択後にあしを削除→カードにかたのみ表示・あしは未選択・送信はshoulder", async () => {
    renderForm();

    fireEvent.click(screen.getByRole("button", { name: "かた" }));
    fireEvent.click(screen.getByRole("button", { name: "あし" }));
    fireEvent.click(screen.getByRole("button", { name: "あしを削除" }));

    expect(screen.getByRole("button", { name: "あし" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.queryByRole("button", { name: "あしを削除" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "かたを削除" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "つぎへ" }));
    await waitFor(() => expect(putConstraint).toHaveBeenCalledTimes(1));
    expect(putConstraint).toHaveBeenCalledWith(
      "123",
      expect.objectContaining({ tapped_parts: ["shoulder"] }),
    );
  });

  it("T-08: has_profile=true で前回と同じ→use_my_profile:true のみ送信し、成功で完了表示", async () => {
    fetcher.mockImplementation((path: string) => {
      if (path === "/auth/session")
        return Promise.resolve(session({ has_profile: true }));
      if (path === "/rooms/123") return Promise.resolve(room());
      return Promise.resolve(undefined);
    });
    renderForm();

    fireEvent.click(
      await screen.findByRole("button", { name: "前回と同じで回答する" }),
    );

    await waitFor(() => expect(putConstraint).toHaveBeenCalledWith("123", { use_my_profile: true }));
    expect(await screen.findByText(SUCCESS_MESSAGE)).toBeInTheDocument();
  });

  it("T-09: 既回答（my_answered=true）→フォームを出さず「すでに回答済み」表示とホームへもどるだけ", async () => {
    fetcher.mockImplementation((path: string) => {
      if (path === "/auth/session") return Promise.resolve(session());
      if (path === "/rooms/123") return Promise.resolve(room({ my_answered: true }));
      return Promise.resolve(undefined);
    });
    renderForm();

    expect(await screen.findByText(ALREADY_ANSWERED_MESSAGE)).toBeInTheDocument();
    expect(screen.queryByText(SUCCESS_MESSAGE)).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "ホームへもどる" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "目" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "つぎへ" }),
    ).not.toBeInTheDocument();
  });

  it("T-10: 前回と同じの送信中はdisabledで、再クリックしても送信は1回だけ", async () => {
    fetcher.mockImplementation((path: string) => {
      if (path === "/auth/session")
        return Promise.resolve(session({ has_profile: true }));
      if (path === "/rooms/123") return Promise.resolve(room());
      return Promise.resolve(undefined);
    });
    putConstraint.mockReturnValue(new Promise(() => {}));
    renderForm();

    const button = await screen.findByRole("button", {
      name: "前回と同じで回答する",
    });
    fireEvent.click(button);
    fireEvent.click(button);

    await waitFor(() => expect(putConstraint).toHaveBeenCalledTimes(1));
    expect(button).toBeDisabled();
  });

  it("T-11: 完了表示に選択部位名・回答値が一切出ない", async () => {
    renderForm();

    fireEvent.click(screen.getByRole("button", { name: "こし" }));
    fireEvent.click(screen.getByRole("button", { name: "ひざ" }));
    fireEvent.click(screen.getByRole("button", { name: "30分ぐらい" }));
    fireEvent.click(screen.getByRole("button", { name: "手すりが要る" }));
    fireEvent.click(screen.getByRole("button", { name: "つぎへ" }));

    await screen.findByText(SUCCESS_MESSAGE);
    expect(screen.queryByText("こし")).not.toBeInTheDocument();
    expect(screen.queryByText("ひざ")).not.toBeInTheDocument();
    expect(screen.queryByText("30分ぐらい")).not.toBeInTheDocument();
    expect(screen.queryByText("手すりが要る")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "ホームへもどる" }),
    ).toBeInTheDocument();
  });
});