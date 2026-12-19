"use client";

import { useEffect } from "react";

const KEY = "font-scale";
const SCALES = ["standard", "large", "xl"] as const;
export type FontScale = (typeof SCALES)[number];

const CLASS_BY_SCALE: Record<string, string> = {
  large: "font-scale-large",
  xl: "font-scale-xl",
};

function isScale(value: unknown): value is FontScale {
  return SCALES.includes(value as FontScale);
}

function applyToHtml(scale: FontScale) {
  const html = document.documentElement;
  for (const c of Object.values(CLASS_BY_SCALE)) {
    html.classList.remove(c);
  }
  const cls = CLASS_BY_SCALE[scale];
  if (cls) {
    html.classList.add(cls);
  }
}

/**
 * 保存済みの文字サイズを読み、`<html>` に zoom class を付与する。
 * クライアント側のみ（`useEffect`）で実行し、SSR 初期 HTML には class を
 * 付けない。`standard` / 不正値は class を外して既定表示に戻す。
 *
 * 変更はリロードなしで反映されるよう、`storage` イベントを購読する。
 * 別タブで変えた場合はブラウザが発火する実イベント、同タブで変えた場合は
 * `FontScaleModal` が発行する合成 `StorageEvent` を受け、即座に反映する。
 */
export function FontScaler() {
  useEffect(() => {
    const raw = localStorage.getItem(KEY);
    applyToHtml(isScale(raw) ? (raw as FontScale) : "standard");

    function onStorage(event: StorageEvent) {
      if (event.key !== KEY) return;
      applyToHtml(isScale(event.newValue) ? (event.newValue as FontScale) : "standard");
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  return null;
}