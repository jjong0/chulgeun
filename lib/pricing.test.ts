// 실행: node --test lib/pricing.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { countText, disagrees, parsePrices, priceOf, saidBy, type Product } from "./pricing.ts";

const quote = (modelId: string, min: number, max: number) => ({ modelId, model: modelId, quote: "", min, max });
const product = (over: Partial<Product> = {}): Product => ({ entityId: "p", name: "나폰", models: ["a"], price: null, prices: [], ...over });
const range = product({ price: { ...quote("a", 40_000, 49_999), needsReview: true }, prices: [quote("a", 40_000, 49_999)] });
const ok = (count: number) => ({ kind: "ok" as const, count, date: "", shifts: [] });

test("내가 넣은 가격을 먼저 쓰고, 지우면 AI 가격으로 돌아간다", () => {
  assert.deepEqual(priceOf(range, {}), { min: 40_000, max: 49_999, mine: false });
  assert.deepEqual(priceOf(range, { p: 45_000 }), { min: 45_000, max: 45_000, mine: true });
  assert.equal(priceOf(product(), {}), null);
  assert.deepEqual(priceOf(product(), { p: 329_000 }), { min: 329_000, max: 329_000, mine: true });
});

test("범위 가격에만 최대를 붙인다", () => {
  assert.equal(countText({ min: 40_000, max: 49_999, mine: false }, ok(1)), "최대 1번");
  assert.equal(countText({ min: 45_000, max: 45_000, mine: true }, ok(1)), "1번");
  assert.equal(countText({ min: 40_000, max: 49_999, mine: false }, { kind: "ready" }), "0번");
  assert.equal(countText({ min: 40_000, max: 49_999, mine: false }, { kind: "noWork" }), "-");
});

test("한 AI가 여러 번 말하면 좁은 값을 쓰고, AI끼리 크게 다르면 알린다", () => {
  const p = product({ prices: [quote("a", 700_000, 799_999), quote("a", 708_890, 708_890), quote("b", 724_000, 724_000)] });
  assert.deepEqual(saidBy(p).map((q) => q.max), [708_890, 724_000]);
  assert.equal(disagrees(p), false);
  assert.equal(disagrees(product({ prices: [quote("a", 749_000, 749_000), quote("b", 529_000, 529_000)] })), true);
});

test("저장된 가격이 깨졌으면 쓸 수 있는 값만 남긴다", () => {
  for (const bad of [null, "", "{", "[1]", "3"]) assert.deepEqual(parsePrices(bad), {});
  assert.deepEqual(parsePrices('{"a":1000,"b":-1,"c":"5","d":0}'), { a: 1000 });
});
