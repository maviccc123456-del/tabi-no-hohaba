import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api";
import { Review } from "./review";

const { submitReview } = vi.hoisted(() => ({
  submitReview: vi.fn(),
}));

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return { ...actual, submitReview };
});

const push = vi.hoisted(() => vi.fn());
const back = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, back }),
}));

function reviewResult() {
  return { accepted: true, message: "-", profile_updated: true };
}

beforeEach(() => {
  vi.clearAllMocks();
  submitReview.mockResolvedValue(reviewResult());
});

afterEach(() => {
  document.body.innerHTML = "";
});

function renderReview() {
  render(<Review roomId="123" />);
}

describe("Review (F-402)", () => {
  it("T-01: 見出しと3つの選択肢が表示される", () => {
    renderReview();
    expect(screen.getByText("きょうの 旅は いかがでしたか？")).toBeInTheDocument();
    expect(screen.getByText("ちょうど よかった")).toBeInTheDocument();
    expect(screen.getByText("少し きつかった")).toBeInTheDocument();
    expect(screen.getByText("楽だった")).toBeInTheDocument();
  });

  it("T-02: 選択肢が未選択なら送信ボタン「おくる」は disabled になる", () => {
    renderReview();
    expect(screen.getByRole("button", { name: "おくる" })).toBeDisabled();
  });

  it("T-03: 「少し きつかった」を選んで送信すると、短めの文言を導いて完了画面へ遷移する", async () => {
    renderReview();
    fireEvent.click(screen.getByText("少し きつかった"));
    fireEvent.click(screen.getByRole("button", { name: "おくる" }));

    expect(submitReview).toHaveBeenCalledWith("123", "a_bit_hard");
    expect(await screen.findByText("ありがとうございました")).toBeInTheDocument();
    expect(
      screen.getByText("つぎは もう少し 短めに ご提案します。"),
    ).toBeInTheDocument();
  });

  it("T-04: 「楽だった」で送信すると、長めの文言を導く", async () => {
    renderReview();
    fireEvent.click(screen.getByText("楽だった"));
    fireEvent.click(screen.getByRole("button", { name: "おくる" }));

    expect(submitReview).toHaveBeenCalledWith("123", "easy");
    expect(await screen.findByText("ありがとうございました")).toBeInTheDocument();
    expect(
      screen.getByText("つぎは もう少し 長めに ご提案します。"),
    ).toBeInTheDocument();
  });

  it("T-05: 選択肢が未選択のまま送信ボタンを押しても submitReview は呼ばれない", () => {
    renderReview();
    const submit = screen.getByRole("button", { name: "おくる" });
    fireEvent.click(submit);
    expect(submitReview).not.toHaveBeenCalled();
  });

  it("T-06: ApiError(500) ならエラー文言を出し、回答完了画面に遷移しない", async () => {
    submitReview.mockRejectedValue(new ApiError(500, "boom"));
    renderReview();
    fireEvent.click(screen.getByText("少し きつかった"));
    fireEvent.click(screen.getByRole("button", { name: "おくる" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "おくることが できませんでした。もう一度 おためしください。",
    );
    expect(screen.queryByText("ありがとうございました")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "おくる" })).toBeEnabled();
  });

  it("T-07: 通信断（TypeError）ならつながりませんの文言を出す", async () => {
    submitReview.mockRejectedValue(new TypeError("network"));
    renderReview();
    fireEvent.click(screen.getByText("楽だった"));
    fireEvent.click(screen.getByRole("button", { name: "おくる" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "つながりませんでした。電波の良い場所でお試しください。",
    );
  });

  it("T-08b: App Bar の「まえの 画面にもどる」で router.back() を呼ぶ（存在しない /rooms へ飛ばさない）", () => {
    renderReview();
    fireEvent.click(screen.getByRole("button", { name: "まえの 画面にもどる" }));
    expect(back).toHaveBeenCalledTimes(1);
    expect(push).not.toHaveBeenCalled();
  });

  it("T-08: 回答完了画面で「ホームへ もどる」を押すと / へ遷移する", async () => {
    renderReview();
    fireEvent.click(screen.getByText("ちょうど よかった"));
    fireEvent.click(screen.getByRole("button", { name: "おくる" }));

    fireEvent.click(await screen.findByRole("button", { name: "ホームへ もどる" }));
    expect(push).toHaveBeenCalledWith("/");
  });

  it("T-09: 回答完了画面に「見えません」の説明があって、個人名・「さん」が出ない", async () => {
    renderReview();
    fireEvent.click(screen.getByText("少し きつかった"));
    fireEvent.click(screen.getByRole("button", { name: "おくる" }));

    const completed = await screen.findByText("ありがとうございました");
    const root = within(completed.closest("main") ?? document.body);
    expect(root.getByText(/ほかの人には 見えません/)).toBeInTheDocument();
  });

  it("T-10: 「ちょうど よかった」で送信すると、このペースの文言を導く", async () => {
    renderReview();
    fireEvent.click(screen.getByText("ちょうど よかった"));
    fireEvent.click(screen.getByRole("button", { name: "おくる" }));

    expect(submitReview).toHaveBeenCalledWith("123", "just_right");
    expect(await screen.findByText("ありがとうございました")).toBeInTheDocument();
    expect(
      screen.getByText("つぎも この ぺースで ご提案します。"),
    ).toBeInTheDocument();
  });

  it("T-11: どの画面にも個人名・「さん」が表示されない", async () => {
    const { container } = render(<Review roomId="123" />);
    expect(container.textContent).not.toMatch(/さん/);
    expect(container.textContent).not.toMatch(/だれが/);

    fireEvent.click(screen.getByText("少し きつかった"));
    fireEvent.click(screen.getByRole("button", { name: "おくる" }));
    await screen.findByText("ありがとうございました");

    expect(container.textContent).not.toMatch(/さん/);
    expect(container.textContent).toMatch(/ほかの人には 見えません/);
  });
});