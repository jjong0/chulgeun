import type { WorkPlan } from "./shifts.ts";

export const MIN_WAGE_2027 = 10_700;
export const MAX_WON = 9_999_999;
export const MAX_PRICE = 99_999_999;

/** 근무표 입력값. 요일을 모두 꺼도 하루 근무시간을 잊지 않게 dayHours를 따로 둔다. */
export type PlanInput = WorkPlan & { dayHours: number };

export const DEFAULT_PLAN: PlanInput = {
  hoursByDay: [5, 0, 5, 0, 5, 0, 0],
  dayHours: 5,
  wage: MIN_WAGE_2027,
  saved: 0,
  includeHolidayPay: false,
};

const isHours = (h: unknown): h is number => typeof h === "number" && h >= 0 && h <= 12 && h * 2 === Math.round(h * 2);
const isWon = (n: unknown, max: number): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= max;

/** 저장된 값이 깨졌거나 옛 모양이면 기본값으로 돌아간다. */
export function parsePlan(raw: string | null): PlanInput {
  try {
    const p = JSON.parse(raw ?? "null");
    const ok =
      Array.isArray(p?.hoursByDay) &&
      p.hoursByDay.length === 7 &&
      p.hoursByDay.every(isHours) &&
      isHours(p.dayHours) &&
      p.dayHours >= 1 &&
      isWon(p.wage, MAX_WON) &&
      isWon(p.saved, MAX_PRICE) &&
      typeof p.includeHolidayPay === "boolean";
    return ok ? p : DEFAULT_PLAN;
  } catch {
    return DEFAULT_PLAN;
  }
}

export function toggleDay(plan: PlanInput, day: number): PlanInput {
  return { ...plan, hoursByDay: plan.hoursByDay.map((h, i) => (i === day ? (h > 0 ? 0 : plan.dayHours) : h)) };
}

/** 하루 근무시간을 1~12시간 사이에서 바꾸고 켜진 요일에 모두 적용한다. */
export function changeHours(plan: PlanInput, by: number): PlanInput {
  const dayHours = Math.min(12, Math.max(1, plan.dayHours + by));
  return { ...plan, dayHours, hoursByDay: plan.hoursByDay.map((h) => (h > 0 ? dayHours : 0)) };
}
