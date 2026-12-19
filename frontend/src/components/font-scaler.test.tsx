import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { FontScaler } from "./font-scaler";

const KEY = "font-scale";
const LARGE_CLASS = "font-scale-large";
const XL_CLASS = "font-scale-xl";

function scaleClasses(): string[] {
  return Array.from(document.documentElement.classList).filter((c) =>
    c.startsWith("font-scale-"),
  );
}

describe("FontScaler", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = "";
  });

  afterEach(() => {
    localStorage.clear();
    document.documentElement.className = "";
  });

  it("T-04: localStorage[font-scale]='large' で font-scale-large が付く", () => {
    localStorage.setItem(KEY, "large");
    render(<FontScaler />);
    expect(document.documentElement.classList.contains(LARGE_CLASS)).toBe(true);
    expect(scaleClasses()).toEqual([LARGE_CLASS]);
  });

  it("T-05: localStorage[font-scale]='xl' で font-scale-xl が付く", () => {
    localStorage.setItem(KEY, "xl");
    render(<FontScaler />);
    expect(document.documentElement.classList.contains(XL_CLASS)).toBe(true);
    expect(scaleClasses()).toEqual([XL_CLASS]);
  });

  it("T-06: 'standard' では font-scale-* が付かない", () => {
    localStorage.setItem(KEY, "standard");
    render(<FontScaler />);
    expect(scaleClasses()).toEqual([]);
  });

  it("T-06b: localStorage 未設定でも font-scale-* が付かない", () => {
    render(<FontScaler />);
    expect(scaleClasses()).toEqual([]);
  });

  it("T-07: 不正値 'huge' では font-scale-* が付かない（standard 扱い）", () => {
    localStorage.setItem(KEY, "huge");
    render(<FontScaler />);
    expect(scaleClasses()).toEqual([]);
  });

  it("T-extra: 既存の zoom class を外して standard に戻せる", () => {
    localStorage.setItem(KEY, "large");
    const { unmount } = render(<FontScaler />);
    expect(scaleClasses()).toEqual([LARGE_CLASS]);
    unmount();
    localStorage.setItem(KEY, "standard");
    render(<FontScaler />);
    expect(scaleClasses()).toEqual([]);
  });

  it("T-extra: 合成 storage イベントでリロードなしに class が切り替わる", () => {
    render(<FontScaler />);
    expect(scaleClasses()).toEqual([]);

    localStorage.setItem(KEY, "xl");
    window.dispatchEvent(
      new StorageEvent("storage", { key: KEY, oldValue: null, newValue: "xl" }),
    );
    expect(scaleClasses()).toEqual([XL_CLASS]);
  });
});