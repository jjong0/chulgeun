"use client";

import { planStore } from "@/lib/browser-store";
import { SUNDAY_FIRST } from "@/lib/calendar";
import { WEEKDAYS } from "@/lib/format";
import { toggleDay } from "@/lib/plan";
import styles from "./weekdays.module.css";

/** 달력의 요일 줄이면서 일하는 요일을 고르는 단추 */
export function Weekdays({ labelledBy }: { labelledBy: string }) {
  const [plan, updatePlan] = planStore.use();
  return (
    <div className={styles.days} role="group" aria-labelledby={labelledBy}>
      {SUNDAY_FIRST.map((day) => (
        <button
          key={day}
          type="button"
          className={styles.day}
          data-ink={day === 6 ? "red" : day === 5 ? "blue" : "black"}
          aria-label={`${WEEKDAYS[day]}요일`}
          aria-pressed={plan.hoursByDay[day] > 0}
          onClick={() => updatePlan((p) => toggleDay(p, day))}
        >
          {WEEKDAYS[day]}
        </button>
      ))}
    </div>
  );
}
