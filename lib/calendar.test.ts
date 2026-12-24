// 실행: node --test lib/calendar.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { addMonths, inkOf, monthCells } from "./calendar.ts";

test("한 달을 일요일부터 채운다", () => {
  const jan = monthCells("2027-01"); // 1월 1일은 금요일
  assert.deepEqual(jan.slice(0, 7), [null, null, null, null, null, "2027-01-01", "2027-01-02"]);
  assert.equal(jan.length, 42);
  assert.equal(monthCells("2028-02").filter(Boolean).length, 29);
  assert.equal(monthCells("2026-02").length, 28); // 일요일에 시작해 딱 네 줄인 달
});

test("해를 넘겨 달을 센다", () => {
  assert.equal(addMonths("2026-12", 1), "2027-01");
  assert.equal(addMonths("2027-01", -1), "2026-12");
  assert.equal(addMonths("2027-01", 14), "2028-03");
});

test("2027년 빨간 날은 정부가 발표한 72일이다", () => {
  const year = Array.from({ length: 12 }, (_, i) => monthCells(addMonths("2027-01", i))).flat().filter((d) => d !== null);
  assert.equal(year.length, 365);
  assert.equal(year.filter((d) => inkOf(d) === "red").length, 72);
  assert.deepEqual(["2027-01-01", "2027-01-02", "2027-01-04", "2026-12-25"].map(inkOf), ["red", "blue", "black", "red"]);
});
