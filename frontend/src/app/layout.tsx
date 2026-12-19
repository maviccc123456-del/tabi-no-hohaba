import type { Metadata } from "next";
import { Zen_Kaku_Gothic_New, Zen_Maru_Gothic } from "next/font/google";

import { FontScaler } from "@/components/font-scaler";
import "./globals.css";

const fontHead = Zen_Maru_Gothic({
  variable: "--font-head",
  subsets: ["latin"],
  weight: ["400", "700", "900"],
});

const fontBody = Zen_Kaku_Gothic_New({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400", "700"],
});

export const metadata: Metadata = {
  title: "旅の歩幅",
  description: "みんなの足並みが、そろう旅へ。",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ja"
      className={`${fontHead.variable} ${fontBody.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-body">
        <FontScaler />
        {children}
      </body>
    </html>
  );
}
