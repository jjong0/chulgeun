// 실행: node --test lib/goal.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { canStamp, choose, countLeft, onlyOn, parseGoal, parseStamps, toggleStamp, type Goal } from "./goal.ts";
import { DEFAULT_PLAN, MAX_PRICE, parsePlan } from "./plan.ts";
import type { Product } from "./pricing.ts";

// 월·수·금 5시간, 10,700원이면 하루 53,500원. 2027-01-04는 월요일
const goal: Goal = { entityId: "a", name: "버즈4 프로", price: { min: 359_000, max: 359_000 }, questions: [{ text: "무선 이어폰 추천해 줘", slug: "electronics-audio-best-general" }], weekStart: "2026-12-20", since: "2027-01-03", stamps: {} };
const left = (g: Goal, plan: typeof DEFAULT_PLAN, today: string) => {
  const r = countLeft(359_000, g, plan, today);
  return r.kind === "ok" ? [r.count, r.date] : r.kind;
};

test("저장된 도장판이 깨졌으면 버린다", () => {
  const saved = { ...goal, stamps: { "2027-01-04": 53_500 } };
  assert.deepEqual(parseGoal(JSON.stringify(saved)), saved);
  const own = { entityId: "my:가방", name: "가방", price: null, questions: [], weekStart: "", since: "2027-01-03", stamps: {} };
  assert.deepEqual(parseGoal(JSON.stringify(own)), own);
  const older = { ...saved, questions: undefined, weekStart: undefined }; // 출처를 남기기 전에 저장한 도장판도 도장을 잃지 않는다
  assert.deepEqual(parseGoal(JSON.stringify(older)), { ...saved, questions: [], weekStart: "" });
  assert.deepEqual(parseGoal(JSON.stringify({ ...saved, questions: [{ text: 1 }, null], weekStart: "어제" })), { ...saved, questions: [], weekStart: "" });
  assert.deepEqual(parseGoal(JSON.stringify({ ...goal, stamps: { "2027-01-04": 53_500, "2027-02-31": 1, 어제: 1, "2027-01-06": "1" } }))?.stamps, { "2027-01-04": 53_500 });
  for (const bad of [null, "", "{", "[]", "null", '{"item":"earphones"}', '{"item":"earphones","entityId":"a"}', '{"entityId":"a","name":"b","price":null}', JSON.stringify({ ...goal, since: "2027-13-01" })])
    assert.equal(parseGoal(bad), null);
});

test("도장을 찍으면 남은 출근이 줄고 살 수 있는 날은 그대로다", () => {
  assert.deepEqual(left(goal, DEFAULT_PLAN, "2027-01-03"), [7, "2027-01-18"]);
  assert.deepEqual(left(goal, DEFAULT_PLAN, "2027-01-04"), [7, "2027-01-18"]);
  const done = toggleStamp(goal, DEFAULT_PLAN, "2027-01-04");
  assert.equal(done.plan.saved, 53_500);
  assert.deepEqual(left(done.goal, done.plan, "2027-01-04"), [6, "2027-01-18"]);
});

test("출근을 빠지면 살 수 있는 날이 밀린다", () => {
  assert.deepEqual(left(goal, DEFAULT_PLAN, "2027-01-05"), [7, "2027-01-20"]);
});

test("일곱 번 찍으면 살 수 있다", () => {
  let now = { goal, plan: DEFAULT_PLAN };
  for (const d of ["04", "06", "08", "11", "13", "15", "18"]) now = toggleStamp(now.goal, now.plan, `2027-01-${d}`);
  assert.equal(now.plan.saved, 374_500);
  assert.equal(left(now.goal, now.plan, "2027-01-18"), "ready");
});

test("찍은 도장을 지우면 찍을 때 번 돈만큼만 뺀다", () => {
  const done = toggleStamp(goal, DEFAULT_PLAN, "2027-01-04");
  const raised = { ...done.plan, wage: 20_000 }; // 그 뒤에 시급을 고쳐도
  assert.deepEqual(toggleStamp(done.goal, raised, "2027-01-04"), { goal, plan: { ...raised, saved: 0 } });
  assert.equal(toggleStamp(done.goal, { ...done.plan, saved: 10_000 }, "2027-01-04").plan.saved, 0); // 모아 둔 돈을 줄여 적었어도 음수가 되지 않는다
});

