"use client";

import type { ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

type BottomSheetProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  lead?: ReactNode;
  children: ReactNode;
  /** "default"（従来の余白・スクロールなし）| "compact"（余白を詰め縦スクロール可） */
  variant?: "default" | "compact";
};

export function BottomSheet({
  open,
  onClose,
  title,
  lead,
  children,
  variant = "default",
}: BottomSheetProps) {
  if (!open) {
    return null;
  }

  const dialogClassName = cn(
    "flex w-full flex-col bg-surface shadow-[0_18px_44px_#211d1733] md:w-[min(560px,90vw)] md:rounded-[28px] max-md:rounded-t-[28px] max-md:border-t-[3px] max-md:border-line",
    variant === "compact"
      ? "max-h-[calc(100dvh-1rem)] gap-3 overflow-y-auto px-5 pt-4 pb-4 md:max-h-[92vh]"
      : "p-5 pb-7 gap-5",
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 md:items-center"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
        className={dialogClassName}
      >
        <div
          className="flex justify-center md:hidden"
          aria-hidden="true"
        >
          <div className="h-1.5 w-14 rounded-md bg-frame" />
        </div>
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-head text-[26px] font-bold text-ink">{title}</h2>
            {lead && <div className="mt-2 text-lg text-ink-soft">{lead}</div>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="flex size-12 shrink-0 items-center justify-center rounded-full bg-surface-2 outline-[2px] outline-frame [&_svg]:size-[30px] text-ink"
          >
            <X />
          </button>
        </div>
        <div className={cn("flex flex-col", variant === "compact" ? "gap-3" : "gap-5")}>{children}</div>
      </div>
    </div>
  );
}