// 실행: node --test lib/format.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { addDays, dateText, hoursText, priceText, shortWon } from "./format.ts";
import { DEFAULT_PLAN, changeHours, parsePlan, toggleDay } from "./plan.ts";

test("가격을 AI가 말한 모양으로 적는다", () => {
  assert.equal(priceText({ min: 359_000, max: 359_000 }), "359,000원");
  assert.equal(priceText({ min: 40_000, max: 49_999 }), "4만 원대");
  assert.equal(priceText({ min: 100_000, max: 199_999 }), "10만 원대");
  assert.equal(priceText({ min: 310_000, max: 319_999 }), "31만 원대");
  assert.equal(priceText({ min: 30_000, max: 49_999 }), "3만~4만 원대");
  assert.equal(priceText({ min: 100_000, max: 139_999 }), "10만~13만 원대");
  assert.equal(priceText({ min: 460_000, max: 499_999 }), "46만~49만 원대");
});

test("날짜와 시간을 읽기 쉽게 적는다", () => {
  assert.equal(dateText("2027-01-18", "2027-01-04"), "1월 18일 월요일");
  assert.equal(dateText("2027-01-08", "2026-12-24"), "1월 8일 금요일");
  assert.equal(dateText("2028-01-07", "2027-01-04"), "2028년 1월 7일 금요일");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(hoursText(5), "5시간");
  assert.equal(hoursText(4.5), "4시간 30분");
});

test("달력 칸에는 돈을 짧게 적는다", () => {
  assert.deepEqual([273_400, 80_000, 9_000, 7_726_500, 53_500].map(shortWon), ["27.3만", "8만", "9,000", "772.7만", "5.4만"]);
});

test("저장된 근무표가 깨졌으면 기본값을 쓴다", () => {
  const saved = { ...DEFAULT_PLAN, wage: 12_000 };
  assert.deepEqual(parsePlan(JSON.stringify(saved)), saved);
  for (const bad of [null, "", "{", "[]", "null", JSON.stringify({ ...saved, hoursByDay: [5, 5] }), JSON.stringify({ ...saved, wage: -1 }), JSON.stringify({ ...saved, wage: "10700" })])
    assert.deepEqual(parsePlan(bad), DEFAULT_PLAN);
});

test("요일을 모두 껐다 켜도 하루 근무시간을 기억한다", () => {
  let p = changeHours(DEFAULT_PLAN, 0.5);
  assert.deepEqual(p.hoursByDay, [5.5, 0, 5.5, 0, 5.5, 0, 0]);
  for (const d of [0, 2, 4]) p = toggleDay(p, d);
  assert.deepEqual(p.hoursByDay, [0, 0, 0, 0, 0, 0, 0]);
  assert.equal(toggleDay(p, 6).hoursByDay[6], 5.5);
  assert.equal(changeHours({ ...DEFAULT_PLAN, dayHours: 12 }, 0.5).dayHours, 12);
  assert.equal(changeHours({ ...DEFAULT_PLAN, dayHours: 1 }, -0.5).dayHours, 1);
});
