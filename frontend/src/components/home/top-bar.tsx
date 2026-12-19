"use client";

import { ALargeSmall, CircleHelp } from "lucide-react";
import { useState } from "react";
import useSWR from "swr";

import { HomeTopNav } from "@/components/home/home-tabs";
import { FontScaleModal } from "@/components/home/font-scale-modal";
import { HowToModal } from "@/components/home/how-to-modal";
import { UserMenuModal } from "@/components/home/user-menu-modal";
import { SESSION_KEY, fetcher, type Session } from "@/lib/api";

const HELP_LABEL = "つかいかた";

export function TopBar() {
  const { data } = useSWR<Session>(SESSION_KEY, fetcher);
  const [fontModal, setFontModal] = useState(false);
  const [howToModal, setHowToModal] = useState(false);
  const [userMenu, setUserMenu] = useState(false);

  const initial = data?.display_name
    ? data.display_name.trim().charAt(0)
    : "";

  return (
    <header className="w-full border-b border-dhairline bg-dcanvas">
      <div className="mx-auto flex w-full max-w-[600px] items-center justify-between gap-4 px-4 py-3 md:max-w-none">
        <div className="flex items-center gap-4">
          <p className="text-2xl font-bold text-dprimary">旅の歩幅</p>
          <HomeTopNav />
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label="文字を大きくする"
            onClick={() => setFontModal(true)}
            className="inline-flex min-h-[56px] items-center justify-center rounded-full border-2 border-dprimary bg-dcanvas px-4 text-base font-bold text-dprimary"
          >
            <span aria-hidden="true">
              <ALargeSmall className="size-6" />
            </span>
            <span className="hidden md:inline">文字サイズ</span>
          </button>

          <button
            type="button"
            aria-label={HELP_LABEL}
            onClick={() => setHowToModal(true)}
            className="inline-flex min-h-[56px] items-center gap-1.5 rounded-full border-2 border-dprimary bg-dcanvas px-4 text-base font-bold text-dprimary"
          >
            <span aria-hidden="true">
              <CircleHelp className="size-6" />
            </span>
            <span className="hidden sm:inline">{HELP_LABEL}</span>
          </button>

          <button
            type="button"
            aria-label="マイページ"
            onClick={() => setUserMenu(true)}
            className="inline-flex size-[56px] items-center justify-center rounded-full border-2 border-dprimary bg-dcanvas font-head text-xl font-bold text-dprimary"
          >
            <span aria-hidden="true">{initial}</span>
          </button>
        </div>
      </div>

      {fontModal && (
        <FontScaleModal
          open
          onClose={() => setFontModal(false)}
        />
      )}
      {howToModal && <HowToModal open onClose={() => setHowToModal(false)} />}
      {userMenu && <UserMenuModal open onClose={() => setUserMenu(false)} />}
    </header>
  );
}