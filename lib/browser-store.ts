"use client";

import { useSyncExternalStore } from "react";
import { parseGoal, parseStamps, type Goal } from "./goal.ts";
import { DEFAULT_PLAN, parsePlan } from "./plan.ts";
import { parseLookup, parsePrices, type Lookup, type MyPrices } from "./pricing.ts";

/** localStorage 값 하나를 React 상태처럼 쓴다. 저장이 막힌 브라우저에서는 탭을 닫을 때까지만 기억한다. */
function createStore<T>(key: string, parse: (raw: string | null) => T, serverValue: T) {
  const listeners = new Set<() => void>();
  let raw: string | null | undefined;
  let value = serverValue;
  let blocked = false;

  const read = () => {
    if (blocked) return value;
    try {
      const next = window.localStorage.getItem(key);
      if (next !== raw) {
        raw = next;
        value = parse(next);
      }
    } catch {
      blocked = true;
    }
    return value;
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    window.addEventListener("storage", listener); // 다른 탭에서 바꾼 값
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", listener);
    };
  };
  /** 화면이 다시 그려지기 전에 연달아 눌러도 앞의 변경을 잃지 않게, 지금 저장된 값에서 바꾼다. */
  const update = (change: (current: T) => T) => {
    const next = change(read());
    try {
      window.localStorage.setItem(key, JSON.stringify(next));
    } catch {
      blocked = true;
      value = next;
    }
    listeners.forEach((listener) => listener());
  };
  return { use: () => [useSyncExternalStore(subscribe, read, () => serverValue), update] as const };
}

export const planStore = createStore("chulgeun:plan", parsePlan, DEFAULT_PLAN);
export const goalStore = createStore<Goal | null>("chulgeun:goal", parseGoal, null);
/** 오늘 비운 도장판에 있던 오늘 도장 */
export const keptStore = createStore<Goal["stamps"]>("chulgeun:kept", parseStamps, {});
export const lookupStore = createStore<Lookup | null>("chulgeun:lookup", parseLookup, null);
export const priceStore = createStore<MyPrices>("chulgeun:prices", parsePrices, {});

const TODAY = "chulgeun:today";
/** 열어 둔 탭에서 날이 바뀌면 다시 그린다. */
const watchToday = (listener: () => void) => {
  const events = ["focus", "pageshow", TODAY];
  events.forEach((e) => window.addEventListener(e, listener));
  document.addEventListener("visibilitychange", listener);
  const timer = setInterval(listener, 30_000);
  return () => {
    events.forEach((e) => window.removeEventListener(e, listener));
    document.removeEventListener("visibilitychange", listener);
    clearInterval(timer);
  };
};
const readToday = () => {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
};

/** 쓰는 사람의 오늘 날짜. 미리 만들어 둔 HTML에는 날짜를 넣지 않으려고 처음에는 null이다. */
export const useToday = () => useSyncExternalStore<string | null>(watchToday, readToday, () => null);

/** 누르는 순간에도 화면의 날짜가 오늘인지 본다. 자정을 넘겼으면 화면을 새 날짜로 다시 그린다. */
export function stillToday(date: string): boolean {
  if (readToday() === date) return true;
  window.dispatchEvent(new Event(TODAY));
  return false;
}
