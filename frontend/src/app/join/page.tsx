import type { Metadata } from "next";

import { JoinForm } from "./join-form";

export const metadata: Metadata = {
  title: "旅に参加する | たびのほはば",
  robots: { index: false, follow: false },
};

export default function JoinPage() {
  return (
    <main className="flex min-h-screen flex-col bg-ground px-4 py-8" lang="ja">
      <JoinForm />
    </main>
  );
}