"use client";

import { Info } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import { Button } from "@/components/ui/button";
import { ApiError, resolveInviteByCode } from "@/lib/api";

const KEYPAD = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "delete", "0"];

const ERROR_MESSAGES: Record<number, string> = {
  404: "この番号で旅が見つかりませんでした。番号をご確認ください",
};

export function JoinForm() {
  const router = useRouter();
  const submittingRef = useRef(false);
  const keyInputRef = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isComplete = code.length === 6;
  const canSubmit = isComplete && !isSubmitting;

  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      typeof navigator !== "undefined" &&
      navigator.maxTouchPoints === 0
    ) {
      keyInputRef.current?.focus();
    }
  }, []);

  const isDesktop = () =>
    typeof window !== "undefined" &&
    typeof navigator !== "undefined" &&
    navigator.maxTouchPoints === 0;

  function focusKeyInput() {
    if (isDesktop()) keyInputRef.current?.focus();
  }

  function pressKey(key: string) {
    if (isSubmitting) return;
    setErrorMessage(null);
    if (key === "delete") {
      setCode((prev) => prev.slice(0, -1));
    } else {
      setCode((prev) => (prev.length >= 6 ? prev : prev + key));
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    const { key } = event;
    if (/^[0-9]$/.test(key)) {
      event.preventDefault();
      pressKey(key);
    } else if (key === "Backspace" || key === "Delete") {
      event.preventDefault();
      pressKey("delete");
    }
  }

  async function submitCode() {
    if (!canSubmit || submittingRef.current) return;

    submittingRef.current = true;
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const { invite_token } = await resolveInviteByCode(code);
      router.replace(`/j/${encodeURIComponent(invite_token)}`);
    } catch (error) {
      if (error instanceof ApiError) {
        setErrorMessage(
          ERROR_MESSAGES[error.status] ?? "少し時間をおいてお試しください",
        );
      } else {
        setErrorMessage("少し時間をおいてお試しください");
      }
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <section
      className="mx-auto w-full max-w-[600px] rounded-[24px] border border-frame bg-surface p-6 md:p-8"
      aria-labelledby="join-title"
    >
      <p
        id="join-title"
        className="mb-2 font-head text-[32px] font-bold leading-[1.4] text-ink"
      >
        旅に参加する
      </p>
      <p className="font-body text-[21px] leading-[1.6] text-ink-soft">
        届いた 6けたの 番号を おしてください。
      </p>

      <div
        className="mt-6 grid grid-cols-6 gap-2"
        role="group"
        aria-label="入力した6けたの番号"
        onClick={focusKeyInput}
        onFocus={focusKeyInput}
      >
        {Array.from({ length: 6 }, (_, index) => {
          const filled = index < code.length;
          const current = index === code.length;
          return (
            <span
              key={index}
              className={`flex h-[92px] items-center justify-center rounded-[12px] border-[3px] font-head leading-none ${filled ? "bg-primary-tint text-[40px] text-primary" : "bg-surface-2"} ${current ? "border-primary" : "border-frame"}`}
              aria-hidden="true"
            >
              {code[index] ?? ""}
            </span>
          );
        })}
      </div>

      <input
        ref={keyInputRef}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        spellCheck={false}
        aria-label="番号入力（キーボード）"
        className="sr-only"
        onKeyDown={handleKeyDown}
      />

      {errorMessage && (
        <p
          className="mt-6 rounded-[12px] border-2 border-destructive bg-destructive/10 p-4 text-[18px] font-bold leading-[1.7] text-destructive"
          role="alert"
        >
          {errorMessage}
        </p>
      )}

      <div
        className="mt-6 grid grid-cols-3 gap-3"
        role="group"
        aria-label="番号入力のテンキー"
      >
        {KEYPAD.map((key) =>
          key === "delete" ? (
            <Button
              key={key}
              type="button"
              variant="outline"
              className="h-[72px] rounded-[12px] border-[3px] border-frame bg-surface-2 px-4 text-[22px] font-bold text-ink-soft"
              aria-label="1けた消す"
              disabled={isSubmitting || code.length === 0}
              onClick={() => pressKey("delete")}
            >
              けす
            </Button>
          ) : (
            <Button
              key={key}
              type="button"
              variant="outline"
              className="h-[72px] rounded-[12px] border-[3px] border-frame bg-surface px-4 text-[32px] font-bold text-ink"
              aria-label={`数字${key}`}
              disabled={isSubmitting}
              onClick={() => pressKey(key)}
            >
              {key}
            </Button>
          ),
        )}
        <span aria-hidden="true" />
      </div>

      <p className="mt-5 flex items-center gap-2 font-body text-[19px] leading-[1.6] text-ink">
        <Info aria-hidden="true" className="size-[26px] shrink-0 text-ink-soft" />
        番号は、ご家族から届いた メール・LINE に書いてあります。
      </p>

      <div className="mt-6">
        <Button
          type="button"
          className="h-16 min-h-[64px] w-full rounded-2xl px-6 text-[22px] font-bold leading-[1.3] whitespace-normal disabled:cursor-not-allowed disabled:opacity-100"
          disabled={!canSubmit}
          onClick={submitCode}
        >
          {isSubmitting ? "確認しています…" : "参加する"}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="mt-4 h-14 min-h-[56px] w-full rounded-2xl border-[3px] border-frame bg-surface-2 px-6 text-[20px] font-bold text-ink-soft"
          aria-label="戻る"
          disabled={isSubmitting}
          onClick={() => router.replace("/")}
        >
          一覧にもどる
        </Button>
      </div>
    </section>
  );
}