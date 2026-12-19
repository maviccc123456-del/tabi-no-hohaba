import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

type BigButtonProps = {
  variant: "primary" | "secondary";
  icon?: ReactNode;
  className?: string;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className">;

export function BigButton({
  variant,
  icon,
  className,
  children,
  ...props
}: BigButtonProps) {
  return (
    <button
      type="button"
      className={cn(
        "flex w-full items-center justify-center gap-3 rounded-[20px] py-5 font-head text-2xl font-bold",
        "transition-all select-none disabled:cursor-not-allowed disabled:opacity-50",
        variant === "primary" &&
          "bg-primary text-primary-foreground active:translate-y-px",
        variant === "secondary" &&
          "bg-surface text-primary outline outline-[3px] outline-primary active:translate-y-px",
        className,
      )}
      {...props}
    >
      {icon && <span className="[&_svg]:size-[30px]">{icon}</span>}
      <span>{children}</span>
    </button>
  );
}