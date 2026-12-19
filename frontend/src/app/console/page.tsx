"use client";

import { ConsolePanel } from "@/components/console/console-panel";

export default function ConsolePage() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <h1 className="mb-2 text-xl font-bold">操作卓（デモ用）</h1>
      <p className="mb-6 text-sm text-muted-foreground">
        審査員には見せない画面です。歩数・時刻を注入して当日モードをデモします。
      </p>
      <ConsolePanel />
    </main>
  );
}