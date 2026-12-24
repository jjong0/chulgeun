// 실행: node --test lib/finding.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { biggestFinding, countFinding, findingOf } from "./finding.ts";
import { DEFAULT_PLAN } from "./plan.ts";
import type { Item, Product } from "./pricing.ts";

const START = "2027-01-04";
const product = (name: string, ais: number, min: number | null, max = min): Product => {
  const price = min === null ? null : { modelId: "a", model: "a", quote: "", min, max: max!, needsReview: false };
  return { entityId: name, name, models: ["a", "b", "c", "d", "e", "f"].slice(0, ais), price, prices: [] };
};
const item = (...products: Product[]): Item => ({ slug: "x", label: "품목", question: "추천해 줘", questionSlug: "q", products });
const said = (i: Item, plan = DEFAULT_PLAN) => {
  const f = findingOf(i);
  const c = f && countFinding(f, plan, START);
  return c && [f.kind, c.more.product.name, c.more.count, c.less.product.name, c.less.count, c.title];
};

test("많이 추천한 제품과, 여러 AI가 추천한 더 싼 제품을 견준다", () => {
  const tablets = item(product("한 곳만", 1, 89_999), product("싼 것", 2, 198_000), product("인기", 6, 708_890), product("비싼 것", 3, 749_000));
  assert.deepEqual(said(tablets), ["popular", "인기", 14, "싼 것", 4, "AI가 더 많이 추천한 쪽은 10번 더 출근해야 해요"]);
});

test("추천한 AI 수가 같으면 더 많이 추천했다고 하지 않는다", () => {
  assert.equal(said(item(product("가", 3, 76_000), product("나", 3, 130_000, 169_999)))?.[5], "똑같이 AI 3곳이 추천했는데 출근 횟수는 달라요");
});

test("범위 가격끼리 횟수가 겹치면 아무 말도 하지 않는다", () => {
  const coffee = item(product("가", 3, 76_000), product("나", 3, 130_000, 169_999));
  assert.equal(said(coffee, { ...DEFAULT_PLAN, hoursByDay: [7, 0, 7, 0, 7, 0, 0] }), null); // 2번과 2~3번
  assert.equal(said(item(product("가", 2, 150_000), product("나", 5, 100_000, 199_999))), null); // 3번과 2~4번
});

test("범위 가격 때문에 횟수가 갈리면 차이를 숫자로 말하지 않는다", () => {
  const wide = item(product("가", 2, 40_000), product("나", 3, 100_000, 199_999));
  assert.equal(said(wide)?.[5], "AI가 더 많이 추천한 쪽이 출근도 더 많아요");
  // 4만 원대는 가장 싸도 비싸도 1번이라 차이가 분명하다
  assert.equal(said(item(product("가", 2, 40_000, 49_999), product("나", 5, 359_000)))?.[5], "AI가 더 많이 추천한 쪽은 6번 더 출근해야 해요");
});

test("두 곳 이상이 추천한 제품이 하나도 없을 때만 겹치지 않는다고 한다", () => {
  const apart = [product("가", 1, 23_900), { ...product("나", 1, 120_000, 129_999), models: ["b"] }];
  assert.equal(said(item(...apart))?.[5], "AI 2곳의 추천에 이름까지 겹치는 제품이 하나도 없어요");
  // 띄어쓰기와 대소문자만 다르면 같은 이름이다
  assert.equal(findingOf(item({ ...apart[0], name: "AULA F108 프로" }, { ...apart[1], name: "Aula F108프로" }))?.kind, "spread");
  // 답한 AI가 한 곳뿐이면 겹칠 수가 없다
  assert.equal(said(item(product("가", 1, 23_900), product("나", 1, 100_000, 199_999)))?.[5], "한 질문에 1번짜리와 최대 4번짜리를 함께 추천했어요");
  // 가격이 없는 제품이 겹쳐도 겹친 것이다
  assert.deepEqual(said(item(...apart, product("다", 2, null)))?.slice(0, 5), ["spread", "나", 3, "가", 1]);
});

test("견줄 것이 없거나 횟수가 같으면 아무 말도 하지 않는다", () => {
  assert.equal(findingOf(item(product("가", 3, 10_000), product("나", 3, null))), null);
  assert.equal(said(item(product("가", 2, 10_000), product("나", 3, 20_000))), null);
  assert.equal(said(item(product("가", 2, 10_000), product("나", 3, 900_000)), { ...DEFAULT_PLAN, wage: 0 }), null);
});

test("첫 화면에는 여러 AI가 추천한 제품끼리 차이가 가장 큰 품목을 고른다", () => {
  const pick = (items: Item[], plan = DEFAULT_PLAN) => biggestFinding(items.flatMap((i) => findingOf(i) ?? []), plan, START)?.slug;
  const small = { ...item(product("가", 2, 40_000), product("나", 3, 200_000)), slug: "small" };
  const big = { ...item(product("가", 2, 40_000), product("나", 3, 900_000)), slug: "big" };
  const spread = { ...item(product("가", 1, 40_000), product("나", 1, 9_000_000)), slug: "spread" };
  assert.equal(pick([small, spread, big]), "big");
  assert.equal(pick([spread]), "spread");
  // 모아 둔 돈으로 둘 다 살 수 있는 품목은 건너뛴다
  assert.equal(pick([small, spread, big], { ...DEFAULT_PLAN, saved: 1_000_000 }), "spread");
  assert.equal(pick([]), undefined);
});
