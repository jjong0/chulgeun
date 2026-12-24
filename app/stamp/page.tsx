import type { Metadata } from "next";
import Link from "next/link";
import { ItemLinks } from "@/components/item-links";
import layout from "@/components/layout.module.css";
import { ogImage } from "@/lib/site";
import page from "../[item]/page.module.css";
import { StampBoard } from "./stamp-board";

const title = "오늘도 출근했어? 알바 출근 도장판";
const description = "사고 싶은 물건을 고르고 출근할 때마다 달력에 도장을 찍으면, 몇 번 더 출근해야 살 수 있는지 세어 드려요.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/stamp" },
  openGraph: { title, description, url: "/stamp", type: "website", locale: "ko_KR", images: [{ ...ogImage("stamp"), alt: title }] },
  twitter: { card: "summary_large_image" },
};

export default function StampPage() {
  return (
    <main className={layout.sheet}>
      <div className={page.top}>
        <Link href="/">물건 검색하기</Link>
      </div>
      <header className={layout.head}>
        <h1 className={layout.title}>
          <span>오늘도</span> <span>출근했어?</span>
        </h1>
        <p className={page.lead}>출근할 때마다 도장을 찍으면, 몇 번 더 나가야 살 수 있는지 세어 드려요.</p>
      </header>
      <StampBoard links={<ItemLinks />} />
    </main>
  );
}
