import { shortWon, weekdayOf } from "./format.ts";
import type { Shift } from "./shifts.ts";

/* 달은 "2027-01" 문자열로 다룬다. */

/** 달력에 놓는 요일 순서. 근무표는 월요일이 0이고, 달력은 일요일부터 시작한다. */
export const SUNDAY_FIRST = [6, 0, 1, 2, 3, 4, 5];

export const monthOf = (date: string) => date.slice(0, 7);

export function addMonths(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
}

/** 일요일부터 채운 한 달. 앞뒤 빈칸은 null이고 길이는 7의 배수다. */
export function monthCells(month: string): (string | null)[] {
  const [y, m] = month.split("-").map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const blanks = (weekdayOf(`${month}-01`) + 1) % 7;
  const cells = Array.from({ length: blanks + days }, (_, i) => (i < blanks ? null : `${month}-${String(i - blanks + 1).padStart(2, "0")}`));
  return [...cells, ...Array.from({ length: (7 - (cells.length % 7)) % 7 }, () => null)];
}

/** 달력 한 칸에 찍는 것. final은 사는 날, open은 도장을 찍을 빈자리 */
export type Mark = { kind: "work" | "final" | "stamped" | "open"; note: string; spoken: string; turn: number };

/** 앞으로 할 출근을 달력에 놓는다. turn은 그달에서 몇 번째로 찍히는지다. */
export function shiftMarks(shifts: Shift[], kind: "work" | "open"): Map<string, Mark> {
  let turn = 0;
  return new Map(
    shifts.map(({ date, left }, i) => {
      turn = i > 0 && monthOf(shifts[i - 1].date) === monthOf(date) ? turn + 1 : 1;
      const final = i === shifts.length - 1;
      return [date, { kind: final ? "final" : kind, note: final ? "사는 날" : shortWon(left), spoken: `출근 ${i + 1}번째,${final ? "" : " 남은 돈"}`, turn }];
    }),
  );
}

const EVERY_YEAR = ["01-01", "03-01", "05-01", "05-05", "06-06", "07-17", "08-15", "10-03", "10-09", "12-25"];
// 음력 명절과 대체공휴일은 해마다 달라 2027년 것만 적었다. 다음 해가 발표되면 더한다.
// 출처: 한국천문연구원 https://astro.kasi.re.kr/kor/life/post/calendarData?year=2027
const ONLY_THAT_YEAR = ["2027-02-06", "2027-02-07", "2027-02-08", "2027-02-09", "2027-05-03", "2027-05-13", "2027-07-19", "2027-08-16", "2027-09-14", "2027-09-15", "2027-09-16", "2027-10-04", "2027-10-11", "2027-12-27"];

/** 달력에 인쇄하는 날짜 색. 일요일과 공휴일은 빨강, 토요일은 파랑 */
export function inkOf(date: string): "red" | "blue" | "black" {
  const day = weekdayOf(date);
  if (day === 6 || EVERY_YEAR.includes(date.slice(5)) || ONLY_THAT_YEAR.includes(date)) return "red";
  return day === 5 ? "blue" : "black";
}
