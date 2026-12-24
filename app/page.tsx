import type { Metadata } from "next";
import { ItemLinks } from "@/components/item-links";
import { items, weekStart } from "@/lib/data";
import { findingOf } from "@/lib/finding";
import { savedLookup } from "@/lib/search";
import { Planner } from "./planner";

// 검색하기 전에 보여 주는 예시. 가격이 분명한 이어폰 중 가장 많은 AI가 추천한 것. 분명한 가격이 없는 주에는 가격이 있는 것에서 고른다
const priced = items.find((item) => item.slug === "earphones")?.products.filter((p) => p.price) ?? [];
const sure = priced.filter((p) => !p.price?.needsReview);
const top = [...(sure.length ? sure : priced)].sort((a, b) => b.models.length - a.models.length)[0];
const example = top && savedLookup(items, weekStart, top.entityId);

const findings = items.flatMap((item) => findingOf(item) ?? []);

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default function Home() {
  if (!example) throw new Error("data/latest.json에 이어폰이 없어요. npm run check-prices를 실행하세요.");
  return (
    <Planner
      example={example}
      findings={findings}
      itemLinks={items.map(({ slug, label }) => ({ slug, label }))}
      title={
        <>
          <span>그 이어폰,</span> <span>몇 번 더</span> <span>출근해야 돼?</span>
        </>
      }
      links={<ItemLinks />}
    />
  );
}
