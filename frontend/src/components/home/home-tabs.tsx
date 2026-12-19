import { Home, Map, ScrollText } from "lucide-react";
import type { LucideIcon } from "lucide-react";

const TABS = [
  { label: "ホーム", Icon: Home, active: true },
  { label: "プラン", Icon: Map, active: false },
  { label: "しおり", Icon: ScrollText, active: false },
] satisfies { label: string; Icon: LucideIcon; active: boolean }[];

const ACTIVE_CLASSES = "bg-dprimary-soft text-dprimary";
const IDLE_CLASSES = "text-dink-muted";

function TabItem({
  label,
  Icon,
  active,
  horizontal,
}: {
  label: string;
  Icon: LucideIcon;
  active: boolean;
  horizontal: boolean;
}) {
  const base = horizontal
    ? "inline-flex items-center gap-2 rounded-full px-4 py-2 text-base font-bold"
    : "flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-2 py-2.5 text-base font-bold";
  return (
    <span
      aria-current={active ? "page" : undefined}
      className={`${base} ${active ? ACTIVE_CLASSES : IDLE_CLASSES}`}
    >
      <span aria-hidden="true">
        <Icon className={horizontal ? "size-7" : "size-8"} />
      </span>
      {label}
    </span>
  );
}

export function HomeTopNav() {
  return (
    <nav aria-label="画面の切り替え" className="hidden items-center gap-1 md:flex">
      {TABS.map((tab) => (
        <TabItem key={tab.label} {...tab} horizontal />
      ))}
    </nav>
  );
}

export function HomeTabs() {
  return (
    <nav
      aria-label="画面の切り替え"
      className="fixed inset-x-0 bottom-0 z-10 px-4 pb-3.5 md:hidden"
    >
      <div className="flex items-center gap-1 rounded-full border border-dhairline bg-white/95 p-1.5 shadow-sm">
        {TABS.map((tab) => (
          <TabItem key={tab.label} {...tab} horizontal={false} />
        ))}
      </div>
    </nav>
  );
}