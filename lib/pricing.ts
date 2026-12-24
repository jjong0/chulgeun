import type { Result } from "./shifts.ts";

export type PriceQuote = { modelId: string; model: string; quote: string; min: number; max: number };
export type Product = {
  entityId: string;
  name: string;
  models: string[]; // 추천한 AI
  price: (PriceQuote & { needsReview: boolean }) | null; // 답변에 가격이 없으면 null
  prices: PriceQuote[];
};
export type Item = { slug: string; label: string; question: string; questionSlug: string; products: Product[] };

export type Question = { text: string; slug: string };
export const questionUrl = (slug: string) => `https://www.genrank.com/ko-kr/q/${slug}`;

/** 화면에서 세고 있는 제품 하나와 그 근거 */
export type Lookup = {
  product: Product;
  others: Product[]; // 같은 질문에서 AI가 가격까지 말한 다른 제품
  othersFrom: Question | null;
  questions: Question[]; // 가격과 추천이 나온 질문
  weekStart: string; // 직접 넣은 제품이면 빈 문자열
  origin?: { id: string; questions: Question[] }; // 다른 제품으로 바꾸기 전에 검색한 제품
};

/** 제품 id별로 사용자가 직접 넣은 가격 */
export type MyPrices = Record<string, number>;

/** 계산에 쓰는 가격. 사용자가 넣은 값이 AI가 말한 값보다 먼저다. */
export type Price = { min: number; max: number; mine: boolean };

export function priceOf(product: { entityId: string; price: { min: number; max: number } | null }, mine: MyPrices): Price | null {
  const own = mine[product.entityId];
  if (own > 0) return { min: own, max: own, mine: true };
  return product.price && { min: product.price.min, max: product.price.max, mine: false };
}

export const countOf = (r: Result) => (r.kind === "ok" ? r.count : r.kind === "ready" ? 0 : null);

/** 범위로만 말한 가격은 가장 비싼 값으로 세므로 "최대"를 붙인다. */
export function countText(price: Price, result: Result): string {
  const count = countOf(result);
  if (count === null) return "-";
  return count > 0 && price.min !== price.max ? `최대 ${count}번` : `${count}번`;
}

/** AI마다 가장 좁게 말한 가격 하나씩만 남긴다. */
export function saidBy(product: Product): PriceQuote[] {
  const best = new Map<string, PriceQuote>();
  for (const q of product.prices) {
    const seen = best.get(q.modelId);
    if (!seen || q.max - q.min < seen.max - seen.min) best.set(q.modelId, q);
  }
  return [...best.values()];
}

/** 말한 가격이 30% 넘게 벌어졌는지 */
export function disagrees(product: Product): boolean {
  const tops = saidBy(product).map((q) => q.max);
  return tops.length > 1 && Math.max(...tops) / Math.min(...tops) > 1.3;
}

export function withPrice(prices: MyPrices, id: string, won: number | null): MyPrices {
  const next = { ...prices };
  if (won === null) delete next[id];
  else next[id] = won;
  return next;
}

/** 검색에 없는 물건. 이름이 같으면 전에 넣은 가격을 다시 쓴다. */
export const ownLookup = (name: string): Lookup => ({
  product: { entityId: `my:${name}`, name, models: [], price: null, prices: [] },
  others: [],
  othersFrom: null,
  questions: [],
  weekStart: "",
});

/** 함께 추천된 제품으로 바꾼다. 보던 제품은 목록으로 가고, 출처는 바꾼 제품의 가격이 나온 질문이 된다. */
export function swapTo(lookup: Lookup, id: string): Lookup {
  const next = lookup.others.find((p) => p.entityId === id);
  if (!next) return lookup;
  const origin = lookup.origin ?? { id: lookup.product.entityId, questions: lookup.questions };
  const questions = id === origin.id ? origin.questions : lookup.othersFrom ? [lookup.othersFrom] : lookup.questions;
  return { ...lookup, origin, questions, product: next, others: [lookup.product, ...lookup.others.filter((p) => p !== next)] };
}

const isText = (v: unknown): v is string => typeof v === "string";
const isQuote = (q: PriceQuote | null) => isText(q?.model) && isText(q?.modelId) && isText(q?.quote) && q!.min > 0 && q!.max >= q!.min;
const isProduct = (p: Product | null) =>
  isText(p?.entityId) && isText(p?.name) && Array.isArray(p?.models) && p!.models.every(isText) && Array.isArray(p?.prices) && p!.prices.every(isQuote) && (p!.price === null || isQuote(p!.price));
export const isQuestion = (q: Question | null) => isText(q?.text) && isText(q?.slug);

/** 지난번에 세던 제품. 모양이 다르면 버린다. */
export function parseLookup(raw: string | null): Lookup | null {
  try {
    const l = JSON.parse(raw ?? "null") as Lookup | null;
    const ok =
      isProduct(l?.product ?? null) && Array.isArray(l?.others) && l!.others.every(isProduct) && Array.isArray(l?.questions) && l!.questions.every(isQuestion) && (l!.othersFrom === null || isQuestion(l!.othersFrom)) && isText(l?.weekStart) && (l!.origin === undefined || (isText(l!.origin?.id) && Array.isArray(l!.origin.questions) && l!.origin.questions.every(isQuestion)));
    return ok ? l : null;
  } catch {
    return null;
  }
}

export function parsePrices(raw: string | null): MyPrices {
  try {
    const saved = JSON.parse(raw ?? "null");
    if (typeof saved !== "object" || saved === null || Array.isArray(saved)) return {};
    return Object.fromEntries(Object.entries(saved).filter((e): e is [string, number] => Number.isInteger(e[1]) && (e[1] as number) > 0));
  } catch {
    return {};
  }
}
