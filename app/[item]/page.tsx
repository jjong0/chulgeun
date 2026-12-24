import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FindingNote } from "@/components/finding-note";
import { ItemLinks } from "@/components/item-links";
import layout from "@/components/layout.module.css";
import { PlanForm } from "@/components/plan-form";
import { SourceNote } from "@/components/source-note";
import { getItem, items, weekStart } from "@/lib/data";
import { findingOf } from "@/lib/finding";
import { DEFAULT_PLAN_TEXT, countRange, ogImage } from "@/lib/site";
import { ProductList } from "./product-list";
import styles from "./page.module.css";

export const dynamicParams = false;
export const generateStaticParams = () => items.map((item) => ({ item: item.slug }));

export async function generateMetadata({ params }: PageProps<"/[item]">): Promise<Metadata> {
  const item = getItem((await params).item);
  if (!item) return {};
  const { fewest, most, priced } = countRange(item);
  const title = `${item.label} 추천, 몇 번 출근하면 살 수 있을까?`;
  const description = `“${item.question}”에 AI가 가격까지 답한 제품 ${priced}개를 출근 횟수로 바꿨어요. ${DEFAULT_PLAN_TEXT}이면 ${fewest}번부터 ${most}번까지예요.`;
  return {
    title,
    description,
    alternates: { canonical: `/${item.slug}` },
    openGraph: { title, description, url: `/${item.slug}`, type: "website", locale: "ko_KR", images: [{ ...ogImage(item.slug), alt: title }] },
    twitter: { card: "summary_large_image" },
  };
}

export default async function ItemPage({ params }: PageProps<"/[item]">) {
  const item = getItem((await params).item);
  if (!item) notFound();
  const finding = findingOf(item);
  return (
    <main className={layout.sheet}>
      <div className={styles.top}>
        <Link href="/">물건 검색하기</Link>
        <ItemLinks current={item.slug} />
      </div>
      <header className={layout.head}>
        <h1 className={layout.title}>
          <span>{item.label},</span> <span>몇 번 출근하면 돼?</span>
        </h1>
      </header>
      <section className={styles.plan} aria-label="내 근무표">
        <PlanForm />
      </section>
      {finding && <FindingNote finding={finding} weekStart={weekStart} />}
      <ProductList item={item} weekStart={weekStart} />
      <SourceNote questions={[{ text: item.question, slug: item.questionSlug }]} weekStart={weekStart} />
    </main>
  );
}