test("쉬는 날에 찍으면 하루 근무시간만큼, 주 마지막 근무일에는 주휴수당까지 번다", () => {
  assert.equal(toggleStamp(goal, DEFAULT_PLAN, "2027-01-05").goal.stamps["2027-01-05"], 53_500);
  const plan = { ...DEFAULT_PLAN, includeHolidayPay: true };
  assert.equal(toggleStamp(goal, plan, "2027-01-08").goal.stamps["2027-01-08"], 53_500 + 32_100);
  assert.equal(toggleStamp(goal, plan, "2027-01-09").goal.stamps["2027-01-09"], 53_500);
});

test("고른 날부터 오늘까지만 찍을 수 있다", () => {
  assert.deepEqual(["2027-01-02", "2027-01-03", "2027-01-05", "2027-01-06"].map((d) => canStamp(goal, d, "2027-01-05")), [false, true, true, false]);
});

test("제품을 바꿔도 도장과 고른 날은 남고 출처는 새 제품의 것으로 바뀐다", () => {
  const from = { questions: [{ text: "가성비 이어폰", slug: "b" }], weekStart: "2027-01-03" };
  const { goal: before } = toggleStamp(goal, DEFAULT_PLAN, "2027-01-04");
  const other: Product = { entityId: "b", name: "버즈3 FE", models: [], price: null, prices: [] };
  assert.deepEqual(choose(other, from, before, "2027-01-05"), { ...before, ...from, entityId: "b", name: "버즈3 FE", price: null });
  assert.deepEqual(choose(other, from, null, "2027-01-05"), { ...from, entityId: "b", name: "버즈3 FE", price: null, since: "2027-01-05", stamps: {} });
});

test("시급과 시간이 0.5원으로 떨어져도 저장한 근무표와 도장이 남는다", () => {
  const plan = { ...DEFAULT_PLAN, hoursByDay: [5.5, 0, 0, 0, 5.5, 0, 0], dayHours: 5.5, wage: 10_855, saved: 200_000 };
  for (const date of ["2027-01-04", "2027-01-05"]) {
    const done = toggleStamp(goal, plan, date);
    assert.equal(done.plan.saved, 259_703);
    assert.deepEqual(parsePlan(JSON.stringify(done.plan)), done.plan);
    assert.deepEqual(parseGoal(JSON.stringify(done.goal)), done.goal);
  }
});

test("도장판을 비운 날 새 제품을 골라도 오늘 번 돈을 두 번 더하지 않는다", () => {
  const { goal: before } = toggleStamp(toggleStamp(goal, DEFAULT_PLAN, "2027-01-04").goal, DEFAULT_PLAN, "2027-01-06");
  const kept = parseStamps(JSON.stringify(onlyOn("2027-01-06", before.stamps)));
  const other: Product = { entityId: "b", name: "버즈3 FE", models: [], price: null, prices: [] };
  assert.deepEqual(choose(other, goal, null, "2027-01-06", kept).stamps, { "2027-01-06": 53_500 });
  assert.deepEqual(choose(other, goal, null, "2027-01-07", kept).stamps, {});
  assert.deepEqual(parseStamps("{"), {});
});

test("큰돈을 모아도 저장된 근무표가 초기화되지 않는다", () => {
  const rich = toggleStamp(goal, { ...DEFAULT_PLAN, saved: MAX_PRICE - 1 }, "2027-01-04").plan;
  assert.equal(rich.saved, MAX_PRICE);
  const almost = toggleStamp(goal, { ...DEFAULT_PLAN, saved: MAX_PRICE - 1 }, "2027-01-04");
  assert.equal(toggleStamp(almost.goal, almost.plan, "2027-01-04").plan.saved, MAX_PRICE - 1);
  assert.deepEqual(parsePlan(JSON.stringify(rich)), rich);
});
