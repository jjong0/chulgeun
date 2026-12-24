// GenRank의 검색 결과와 답변 원문을 화면에 쓸 모양으로 바꾼다. API는 부르지 않는다.
import { analyze, displayName, isGeneric, pickPrice, sameKey, squash } from "./extract.mjs";
import type { Item, Lookup, Product, Question } from "./pricing.ts";

export type ApiEntity = {
  id: string;
  name: string;
  aliases?: string[] | null;
  categories?: { key: string; name_ko: string }[] | null;
  score_summary?: { questions?: number } | null;
  match?: { kind: string; score: number } | null;
};
export type ApiDetail = {
  entity: ApiEntity;
  questions?: { slug: string; text: string; status: string; inclusion_rate_4w?: number | null }[];
};
type ApiResponse = { model_id: string; status: string; response_text?: string | null; entities?: { id: string; name: string }[] | null };
export type ApiResults = {
  results?: { question: { slug: string; text: string }; week_start: string; models?: { model_id: string; name: string }[]; responses?: ApiResponse[] }[];
};

export type Candidate = { id: string; name: string; category: string };

const MAX_CANDIDATES = 8;
const MAX_QUESTIONS = 3; // 답변에 자주 나온 질문부터. 표본에서 가격은 모두 앞의 3개 안에 있었다.
const MAX_OTHERS = 6;
const FLOOR = 5_000; // 이보다 싼 금액은 배송비나 적립금으로 본다

export const cleanQuery = (q: string | null) => (q ?? "").normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();

/** 살 수 있는 제품만 남긴다. 가게, 시리즈 이름, 검색용 긴 상품명, 답변에 나온 적 없는 이름은 뺀다. */
export function candidates(entities: ApiEntity[]): Candidate[] {
  const usable = entities.filter(
    (e) =>
      (e.score_summary?.questions ?? 0) > 0 &&
      e.categories?.some((c) => c.key.startsWith("products")) &&
      !isGeneric(e.name) &&
      e.name.length <= 36,
  );
  // 이름이 맞는 제품이 있으면 소리나 뜻만 비슷한 것은 보이지 않는다.
  const named = usable.filter((e) => ["exact", "name", "alias"].includes(e.match?.kind ?? ""));
  const best = new Map<string, ApiEntity>();
  for (const e of named.length ? named : usable.filter((e) => (e.match?.score ?? 0) >= 0.6)) {
    const key = sameKey(e.name);
    const seen = best.get(key);
    if (!seen || (e.score_summary?.questions ?? 0) > (seen.score_summary?.questions ?? 0)) best.set(key, e);
  }
  return [...best.values()]
    .sort((a, b) => Number(b.match?.kind === "exact") - Number(a.match?.kind === "exact") || (b.score_summary?.questions ?? 0) - (a.score_summary?.questions ?? 0))
    .slice(0, MAX_CANDIDATES)
    .map((e) => ({
      id: e.id,
      name: displayName(e.name),
      category: e.categories?.filter((c) => c.key.startsWith("products")).at(-1)?.name_ko ?? "",
    }));
}

/** 이 제품이 가장 자주 추천된 질문부터 고른다. */
export const topQuestions = (detail: ApiDetail): string[] =>
  (detail.questions ?? [])
    .filter((q) => q.status === "active")
    .sort((a, b) => (b.inclusion_rate_4w ?? 0) - (a.inclusion_rate_4w ?? 0))
    .slice(0, MAX_QUESTIONS)
    .map((q) => q.slug);

/** 이 제품만 가리키는 이름들. "프로 맥스"처럼 숫자가 빠진 별명은 다른 세대와 헷갈려서 쓰지 않는다. */
function namesOf(entity: ApiEntity): string[] {
  const numbered = /\d/.test(entity.name);
  return [entity.name, ...(entity.aliases ?? [])].filter((n) => !isGeneric(n) && (!numbered || /\d/.test(n)));
}

type Priced = Omit<Product, "price" | "prices"> & { price: Product["price"]; quotes: Product["prices"] };

const toProduct = ({ entityId, name, models, price, quotes }: Priced): Product => ({
  entityId,
  name: displayName(name),
  models,
  price: price && { min: price.min, max: price.max, modelId: price.modelId, model: price.model, quote: price.quote, needsReview: price.needsReview },
  prices: quotes.map(({ modelId, model, quote, min, max }) => ({ modelId, model, quote, min, max })),
});

/** 답변 원문에서 이 제품의 가격과, 같은 질문에서 추천된 다른 제품을 찾는다. */
export function toLookup({ entity }: ApiDetail, { results = [] }: ApiResults, order: string[]): Lookup {
  const names = namesOf(entity);
  const keys = new Set([entity.name, ...names].map(sameKey));
  const isThis = (p: Priced) => p.entityId === entity.id || keys.has(sameKey(p.name));

  const quotes: Product["prices"] = [];
  const models = new Set<string>();
  let weekStart = "";
  const pages = [...results]
    .sort((a, b) => order.indexOf(a.question.slug) - order.indexOf(b.question.slug))
    .map((result) => {
      const known = names.map((name) => ({ id: entity.id, name }));
      const found = analyze({ slug: "", label: "", question: result.question.slug, floor: FLOOR }, { ...result, entities: known });
      const priced = found.products as Priced[];
      const mine = priced.filter(isThis);
      mine.forEach((p) => quotes.push(...p.quotes));
      [...mine, ...(found.unpriced as Priced[]).filter(isThis)].forEach((p) => p.models.forEach((m) => models.add(m)));
      if (result.week_start > weekStart) weekStart = result.week_start;
      const question: Question = { text: result.question.text, slug: result.question.slug };
      return { question, hasPrice: mine.length > 0, others: priced.filter((p) => !isThis(p)) };
    });

  // 다른 추천은 질문 하나에서만 가져온다. 가격이 나온 질문, 다른 제품 가격이 있는 질문 순서다.
  const withOthers = pages.filter((p) => p.others.length > 0);
  const main = withOthers.find((p) => p.hasPrice) ?? withOthers[0];
  const others = [...(main?.others ?? [])]
    .sort((a, b) => b.models.length - a.models.length)
    .slice(0, MAX_OTHERS)
    .map(toProduct);
  const used = pages.filter((p) => p.hasPrice || p === main);
  const price = quotes.length ? pickPrice(quotes) : null;
  return {
    product: toProduct({ entityId: entity.id, name: entity.name, models: [...models], price, quotes }),
    others,
    othersFrom: main?.question ?? null,
    questions: (used.length ? used : pages.slice(0, 1)).map((p) => p.question),
    weekStart,
  };
}

/* ---------- 한도가 찼을 때 쓰는, 미리 받아 둔 제품 ---------- */

export function savedCandidates(items: Item[], q: string): Candidate[] {
  const key = squash(q).out;
  if (key.length < 2) return [];
  return items
    .flatMap((item) => item.products.map((p) => ({ id: p.entityId, name: p.name, category: item.label, said: p.models.length, key: squash(p.name).out })))
    .filter((p) => p.key.includes(key))
    .sort((a, b) => b.said - a.said)
    .slice(0, MAX_CANDIDATES)
    .map(({ id, name, category }) => ({ id, name, category }));
}

export function savedLookup(items: Item[], weekStart: string, id: string): Lookup | null {
  const item = items.find((i) => i.products.some((p) => p.entityId === id));
  const product = item?.products.find((p) => p.entityId === id);
  if (!item || !product) return null;
  const question = { text: item.question, slug: item.questionSlug };
  return { product, others: item.products.filter((p) => p.price && p !== product), othersFrom: question, questions: [question], weekStart };
}
