import { AlertCircle } from "lucide-react";

export function ErrorNotice({ message }: { message: string }) {
  return (
    <p
      role="alert"
      className="flex items-center gap-3 rounded-[14px] bg-high-tint px-4 py-3 text-[19px] font-bold text-high"
    >
      <AlertCircle aria-hidden="true" className="shrink-0 [&_svg]:size-6" />
      <span>{message}</span>
    </p>
  );
}