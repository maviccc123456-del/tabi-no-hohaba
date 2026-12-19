"use client";

import Link from "next/link";

const PAGE = "min-h-dvh bg-dsurface px-4 py-8 text-dink max-[31.25rem]:p-4";
const CARD =
  "mx-auto w-full max-w-[37.5rem] rounded-dxl border border-dhairline bg-dcanvas p-8 max-[31.25rem]:p-6";
const EYEBROW = "mb-2 text-dprimary text-[18px] font-bold leading-[1.4]";
const TITLE = "text-[28px] font-bold leading-[1.4] wrap-anywhere";
const DESCRIPTION = "mt-4 text-dink-secondary text-[18px] leading-[1.7]";
const ACTIONS = "mt-6 grid gap-4";
const PRIMARY_BUTTON =
  "inline-flex min-h-16 w-full items-center justify-center whitespace-normal rounded-[1rem] px-6 py-4 text-[22px] font-bold leading-[1.3] bg-dprimary text-don-primary focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-dink";
const SECONDARY_BUTTON =
  "inline-flex min-h-16 w-full items-center justify-center whitespace-normal rounded-[1rem] border-2 border-dprimary bg-dcanvas px-6 py-4 text-[22px] font-bold leading-[1.3] text-dprimary focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-dink";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className={PAGE} lang="ja">
      <section className={CARD} aria-labelledby="invite-error-title">
        <p className={EYEBROW}>旅のお誘い</p>
        <h1 id="invite-error-title" className={TITLE}>
          招待内容を読み込めませんでした
        </h1>
        <p className={DESCRIPTION}>
          通信状況を確認して、もう一度お試しください。
        </p>
        <div className={ACTIONS}>
          <button type="button" className={PRIMARY_BUTTON} onClick={reset}>
            もう一度試す
          </button>
          <Link href="/" className={SECONDARY_BUTTON}>
            ホームへ
          </Link>
        </div>
      </section>
    </main>
  );
}