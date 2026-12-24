import { addDays } from "./format.ts";
import { MAX_PRICE, type PlanInput } from "./plan.ts";
import { isQuestion, type Product, type Question } from "./pricing.ts";
import { countShifts, payOn, type Result } from "./shifts.ts";

/**
 * "이걸로 할래"로 고른 제품과 출근 도장. 검색한 제품은 data/latest.json에 없으므로 이름과 AI 가격도 함께 남긴다.
 * 도장으로 번 돈은 근무표의 "모아 둔 돈"에 바로 더해, 모든 화면이 같은 돈에서 센다.
 */
export type Goal = {
  entityId: string;
  name: string;
  price: { min: number; max: number } | null;
  questions: Question[]; // 가격과 추천이 나온 GenRank 질문. 직접 넣은 물건이면 비어 있다
  weekStart: string; // 그 답변을 측정한 주
  since: string; // 처음 고른 날. 이날부터 도장을 찍을 수 있다
  stamps: Record<string, number>; // 날짜마다 찍을 때 모아 둔 돈에 더한 돈
};

type Stamps = Goal["stamps"];

const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && addDays(v, 0) === v;

const cleanStamps = (v: unknown): Stamps =>
  Object.fromEntries(Object.entries(v ?? {}).filter((e): e is [string, number] => isDate(e[0]) && Number.isInteger(e[1]) && (e[1] as number) >= 0));

export function parseStamps(raw: string | null): Stamps {
  try {
    return cleanStamps(JSON.parse(raw ?? "null"));
  } catch {
    return {};
  }
}

export function parseGoal(raw: string | null): Goal | null {
  try {
    const g = JSON.parse(raw ?? "null");
    if (typeof g?.entityId !== "string" || typeof g?.name !== "string" || !isDate(g?.since)) return null;
    const price = g.price?.min > 0 && g.price?.max >= g.price.min ? { min: g.price.min, max: g.price.max } : null;
    return { entityId: g.entityId, name: g.name, price, questions: Array.isArray(g.questions) ? g.questions.filter(isQuestion) : [], weekStart: isDate(g.weekStart) ? g.weekStart : "", since: g.since, stamps: cleanStamps(g.stamps) };
  } catch {
    return null;
  }
}

/** 제품을 고른다. 다른 제품으로 바꿔도 그동안 찍은 도장은 남는다. kept는 오늘 비운 도장판에 있던 오늘 도장이다. */
export const choose = ({ entityId, name, price }: Product, { questions, weekStart }: Pick<Goal, "questions" | "weekStart">, before: Goal | null, today: string, kept: Stamps = {}): Goal => ({
  entityId,
  name,
  price: price && { min: price.min, max: price.max },
  questions,
  weekStart,
  since: before?.since ?? today,
  stamps: before?.stamps ?? onlyOn(today, kept),
});

/** 도장판을 비워도 오늘 도장은 따로 남겨, 같은 날 새 제품을 골랐을 때 오늘 번 돈을 두 번 더하지 않게 한다. */
export const onlyOn = (date: string, stamps: Stamps): Stamps => (date in stamps ? { [date]: stamps[date] } : {});

export const canStamp = (goal: Goal, date: string, today: string) => date in goal.stamps || (date >= goal.since && date <= today);

/** 도장 하나를 찍거나 지운다. 쉬는 날에 찍으면 하루 근무시간만큼 번 것으로 본다. */
export function toggleStamp(goal: Goal, plan: PlanInput, date: string): { goal: Goal; plan: PlanInput } {
  const { [date]: earned, ...rest } = goal.stamps;
  if (earned !== undefined) return { goal: { ...goal, stamps: rest }, plan: { ...plan, saved: Math.max(0, plan.saved - earned) } };
  const pay = Math.min(MAX_PRICE - plan.saved, payOn(date, plan) || Math.round(plan.dayHours * plan.wage));
  return { goal: { ...goal, stamps: { ...goal.stamps, [date]: pay } }, plan: { ...plan, saved: plan.saved + pay } };
}

/** 앞으로 남은 출근. 고른 날에는 첫 화면과 같게 다음 날부터 세고, 그 뒤로는 오늘 도장을 찍기 전이면 오늘부터 센다. */
export function countLeft(price: number, goal: Goal, plan: PlanInput, today: string): Result {
  const todayDone = today in goal.stamps || today <= goal.since;
  return countShifts(price, plan, todayDone ? addDays(today, 1) : today);
}
