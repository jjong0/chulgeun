import { countOf, type Item, type Product } from "./pricing.ts";
import { countShifts, type WorkPlan } from "./shifts.ts";

/**
 * 한 품목의 AI 추천을 출근 횟수로 세었을 때 드러나는 사실 하나.
 * popular: 여러 AI가 추천한 제품과, 역시 여러 AI가 추천한 더 싼 제품
 * scattered: 두 곳 이상의 추천에 같은 이름으로 나온 제품이 없음
 * spread: 한 질문에 나온 가장 싼 제품과 가장 비싼 제품
 */
export type Finding = {
  kind: "popular" | "scattered" | "spread";
  slug: string;
  label: string;
  question: { text: string; slug: string };
  ais: number; // 제품을 추천한 AI 수
  more: Product; // 출근이 더 많은 쪽
  less: Product;
};

/** upTo: 범위로 말한 가격이라 목록처럼 "최대"를 붙인다. least: 범위의 가장 싼 값으로 센 횟수 */
export type Counted = { product: Product; count: number; upTo: boolean; least: number };

export const timesText = ({ count, upTo }: Counted) => `${upTo ? "최대 " : ""}${count}번`;

const top = (p: Product) => p.price?.max ?? 0;

export function findingOf(item: Item): Finding | null {
  const priced = item.products.filter((p) => p.price).sort((a, b) => top(a) - top(b));
  if (priced.length < 2) return null;
  const base = {
    slug: item.slug,
    label: item.label,
    question: { text: item.question, slug: item.questionSlug },
    ais: new Set(item.products.flatMap((p) => p.models)).size,
  };
  const ends = { more: priced[priced.length - 1], less: priced[0] };
  if (base.ais > 1 && !overlaps(item.products)) return { ...base, kind: "scattered", ...ends };

  // 추천한 AI가 많은 순. 같으면 비싼 것이 먼저
  const popular = priced.filter((p) => p.models.length > 1).sort((a, b) => b.models.length - a.models.length || top(b) - top(a));
  const less = popular.filter((p) => top(p) < top(popular[0])).sort((a, b) => b.models.length - a.models.length || top(a) - top(b))[0];
  return less ? { ...base, kind: "popular", more: popular[0], less } : { ...base, kind: "spread", ...ends };
}

/** 근무표로 센 결과. 횟수 차이가 분명하지 않거나 셀 수 없으면 할 말이 없다. */
export function countFinding(finding: Finding, plan: WorkPlan, start: string): { more: Counted; less: Counted; title: string } | null {
  const count = (product: Product): Counted | null => {
    if (!product.price) return null;
    const most = countOf(countShifts(product.price.max, plan, start));
    const least = countOf(countShifts(product.price.min, plan, start));
    return most === null || least === null ? null : { product, count: most, upTo: most > 0 && product.price.min !== product.price.max, least };
  };
  const more = count(finding.more);
  const less = count(finding.less);
  // 범위로 말한 가격끼리 횟수가 겹치면 어느 쪽이 많은지 알 수 없다.
  if (!more || !less || more.least <= less.count) return null;
  return { more, less, title: titleOf(finding, more, less) };
}

function titleOf({ kind, ais }: Finding, more: Counted, less: Counted): string {
  if (kind === "scattered") return `AI ${ais}곳의 추천에 이름까지 겹치는 제품이 하나도 없어요`;
  if (kind === "spread") return `한 질문에 ${less.count ? `${timesText(less)}짜리와` : "지금 살 수 있는 제품과"} ${timesText(more)}짜리를 함께 추천했어요`;
  if (more.product.models.length === less.product.models.length) return `똑같이 AI ${more.product.models.length}곳이 추천했는데 출근 횟수는 달라요`;
  // 범위로 말한 가격이 끼면 차이를 숫자로 못 박지 않는다.
  return more.count === more.least && less.count === less.least ? `AI가 더 많이 추천한 쪽은 ${more.count - less.count}번 더 출근해야 해요` : "AI가 더 많이 추천한 쪽이 출근도 더 많아요";
}

/** 두 곳 이상이 추천한 제품이 있는지. 띄어쓰기나 대소문자만 다른 이름은 같은 제품으로 본다. */
function overlaps(products: Product[]): boolean {
  const names = products.map((p) => p.name.toLowerCase().replace(/[^\p{L}\p{N}+]/gu, ""));
  return products.some((p) => p.models.length > 1) || new Set(names).size < names.length;
}

/** 첫 화면에 보여 줄 발견. 여러 AI가 추천한 제품끼리 출근 차이가 가장 큰 것 */
export function biggestFinding(findings: Finding[], plan: WorkPlan, start: string): Finding | null {
  const all = findings.flatMap((finding) => {
    const counted = countFinding(finding, plan, start);
    return counted ? [{ finding, gap: counted.more.count - counted.less.count }] : [];
  });
  const popular = all.filter((f) => f.finding.kind === "popular");
  return (popular.length ? popular : all).sort((a, b) => b.gap - a.gap)[0]?.finding ?? null;
}
