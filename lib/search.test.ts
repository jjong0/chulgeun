import test from "node:test";
import assert from "node:assert/strict";
import { createLimiter } from "./limit.ts";
import { ownLookup, parseLookup, swapTo } from "./pricing.ts";
import { candidates, cleanQuery, savedCandidates, savedLookup, toLookup, topQuestions, type ApiEntity } from "./search.ts";

const entity = (id: string, name: string, more: Partial<ApiEntity> = {}): ApiEntity => ({
  id,
  name,
  categories: [{ key: "products-electronics", name_ko: "전자기기" }],
  score_summary: { questions: 1 },
  match: { kind: "name", score: 0.9 },
  ...more,
});
const names = (list: ApiEntity[]) => candidates(list).map((c) => c.name);

test("검색 결과에서 살 수 있는 제품만 남긴다", () => {
  assert.deepEqual(
    names([
      entity("1", "갤럭시 S26"),
      entity("2", "삼성 갤럭시 S26 시리즈"),
      entity("3", "데켄스 갤럭시 S26 울트라 플러스 카메라보호 핑거링 카드수납 케이스 M912"),
      entity("4", "갤럭시 S26 FE", { score_summary: { questions: 0 } }),
      entity("5", "마마 운동화 빨래방 2호점", { categories: [{ key: "services-home", name_ko: "생활" }] }),
      entity("6", "고프로"),
    ]),
    ["갤럭시 S26"],
  );
});

test("같은 제품의 다른 표기는 많이 추천된 것 하나로 묶는다", () => {
  const found = candidates([
    entity("a", "에어팟 프로 3세대"),
    entity("b", "Apple AirPods Pro 3", { score_summary: { questions: 5 }, match: { kind: "alias", score: 0.85 } }),
  ]);
  assert.deepEqual(found.map((c) => [c.id, c.name]), [["b", "애플 에어팟 프로 3"]]);
});

test("소리만 비슷한 제품은 이름이 맞는 제품이 없을 때만 보인다", () => {
  const near = entity("n", "다이슨 V12", { match: { kind: "semantic", score: 0.61 } });
  assert.deepEqual(names([near]), ["다이슨 V12"]);
  assert.deepEqual(names([near, entity("x", "다이슨 V15")]), ["다이슨 V15"]);
  assert.deepEqual(names([entity("w", "WorkPro 200", { match: { kind: "sound", score: 0.53 } })]), []);
});

const question = (slug: string, inclusion: number, status = "active") => ({ slug, text: `${slug}?`, status, inclusion_rate_4w: inclusion });
const result = (slug: string, response_text: string, entities: { id: string; name: string }[]) => ({
  question: { slug, text: `${slug}?` },
  week_start: "2026-12-20",
  models: [{ model_id: "m", name: "GPT" }],
  responses: [{ model_id: "m", status: "ok", response_text, entities }],
});

test("많이 추천된 질문부터 세 개만 읽는다", () => {
  const questions = [question("a", 0.1), question("b", 0.5), question("old", 0.9, "retired"), question("c", 0.3), question("d", 0.2), question("e", 0.05)];
  assert.deepEqual(topQuestions({ entity: entity("1", "X 1"), questions }), ["b", "c", "d"]);
});

test("별명으로 부른 가격을 찾고 같은 질문의 다른 제품을 붙인다", () => {
  const detail = { entity: entity("s2", "Switch 2", { aliases: ["닌텐도 스위치 2"] }) };
  const others = [{ id: "s2", name: "Switch 2" }, { id: "oled", name: "닌텐도 스위치 (OLED)" }];
  const lookup = toLookup(
    detail,
    { results: [result("gift", "닌텐도 스위치 2를 추천해요.", others), result("family", "스위치 2 권장소비자가는 75만 8천 원이에요. 부담되면 스위치 OLED(46만 5천 원)도 있어요.", others)] },
    ["family", "gift"],
  );
  assert.equal(lookup.product.name, "스위치 2");
  assert.equal(lookup.product.price?.max, 758000);
  assert.deepEqual(lookup.others.map((p) => [p.entityId, p.price?.max]), [["oled", 465000]]);
  assert.deepEqual(lookup.questions.map((q) => q.slug), ["family"]);
  assert.equal(lookup.weekStart, "2026-12-20");
  assert.deepEqual(parseLookup(JSON.stringify(lookup)), lookup);
});

test("숫자가 빠진 별명으로 다른 세대의 가격을 가져오지 않는다", () => {
  const detail = { entity: entity("17", "아이폰 17 프로 맥스", { aliases: ["프로 맥스"] }) };
  const lookup = toLookup(detail, { results: [result("phone", "아이폰 16 프로 맥스는 190만 원이에요.", [])] }, ["phone"]);
  assert.equal(lookup.product.price, null);
  assert.deepEqual(lookup.questions.map((q) => q.slug), ["phone"]);
});

test("한도가 차면 미리 받아 둔 제품에서 찾는다", () => {
  const product = { entityId: "id", name: "소니 WF-1000XM6", models: ["GPT"], price: null, prices: [] };
  const items = [{ slug: "earphones", label: "무선 이어폰", question: "추천?", questionSlug: "q", products: [product] }];
  assert.deepEqual(savedCandidates(items, "sony wf"), [{ id: "id", name: "소니 WF-1000XM6", category: "무선 이어폰" }]);
  assert.equal(savedLookup(items, "2026-12-20", "id")?.product, product);
  assert.equal(savedLookup(items, "2026-12-20", "없음"), null);
});

test("검색어를 다듬고, 함께 추천된 제품으로 바꾸고, 깨진 저장값은 버린다", () => {
  assert.equal(cleanQuery("  에어팟   Pro "), "에어팟 pro");
  assert.equal(cleanQuery(null), "");
  const own = ownLookup("가방");
  const swapped = swapTo({ ...own, others: [{ ...own.product, entityId: "b", name: "지갑" }] }, "b");
  assert.deepEqual([swapped.product.name, swapped.others.map((p) => p.name)], ["지갑", ["가방"]]);
  // 바꾼 제품의 출처는 그 가격이 나온 질문뿐이고, 돌아오면 처음 질문들이 되살아난다
  const [q1, q2] = [{ text: "1", slug: "1" }, { text: "2", slug: "2" }];
  const there = swapTo({ ...own, questions: [q1, q2], othersFrom: q1, others: [{ ...own.product, entityId: "b" }] }, "b");
  assert.deepEqual(there.questions, [q1]);
  assert.deepEqual(parseLookup(JSON.stringify(there)), there);
  assert.deepEqual(swapTo(there, own.product.entityId).questions, [q1, q2]);
  assert.equal(parseLookup(JSON.stringify({ ...there, origin: null })), null);
  for (const raw of [null, "{", "[]", '{"product":{}}', '{"product":null}']) assert.equal(parseLookup(raw), null);
});

test("한 사람이 창 안에서 정한 횟수까지만 부른다", () => {
  const allow = createLimiter(2, 1000);
  assert.deepEqual([allow("a", 0), allow("a", 10), allow("a", 20), allow("b", 20), allow("a", 1005)], [true, true, false, true, true]);
});
