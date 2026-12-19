"use client";

import { Check, CheckCircle2, ChevronLeft, Frown, Feather, Home, Map, Smile } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import type { ReviewFeeling } from "@/lib/api";
import { ApiError, submitReview } from "@/lib/api";
import { BigButton } from "@/components/ui/big-button";
import { ErrorNotice } from "@/components/ui/error-notice";
import { cn } from "@/lib/utils";

const CHOICES: {
  feeling: ReviewFeeling;
  label: string;
  icon: typeof Smile;
  acknowledged: string;
  nextPlan: string;
}[] = [
  {
    feeling: "a_bit_hard",
    label: "少し きつかった",
    icon: Frown,
    acknowledged: "少し きつかった で うけとりました。",
    nextPlan: "つぎは もう少し 短めに ご提案します。",
  },
  {
    feeling: "just_right",
    label: "ちょうど よかった",
    icon: Smile,
    acknowledged: "ちょうど よかった で うけとりました。",
    nextPlan: "つぎも この ぺースで ご提案します。",
  },
  {
    feeling: "easy",
    label: "楽だった",
    icon: Feather,
    acknowledged: "楽だった で うけとりました。",
    nextPlan: "つぎは もう少し 長めに ご提案します。",
  },
];

function errorMessage(error: unknown): string {
  return error instanceof ApiError
    ? "おくることが できませんでした。もう一度 おためしください。"
    : "つながりませんでした。電波の良い場所でお試しください。";
}

export function Review({ roomId }: { roomId: string }) {
  const router = useRouter();
  const [selection, setSelection] = useState<ReviewFeeling | null>(null);
  const [submitted, setSubmitted] = useState<ReviewFeeling | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!selection || submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await submitReview(roomId, selection);
      setSubmitted(selection);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    const choice = CHOICES.find((c) => c.feeling === submitted) ?? CHOICES[0];
    return (
      <main className="flex min-h-screen flex-col bg-ground">
        <ReviewAppBar onBack={() => router.back()} />
        <div className="mx-auto flex w-full max-w-[740px] grow flex-col items-center justify-center px-5 py-10">
          <div className="w-full rounded-[28px] border-2 border-line bg-surface p-8">
            <div className="text-center">
              <h1 className="font-head text-[26px] font-bold leading-snug text-ink sm:text-[30px]">
                ありがとうございました
              </h1>
              <p className="mt-2 text-[18px] leading-relaxed text-ink-soft">
                {choice.acknowledged}
              </p>
            </div>
            <div className="mt-8 flex flex-col items-center gap-3 rounded-[20px] bg-good-tint p-6 text-center">
              <CheckCircle2 aria-hidden="true" className="size-[52px] text-good" />
              <p className="font-head text-[23px] font-bold leading-relaxed text-ink">
                {choice.nextPlan}
              </p>
              <p className="text-[17px] leading-relaxed text-ink-soft">
                この答えは ほかの人には 見えません。
              </p>
            </div>
            <div className="mt-8">
              <BigButton
                variant="primary"
                icon={<Home aria-hidden="true" className="size-7" />}
                onClick={() => router.push("/")}
              >
                ホームへ もどる
              </BigButton>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen flex-col bg-ground">
      <ReviewAppBar onBack={() => router.back()} />
      <div className="mx-auto w-full max-w-[740px] grow px-5 pb-10 pt-8">
        <div className="text-center">
          <h1 className="font-head text-[26px] font-bold leading-snug text-ink sm:text-[30px]">
            きょうの 旅は いかがでしたか？
          </h1>
          <p className="mt-3 text-[18px] leading-relaxed text-ink-soft">
            えらぶだけで おわります。答えは ほかの人には 見えません。
          </p>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {CHOICES.map((choice) => {
            const Icon = choice.icon;
            const selected = selection === choice.feeling;
            return (
              <button
                key={choice.feeling}
                type="button"
                aria-pressed={selected}
                disabled={submitting}
                onClick={() => setSelection(choice.feeling)}
                className={cn(
                  "relative flex w-full flex-col items-center justify-center gap-3 rounded-[20px] border-[3px] px-4 py-7 text-center transition",
                  selected
                    ? "border-primary bg-primary-tint text-primary"
                    : "border-line bg-surface text-ink",
                )}
              >
                <Icon aria-hidden="true" className="size-11 text-primary" />
                <span className="font-head text-[23px] font-bold">{choice.label}</span>
                {selected && (
                  <Check
                    aria-hidden="true"
                    className="absolute right-3 top-3 size-7 text-primary"
                  />
                )}
              </button>
            );
          })}
        </div>

        <p className="mt-8 text-center text-[17px] leading-relaxed text-ink-soft">
          「評価」では ありません。つぎの ご提案を あわせるために つかいます。
        </p>

        {error && (
          <div className="mt-6">
            <ErrorNotice message={error} />
          </div>
        )}

        <div className="mt-8">
          <BigButton
            variant="primary"
            disabled={selection === null || submitting}
            onClick={submit}
          >
            {submitting ? "送っています…" : "おくる"}
          </BigButton>
        </div>

        <p className="mt-6">
          <Link
            href={`/rooms/${roomId}?view=plan`}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border-2 border-line bg-surface px-6 font-head text-[19px] font-bold text-ink transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-ink)]"
          >
            <Map aria-hidden="true" className="size-5" />
            プランを 見る
          </Link>
        </p>
      </div>
    </main>
  );
}

function ReviewAppBar({ onBack }: { onBack: () => void }) {
  return (
    <header className="border-b-2 border-line bg-surface">
      <div className="mx-auto flex w-full max-w-[740px] items-center gap-2 px-4 py-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="まえの 画面にもどる"
          className="-ml-2 inline-flex size-11 items-center justify-center rounded-full text-primary"
        >
          <ChevronLeft aria-hidden="true" className="size-7" />
        </button>
        <h2 className="flex-1 font-head text-[22px] font-bold text-ink">
          旅の ふりかえり
        </h2>
      </div>
    </header>
  );
}