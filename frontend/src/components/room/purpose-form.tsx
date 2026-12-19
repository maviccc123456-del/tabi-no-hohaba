"use client";

import { CakeSlice, Fish, Landmark, MapPin, Salad, Soup, Sparkles, Utensils, type LucideIcon } from "lucide-react";

import type { Purpose } from "@/lib/api";
import { cn } from "@/lib/utils";

/** 目的アンケートの選択肢マスタ（フロントハードコード。devspec §2）。
 * 「行きたい場所」は AreaPicker（S-503）に一本化したため、ここには持たない。 */
const ACTIVITIES = ["温泉", "景色を見る", "お寺・神社", "買いもの", "ゆっくり休む", "食べ歩き"];
const FOODS = ["海鮮", "そば・うどん", "甘いもの", "やわらかい料理", "お肉"];

const ACTIVITY_ICONS: Record<string, LucideIcon> = {
  温泉: Utensils,
  景色を見る: Landmark,
  "お寺・神社": Landmark,
  買いもの: MapPin,
  ゆっくり休む: MapPin,
  食べ歩き: Utensils,
};

const FOOD_ICONS: Record<string, LucideIcon> = {
  海鮮: Fish,
  "そば・うどん": Soup,
  甘いもの: CakeSlice,
  やわらかい料理: Salad,
  お肉: Utensils,
};

type Category = {
  key: keyof Purpose;
  title: string;
  note: string;
  icon: LucideIcon;
  options: string[];
};

const CATEGORIES: Category[] = [
  { key: "activities", title: "やりたいこと", note: "いくつでも", icon: Sparkles, options: ACTIVITIES },
  { key: "foods", title: "食べたいもの", note: "いくつでも", icon: Utensils, options: FOODS },
];

type PurposeFormProps = {
  purpose: Purpose;
  disabled: boolean;
  /** 選択が変わるたびに最新の選択内容を親へ渡す。 */
  onSubmit: (purpose: Purpose) => void;
};

export function PurposeForm({ purpose, disabled, onSubmit }: PurposeFormProps) {
  const selectedOf = (key: keyof Purpose, option: string) =>
    purpose[key].includes(option);

  function toggle(key: keyof Purpose, option: string) {
    const current = purpose[key];
    const next = current.includes(option)
      ? current.filter((item) => item !== option)
      : [...current, option];
    onSubmit({ ...purpose, [key]: next });
  }

  return (
    <div className="flex w-full flex-col gap-6">
      {CATEGORIES.map((category) => (
        <section
          key={category.key}
          aria-labelledby={`purpose-${category.key}`}
          className="flex flex-col gap-3"
        >
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-full bg-primary-tint text-primary [&_svg]:size-5">
              <category.icon aria-hidden="true" />
            </span>
            <h2
              id={`purpose-${category.key}`}
              className="font-head text-[22px] font-bold text-ink"
            >
              {category.title}
            </h2>
            <span className="text-[17px] text-ink-soft">{category.note}</span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {category.options.map((option) => {
              const isSelected = selectedOf(category.key, option);
              const Icon = iconFor(category.key, option);
              return (
                <button
                  key={option}
                  type="button"
                  disabled={disabled}
                  aria-pressed={isSelected}
                  onClick={() => toggle(category.key, option)}
                  className={cn(
                    "flex min-h-[64px] items-center gap-3 rounded-[16px] px-4 py-3 text-left text-[18px] font-bold transition-colors",
                    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring,#1b1a18)]",
                    "disabled:cursor-not-allowed",
                    isSelected
                      ? "border-[3px] border-primary bg-primary-tint text-primary"
                      : "border-2 border-line bg-surface text-ink",
                  )}
                >
                  <Icon
                    aria-hidden="true"
                    className={cn("size-6 shrink-0", isSelected ? "text-primary" : "text-ink-soft")}
                  />
                  <span className="leading-snug">{option}</span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

function iconFor(key: keyof Purpose, option: string): LucideIcon {
  if (key === "activities") return ACTIVITY_ICONS[option] ?? Sparkles;
  if (key === "foods") return FOOD_ICONS[option] ?? Utensils;
  return MapPin;
}