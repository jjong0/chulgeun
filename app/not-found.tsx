import type { Metadata } from "next";
import Link from "next/link";
import { ItemLinks } from "@/components/item-links";
import layout from "@/components/layout.module.css";
import page from "./[item]/page.module.css";

export const metadata: Metadata = { title: "없는 주소예요 | 몇 번 더 출근해야 돼?" };

export default function NotFound() {
  return (
    <main className={layout.sheet}>
      <div className={page.top}>
        <Link href="/">물건 검색하기</Link>
        <ItemLinks />
      </div>
      <header className={layout.head}>
        <h1 className={layout.title}>
          <span>2월 30일</span> <span>같은 주소예요</span>
        </h1>
        <p className={page.lead}>달력에 없는 날처럼 이 주소에는 화면이 없어요. 주소를 다시 보거나, 살 물건을 검색해 보세요.</p>
      </header>
    </main>
  );
}
