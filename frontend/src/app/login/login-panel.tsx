"use client";

import { CircleUserRound, Mail, Phone, Smartphone } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import useSWR from "swr";

import { BigButton } from "@/components/ui/big-button";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { ErrorNotice } from "@/components/ui/error-notice";
import {
  ApiError,
  fetcher,
  login,
  SESSION_KEY,
  USERS_KEY,
  type DemoUser,
  type Session,
  type UsersResponse,
} from "@/lib/api";

const HERO_IMAGE =
  "https://images.unsplash.com/photo-1600024102555-d604c8ada0b0?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w4NDM0ODN8MHwxfHJhbmRvbXx8fHx8fHx8fDE3ODg4ODA5MDR8&ixlib=rb-4.1.0&q=80&w=1080";
const BRAND_IMAGE =
  "https://images.unsplash.com/photo-1743350867684-0ee4babc73a2?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w4NDM0ODN8MHwxfHJhbmRvbXx8fHx8fHx8fDE3ODg4ODA4NTJ8&ixlib=rb-4.1.0&q=80&w=1080";

export function LoginPanel() {
  const { data, isLoading, mutate } = useSWR<Session>(SESSION_KEY, fetcher);
  const { data: usersData, isLoading: usersLoading } =
    useSWR<UsersResponse>(USERS_KEY, fetcher);
  const router = useRouter();

  const [sheetOpen, setSheetOpen] = useState(false);
  const [phoneSheetOpen, setPhoneSheetOpen] = useState(false);
  const [pendingUserId, setPendingUserId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const openPhoneSheet = () => {
    setErrorMessage(null);
    setPhoneSheetOpen(true);
  };

  const openDemoSheet = () => {
    setErrorMessage(null);
    setPhoneSheetOpen(false);
    setSheetOpen(true);
  };

  useEffect(() => {
    if (data?.authenticated) {
      router.replace("/");
    }
  }, [data?.authenticated, router]);

  if (isLoading) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-ground">
        <p className="font-head text-[46px] font-black text-primary">旅の歩幅</p>
        <p className="text-[17px] font-normal text-ink-soft">確認中…</p>
      </main>
    );
  }

  if (data?.authenticated) {
    return null;
  }

  const handleSelect = (user: DemoUser) => {
    if (pendingUserId) {
      return;
    }
    setPendingUserId(user.user_id);
    setErrorMessage(null);
    login(user.user_id)
      .then(() => mutate())
      .then(() => {
        setPendingUserId(null);
        setSheetOpen(false);
        router.replace("/");
      })
      .catch((error: unknown) => {
        setErrorMessage(
          error instanceof ApiError
            ? "ログインできませんでした。もう一度お試しください。"
            : "つながりませんでした。電波の良い場所でお試しください。",
        );
        setPendingUserId(null);
      });
  };

  return (
    <main className="min-h-screen bg-ground md:flex">
      {/* PC: 左ブランドパネル */}
      <div className="hidden min-h-screen w-[600px] shrink-0 md:block">
        <div
          className="relative flex h-full flex-col justify-center gap-5 p-[72px] text-white"
          style={{ backgroundImage: `url("${BRAND_IMAGE}")`, backgroundSize: "cover", backgroundPosition: "center" }}
        >
          <div className="absolute inset-0" style={{ background: "#16425bd6" }} />
          <div className="relative flex flex-col gap-5">
            <p className="font-head text-[64px] font-black">旅の歩幅</p>
            <p className="text-[22px] tracking-[6px]" style={{ color: "#CFE0EA" }}>
              たびのほはば
            </p>
            <div className="h-[5px] w-24 rounded bg-accent" />
            <p className="font-head text-[38px] font-bold leading-[1.5]">
              みんなの足並みが、
              <br />
              そろう旅へ。
            </p>
            <p className="text-[21px] leading-[1.7]" style={{ color: "#DCE8EF" }}>
              「階段はきつい」と言い出せなくても大丈夫。
              <br />
              みんなの体調に合わせた旅程を、いっしょに決めましょう。
            </p>
          </div>
        </div>
      </div>

      {/* SP / PC右のログインカード */}
      <div className="flex min-h-screen flex-col bg-ground md:flex-1 md:items-center md:justify-center md:p-10">
        <div className="flex w-full flex-col gap-[22px] px-5 pb-9 pt-[10px] md:w-[560px] md:gap-7 md:p-0">
          {/* SP ブランド */}
          <div className="flex flex-col gap-1.5 md:hidden">
            <p className="font-head text-[46px] font-black text-primary">旅の歩幅</p>
            <p className="text-[17px] tracking-[5px] text-ink-soft">たびのほはば</p>
          </div>

          {/* SP ヒーロー画像 */}
          <div
            className="h-[168px] w-full rounded-[20px] md:hidden"
            style={{ backgroundImage: `url("${HERO_IMAGE}")`, backgroundSize: "cover", backgroundPosition: "center" }}
            aria-label="旅の写真"
            role="img"
          />

          {/* PC カード */}
          <div className="flex flex-col gap-5 md:rounded-[28px] md:bg-surface md:px-11 md:py-11 md:outline-[3px] md:outline-line">
            <div className="hidden flex-col gap-5 md:flex">
              <p className="font-head text-[40px] font-bold text-ink">はじめる</p>
              <p className="text-[21px] leading-[1.7] text-ink-soft">
                ボタンを1つ押すだけ。パスワードは要りません。
              </p>
            </div>

            <p className="md:hidden font-head text-[27px] font-bold leading-[1.5] text-ink">
              みんなの足並みが、そろう旅へ。
            </p>
            <p className="md:hidden text-[19px] leading-[1.7] text-ink-soft">
              ボタンを1つ押すだけ。パスワードは要りません。
            </p>

            <div className="flex flex-col gap-3">
              <BigButton
                variant="primary"
                icon={<CircleUserRound aria-hidden="true" />}
                onClick={openDemoSheet}
              >
                デモではじめる
              </BigButton>
              <BigButton
                variant="secondary"
                icon={<Smartphone aria-hidden="true" />}
                onClick={openPhoneSheet}
              >
                電話番号ではじめる
              </BigButton>
            </div>

            {/* PC デバイダー */}
            <div className="hidden items-center gap-4 py-2 md:flex">
              <div className="h-0.5 flex-1 bg-line" />
              <p className="text-[19px] text-ink-soft">または</p>
              <div className="h-0.5 flex-1 bg-line" />
            </div>

            {/* 招待メモ */}
            <div className="flex items-center gap-3 rounded-[20px] bg-surface p-4 md:gap-3.5 md:rounded-[20px] md:bg-surface-2 md:p-[22px]">
              <Mail aria-hidden="true" className="shrink-0 text-primary [&_svg]:size-7 md:[&_svg]:size-[30px]" />
              <p className="text-[18px] leading-[1.6] text-ink md:text-[20px]">
                招待リンクは、ログインなしで開けます。
              </p>
            </div>
          </div>

          {/* ヘルプ行 */}
          <div className="flex items-center justify-center gap-2.5 md:gap-3">
            <Phone aria-hidden="true" className="shrink-0 text-ink-soft [&_svg]:size-6 md:[&_svg]:size-[26px]" />
            <p className="text-[18px] font-bold text-ink-soft md:text-[20px]">
              お困りのときは 0120-000-000
            </p>
          </div>
        </div>
      </div>

      <BottomSheet
        open={phoneSheetOpen}
        onClose={() => setPhoneSheetOpen(false)}
        title="電話番号を入力"
        lead="デモ用の番号をお使いください。実際の電話番号は不要です。"
      >
        <label
          htmlFor="phone-number"
          className="flex flex-col gap-2 text-[18px] font-bold text-ink"
        >
          電話番号
          <input
            id="phone-number"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            placeholder="090-0000-0000"
            className="rounded-[14px] border-[2px] border-frame bg-surface px-4 py-5 text-[20px] text-ink outline-none placeholder:text-ink-soft focus:border-primary focus:outline-2 focus:outline-primary"
          />
        </label>
        <BigButton variant="primary" onClick={openDemoSheet}>
          この電話番号ではじめる
        </BigButton>
        <div className="flex justify-center">
          <button
            type="button"
            onClick={openDemoSheet}
            className="py-2 text-[17px] font-bold text-ink-soft underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            デモアカウントでログイン
          </button>
        </div>
      </BottomSheet>

      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="デモで使う人を選ぶ"
      >
        {errorMessage && <ErrorNotice message={errorMessage} />}
        {usersLoading ? (
          <p className="text-[19px] text-ink-soft">読み込み中…</p>
        ) : (
          <div className="flex flex-col gap-3">
            {(usersData?.users ?? []).map((user) => (
              <BigButton
                key={user.user_id}
                variant={user.user_id === "u_tanaka" ? "primary" : "secondary"}
                onClick={() => handleSelect(user)}
                disabled={pendingUserId !== null}
              >
                {user.display_name}さん
              </BigButton>
            ))}
          </div>
        )}
      </BottomSheet>
    </main>
  );
}