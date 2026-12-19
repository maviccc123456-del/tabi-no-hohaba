import type { Metadata } from "next";
import Link from "next/link";

import { ApiError, apiFetch } from "@/lib/api";

import { InviteAcceptCard } from "./invite-accept-card";

export const metadata: Metadata = {
  title: "旅のお誘い | たびのほはば",
  robots: { index: false, follow: false },
};

type InviteSummary = {
  room_id: string;
  date: string;
  area_name: string | null;
  organizer_display_name: string;
  headcount: number;
  valid: boolean;
  requires_login: boolean;
};

type PageProps = {
  params: Promise<{ token: string }>;
};

// 招待画面の外枠。invite.module.css の `.page/.card/.eyebrow/.title/.description` を
// Tailwind + frontend/DESIGN.md トークン（d- 接頭辞）で再現する。
const PAGE = "min-h-dvh bg-dsurface px-4 py-8 text-dink max-[31.25rem]:p-4";
const CARD =
  "mx-auto w-full max-w-[37.5rem] rounded-dxl border border-dhairline bg-dcanvas p-8 max-[31.25rem]:p-6";
const EYEBROW = "mb-2 text-dprimary text-[18px] font-bold leading-[1.4]";
const TITLE = "text-[28px] font-bold leading-[1.4] wrap-anywhere";
const DESCRIPTION = "mt-4 text-dink-secondary text-[18px] leading-[1.7]";
const ACTIONS = "mt-6 grid gap-4";
const SECONDARY_BUTTON =
  "inline-flex min-h-16 w-full items-center justify-center whitespace-normal rounded-[1rem] border-2 border-dprimary bg-dcanvas px-6 py-4 text-[22px] font-bold leading-[1.3] text-dprimary focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-dink";

function isInviteSummary(value: unknown): value is InviteSummary {
  if (typeof value !== "object" || value === null) return false;

  const invite = value as Record<string, unknown>;
  return (
    typeof invite.room_id === "string" &&
    typeof invite.date === "string" &&
    (typeof invite.area_name === "string" || invite.area_name === null) &&
    typeof invite.organizer_display_name === "string" &&
    typeof invite.headcount === "number" &&
    Number.isInteger(invite.headcount) &&
    invite.headcount > 0 &&
    typeof invite.valid === "boolean" &&
    typeof invite.requires_login === "boolean"
  );
}

function formatDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;

  const [, year, month, day] = match;
  return `${Number(year)}年${Number(month)}月${Number(day)}日`;
}

export default async function InvitePage({ params }: PageProps) {
  const { token } = await params;
  let invite: InviteSummary | null = null;

  try {
    const response = await apiFetch<unknown>(
      `/invites/${encodeURIComponent(token)}`,
      { cache: "no-store" },
    );
    if (isInviteSummary(response)) invite = response;
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 404)) throw error;
  }

  if (!invite || !invite.valid) {
    return (
      <main className={PAGE} lang="ja">
        <section className={CARD} aria-labelledby="invite-expired-title">
          <p className={EYEBROW}>旅のお誘い</p>
          <h1 id="invite-expired-title" className={TITLE}>
            このご招待は期限が過ぎています
          </h1>
          <p className={DESCRIPTION}>
            幹事の方に、新しい招待リンクをご確認ください。
          </p>
          <div className={ACTIONS}>
            <Link href="/" className={SECONDARY_BUTTON}>
              ホームへ
            </Link>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className={PAGE} lang="ja">
      <InviteAcceptCard
        token={token}
        roomId={invite.room_id}
        date={formatDate(invite.date)}
        areaName={invite.area_name}
        organizerName={invite.organizer_display_name}
        headcount={invite.headcount}
        requiresLogin={invite.requires_login}
      />
    </main>
  );
}