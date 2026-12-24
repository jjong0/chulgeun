// 실행: node --test lib/shifts.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { countShifts, holidayPay, type WorkPlan } from "./shifts.ts";

const START = "2027-01-04"; // 월요일
const plan = (over: Partial<WorkPlan> = {}): WorkPlan => ({
  hoursByDay: [5, 0, 5, 0, 5, 0, 0],
  wage: 10_700,
  saved: 0,
  includeHolidayPay: false,
  ...over,
});
const brief = (price: number, p: WorkPlan, start = START) => {
  const r = countShifts(price, p, start);
  return r.kind === "ok" ? [r.count, r.date] : r.kind;
};

// docs/spec.md의 검산 표 그대로
const TABLE: [price: number, count: number, date: string, countWithPay: number, dateWithPay: string][] = [
  [49_999, 1, "2027-01-04", 1, "2027-01-04"],
  [199_999, 4, "2027-01-11", 4, "2027-01-11"],
  [359_000, 7, "2027-01-18", 6, "2027-01-15"],
  [429_000, 9, "2027-01-22", 7, "2027-01-18"],
];
for (const [price, count, date, countWithPay, dateWithPay] of TABLE) {
  test(`검산 표: ${price.toLocaleString("ko-KR")}원`, () => {
    assert.deepEqual(brief(price, plan()), [count, date]);
    assert.deepEqual(brief(price, plan({ includeHolidayPay: true })), [countWithPay, dateWithPay]);
  });
}

test("딱 맞게 벌면 그날 살 수 있고, 1원 모자라면 다음 근무일이다", () => {
  assert.deepEqual(brief(53_500, plan()), [1, "2027-01-04"]);
  assert.deepEqual(brief(53_501, plan()), [2, "2027-01-06"]);
});

test("모아 둔 돈을 빼고, 이미 충분하면 지금 살 수 있다", () => {
  assert.deepEqual(brief(359_000, plan({ saved: 305_500 })), [1, "2027-01-04"]);
  assert.equal(brief(359_000, plan({ saved: 359_000 })), "ready");
  assert.equal(brief(359_000, plan({ saved: 400_000, hoursByDay: [0, 0, 0, 0, 0, 0, 0] })), "ready");
});

test("쉬는 날에 시작하면 다음 근무일부터 센다", () => {
  assert.deepEqual(brief(50_000, plan(), "2027-01-05"), [1, "2027-01-06"]);
  assert.deepEqual(brief(50_000, plan({ hoursByDay: [0, 0, 0, 0, 0, 0, 5] })), [1, "2027-01-10"]); // 일요일 근무
});

test("요일마다 시간이 다르고 30분 단위여도 계산한다", () => {
  // 월 2.5시간 26,750원 + 토 8시간 85,600원 = 112,350원
  const p = plan({ hoursByDay: [2.5, 0, 0, 0, 0, 8, 0] });
  assert.deepEqual(brief(112_350, p), [2, "2027-01-09"]);
  assert.deepEqual(brief(112_351, p), [3, "2027-01-11"]);
});

test("주휴수당은 주 15시간부터, 최대 40시간까지다", () => {
  assert.equal(holidayPay(plan()), 32_100);
  assert.equal(holidayPay(plan({ hoursByDay: [5, 0, 5, 0, 4.5, 0, 0] })), 0);
  assert.equal(holidayPay(plan({ hoursByDay: [10, 10, 10, 10, 10, 0, 0] })), 85_600);
  const short = { hoursByDay: [5, 0, 5, 0, 0, 0, 0] };
  assert.deepEqual(brief(359_000, plan({ ...short, includeHolidayPay: true })), brief(359_000, plan(short)));
});

test("근무일이나 시급이 없거나 너무 오래 걸리면 횟수를 내지 않는다", () => {
  assert.equal(brief(50_000, plan({ hoursByDay: [0, 0, 0, 0, 0, 0, 0] })), "noWork");
  assert.equal(brief(50_000, plan({ wage: 0 })), "noWork");
  assert.equal(brief(7_780_000, plan({ wage: 1 })), "tooFar");
});

test("출근할 때마다 날짜와 남은 돈을 함께 준다", () => {
  const rows = (p: WorkPlan) => {
    const r = countShifts(199_999, p, START);
    return r.kind === "ok" ? r.shifts.map((s) => [s.date, s.left]) : r.kind;
  };
  assert.deepEqual(rows(plan()), [["2027-01-04", 146_499], ["2027-01-06", 92_999], ["2027-01-08", 39_499], ["2027-01-11", -14_001]]);
  // 주휴수당 32,100원은 그 주 마지막 근무일에 더하고, 모아 둔 돈은 처음부터 뺀다.
  assert.deepEqual(rows(plan({ includeHolidayPay: true, saved: 10_000 })), [["2027-01-04", 136_499], ["2027-01-06", 82_999], ["2027-01-08", -2_601]]);
});
