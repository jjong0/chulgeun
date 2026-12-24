import type { Metadata } from "next";
import { Archivo, Gothic_A1 } from "next/font/google";
import { ogImage, siteUrl } from "@/lib/site";
import "./globals.css";

// 한글 글꼴은 조각이 많아 미리 받지 않고, 화면에 쓰인 글자의 조각만 받는다.
// Archivo는 달력의 굵고 좁은 숫자에만 쓴다.
const body = Gothic_A1({ weight: ["400", "700", "900"], preload: false, variable: "--font-body" });
const numerals = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-numerals" });

const siteTitle = "그 이어폰, 몇 번 더 출근해야 돼?";
const description = "사고 싶은 물건을 검색하면 AI가 말한 가격을 내 알바 근무표의 출근 횟수와 살 수 있는 날짜로 바꿔 줍니다.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: siteTitle,
  description,
  openGraph: { title: siteTitle, description, type: "website", locale: "ko_KR", images: [{ ...ogImage("home"), alt: siteTitle }] },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`${body.variable} ${numerals.variable}`}>
      <body>{children}</body>
    </html>
  );
}
