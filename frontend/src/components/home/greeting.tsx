"use client";

import useSWR from "swr";

import type { Session } from "@/lib/api";
import { SESSION_KEY, fetcher } from "@/lib/api";

export function Greeting() {
  const { data } = useSWR<Session>(SESSION_KEY, fetcher);
  const displayName = data?.display_name;
  return (
    <section aria-label="挨拶">
      <h1 className="text-[28px] font-bold leading-[1.4] text-dink md:text-[32px]">
        こんにちは、{displayName ? `${displayName}さん` : "〇〇さん"}
      </h1>
      <p className="mt-2 text-[18px] font-normal leading-[1.7] text-dink-muted">
        やることは2つだけ。旅をつくるか、さそわれた旅に参加するか。
      </p>
    </section>
  );
}