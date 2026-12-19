const PAGE = "min-h-dvh bg-dsurface px-4 py-8 text-dink max-[31.25rem]:p-4";
const CARD =
  "mx-auto w-full max-w-[37.5rem] rounded-dxl border border-dhairline bg-dcanvas p-8 max-[31.25rem]:p-6";
const EYEBROW = "mb-2 text-dprimary text-[18px] font-bold leading-[1.4]";
const TITLE = "text-[28px] font-bold leading-[1.4] wrap-anywhere";
const DESCRIPTION = "mt-4 text-dink-secondary text-[18px] leading-[1.7]";

export default function Loading() {
  return (
    <main className={PAGE} lang="ja">
      <section className={CARD} aria-live="polite" aria-busy="true">
        <p className={EYEBROW}>旅のお誘い</p>
        <h1 className={TITLE}>招待内容を確認しています…</h1>
        <p className={DESCRIPTION}>少しだけお待ちください。</p>
      </section>
    </main>
  );
}