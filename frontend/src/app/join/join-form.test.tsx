import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { JoinForm } from "./join-form";

const { resolveInviteByCode } = vi.hoisted(() => ({
  resolveInviteByCode: vi.fn(),
}));

const replace = vi.hoisted(() => vi.fn());

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return { ...actual, resolveInviteByCode };
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
}));

function pressDigits(digits: string) {
  for (const digit of digits) {
    fireEvent.click(screen.getByRole("button", { name: `数字${digit}` }));
  }
}

function pressKeyOnInput(key: string) {
  const input = screen.getByRole("textbox", { name: "番号入力（キーボード）" });
  fireEvent.keyDown(input, { key });
}

function displayedCode(): string {
  const boxRow = screen.getByRole("group", {
    name: "入力した6けたの番号",
  });
  return boxRow.textContent ?? "";
}

describe("JoinForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("T-04: 6桁未満では「参加する」が押せず、解決APIも呼ばれない", () => {
    render(<JoinForm />);

    const submit = screen.getByRole("button", { name: "参加する" });
    expect(submit).toBeDisabled();

    pressDigits("12345");

    fireEvent.click(screen.getByRole("button", { name: "参加する" }));
    expect(resolveInviteByCode).not.toHaveBeenCalled();
  });

  it("T-06: 5桁のままでは「参加する」が disabled のまま", () => {
    render(<JoinForm />);

    pressDigits("12345");
    expect(screen.getByRole("button", { name: "参加する" })).toBeDisabled();
  });

  it("T-08: 解決APIが404を返すと、平易な文言を出して遷移しない", async () => {
    const { ApiError } = await import("@/lib/api");
    resolveInviteByCode.mockRejectedValue(new ApiError(404, "not found"));
    render(<JoinForm />);

    pressDigits("123456");
    fireEvent.click(screen.getByRole("button", { name: "参加する" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(
      "この番号で旅が見つかりませんでした。番号をご確認ください",
    );
    expect(replace).not.toHaveBeenCalled();
  });

  it("T-05: 6桁入力後の参加で解決APIが6桁コードで呼ばれる", async () => {
    resolveInviteByCode.mockResolvedValue({ invite_token: "inv_abc" });
    render(<JoinForm />);

    pressDigits("246810");
    fireEvent.click(screen.getByRole("button", { name: "参加する" }));

    await waitFor(() => expect(resolveInviteByCode).toHaveBeenCalledWith("246810"));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/j/inv_abc"));
  });

  it("T-01: キーボード入力で数字が1桁追加され、6桁未満は参加ボタンが disabled のまま", () => {
    render(<JoinForm />);

    pressKeyOnInput("1");

    expect(displayedCode()).toBe("1");
    expect(screen.getByRole("button", { name: "参加する" })).toBeDisabled();
  });

  it("T-02: キーボード入力で複数桁が順に追加される", () => {
    render(<JoinForm />);

    ["1", "2", "3", "7"].forEach(pressKeyOnInput);

    expect(displayedCode()).toBe("1237");
  });

  it("T-03: 6桁入力後の参加で解決APIが6桁コードで呼ばれる（キーボード入力版）", async () => {
    resolveInviteByCode.mockResolvedValue({ invite_token: "inv_abc" });
    render(<JoinForm />);

    "246810".split("").forEach(pressKeyOnInput);
    fireEvent.click(screen.getByRole("button", { name: "参加する" }));

    await waitFor(() => expect(resolveInviteByCode).toHaveBeenCalledWith("246810"));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/j/inv_abc"));
  });

  it("T-04: 英字キーのキーボード入力はコードに混入しない", () => {
    render(<JoinForm />);

    pressKeyOnInput("a");
    pressKeyOnInput("1");

    expect(displayedCode()).toBe("1");
  });

  it("T-05b: 記号キーのキーボード入力はコードに混入しない", () => {
    render(<JoinForm />);

    pressKeyOnInput("!");
    pressKeyOnInput("1");

    expect(displayedCode()).toBe("1");
  });

  it("T-06: Backspace キーで1桁削除される", () => {
    render(<JoinForm />);

    "12".split("").forEach(pressKeyOnInput);
    pressKeyOnInput("Backspace");

    expect(displayedCode()).toBe("1");
  });

  it("T-07: 0桁のとき Backspace を押しても負の桁にならない", () => {
    render(<JoinForm />);

    pressKeyOnInput("Backspace");

    expect(displayedCode()).toBe("");
  });

  it("T-08: 6桁上限で追加のキー入力は無視される", () => {
    render(<JoinForm />);

    "123456".split("").forEach(pressKeyOnInput);
    pressKeyOnInput("8");

    expect(displayedCode()).toBe("123456");
  });

  it("T-09: テンキーグリッド内に「戻る」ボタンが存在しない", () => {
    render(<JoinForm />);

    const keypad = screen.getByRole("group", { name: "番号入力のテンキー" });
    expect(
      within(keypad).queryByRole("button", { name: "戻る" }),
    ).not.toBeInTheDocument();
  });

  it("T-10: 参加するの下の戻るボタンを押すとホームへ遷移する", () => {
    render(<JoinForm />);

    fireEvent.click(screen.getByRole("button", { name: "戻る" }));

    expect(replace).toHaveBeenCalledWith("/");
  });
});