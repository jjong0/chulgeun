// 가격을 출근 횟수와 살 수 있는 날짜로 바꾼다. 규칙은 docs/spec.md의 "계산 규칙".
import { addDays, weekdayOf } from "./format.ts";

export type WorkPlan = {
  hoursByDay: number[]; // 월~일 7칸. 휴게시간은 뺀 시간
  wage: number;
  saved: number;
  includeHolidayPay: boolean;
};

export type Result =
  | { kind: "ready" } // 모아 둔 돈으로 지금 살 수 있음
  | { kind: "noWork" } // 근무일이나 시급이 없음
  | { kind: "tooFar" } // 10년 안에 살 수 없음
  | { kind: "ok"; count: number; date: string; shifts: Shift[] }; // 날짜는 모두 "2027-01-04" 형식

/** 출근 한 번. left는 그날 벌고도 모자란 돈이고, 마지막 출근에서는 0 이하가 된다. */
export type Shift = { date: string; left: number };

const MAX_DAYS = 3650;
export const HOLIDAY_PAY_MIN_HOURS = 15;

export const weekHours = (plan: WorkPlan) => plan.hoursByDay.reduce((sum, h) => sum + h, 0);

/** 한 주의 주휴수당. 주 15시간 미만이면 0원 */
export function holidayPay(plan: WorkPlan): number {
  const week = weekHours(plan);
  if (week < HOLIDAY_PAY_MIN_HOURS) return 0;
  return Math.floor((Math.min(week, 40) * 8 * plan.wage) / 40);
}

/** 그날 번 돈. 주휴수당은 그 주 마지막 근무일에 붙는다. 쉬는 날은 0원. 30분 단위라 0.5원이 생길 수 있어 반올림한다. */
export function payOn(date: string, plan: WorkPlan): number {
  const weekday = weekdayOf(date);
  const hours = plan.hoursByDay[weekday];
  if (!(hours > 0)) return 0;
  const last = weekday === plan.hoursByDay.findLastIndex((h) => h > 0);
  return Math.round(hours * plan.wage) + (last && plan.includeHolidayPay ? holidayPay(plan) : 0);
}

/**
 * start부터 근무일마다 번 돈을 더해 price에 처음 닿는 날을 찾는다.
 * start가 근무일이면 그날도 센다. 가격이 범위면 가장 비싼 값을 넣는다.
 */
export function countShifts(price: number, plan: WorkPlan, start: string): Result {
  const need = price - plan.saved;
  if (need <= 0) return { kind: "ready" };
  if (!(plan.wage > 0) || !(weekHours(plan) > 0)) return { kind: "noWork" };

  const shifts: Shift[] = [];
  let earned = 0;

  for (let i = 0; i < MAX_DAYS; i++) {
    const date = addDays(start, i);
    const pay = payOn(date, plan);
    if (pay === 0) continue;
    earned += pay;
    shifts.push({ date, left: need - earned });
    if (earned >= need) return { kind: "ok", count: shifts.length, date, shifts };
  }
  return { kind: "tooFar" };
}

/** 날짜가 나오지 않을 때 까닭과 할 일 */
export function whyNoDate(result: Result, plan: WorkPlan): string {
  if (result.kind === "ready") return "모아 둔 돈으로 지금 살 수 있어요.";
  if (result.kind === "tooFar") return "10년 넘게 걸려요. 근무시간을 늘리거나 더 싼 제품을 골라 보세요.";
  return weekHours(plan) > 0 ? "시급을 넣어 주세요." : "일하는 요일을 하나 이상 골라 주세요.";
}
