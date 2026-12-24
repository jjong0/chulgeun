"use client";

import { useState } from "react";
import { planStore } from "@/lib/browser-store";
import { hoursText, won } from "@/lib/format";
import { MAX_PRICE, MAX_WON, MIN_WAGE_2027, changeHours } from "@/lib/plan";
import { HOLIDAY_PAY_MIN_HOURS, weekHours } from "@/lib/shifts";
import form from "./form.module.css";
import styles from "./plan-form.module.css";
import { Weekdays } from "./weekdays";

/** 근무표 입력. 값은 브라우저에 저장되어 모든 화면이 함께 쓴다. 달력이 있는 화면에서는 달력에서 요일을 고르므로 days를 끈다. */
export function PlanForm({ days = true }: { days?: boolean }) {
  const [plan, updatePlan] = planStore.use();
  const week = weekHours(plan);

  return (
    <div>
      {days && (
        <div className={form.row}>
          <span className={form.label} id="days">
            일하는 요일
          </span>
          <Weekdays labelledBy="days" />
        </div>
      )}

      <div className={form.row}>
        <span className={form.label} id="hours">
          하루 근무
        </span>
        <div className={styles.stepper} role="group" aria-labelledby="hours">
          <output className={styles.hours}>{hoursText(plan.dayHours)}</output>
          <button type="button" aria-label="30분 줄이기" disabled={plan.dayHours <= 1} onClick={() => updatePlan((p) => changeHours(p, -0.5))}>
            −
          </button>
          <button type="button" aria-label="30분 늘리기" disabled={plan.dayHours >= 12} onClick={() => updatePlan((p) => changeHours(p, 0.5))}>
            +
          </button>
        </div>
      </div>

      <WonField
        id="wage"
        label="시급"
        hint={plan.wage === MIN_WAGE_2027 ? "2027년 최저임금" : undefined}
        value={plan.wage}
        max={MAX_WON}
        onChange={(wage) => updatePlan((p) => ({ ...p, wage }))}
      />
      <WonField id="saved" label="모아 둔 돈" value={plan.saved} max={MAX_PRICE} onChange={(saved) => updatePlan((p) => ({ ...p, saved }))} />

      {week >= HOLIDAY_PAY_MIN_HOURS && (
        <div className={form.row}>
          <span className={form.label} aria-hidden="true">
            주휴 수당
          </span>
          <label className={styles.holiday}>
            <input
              type="checkbox"
              checked={plan.includeHolidayPay}
              onChange={(e) => {
                const includeHolidayPay = e.target.checked;
                updatePlan((p) => ({ ...p, includeHolidayPay }));
              }}
            />
            <span>
              주 {hoursText(week)} 일하니까 <span className="visually-hidden">주휴수당도 </span>넣기
            </span>
          </label>
        </div>
      )}
    </div>
  );
}

function WonField(props: { id: string; label: string; hint?: string; value: number; max: number; onChange: (value: number) => void }) {
  // 고치는 동안에는 쉼표를 빼서 커서가 튀지 않게 한다.
  const [editing, setEditing] = useState(false);
  return (
    <div className={form.row}>
      <label className={form.label} htmlFor={props.id}>
        {props.label}
      </label>
      {/* 숫자 칸이 글자 수만큼만 넓어서, 빈 곳을 눌러도 입력하게 한다 */}
      <div className={styles.won} onClick={(e) => e.currentTarget.querySelector("input")?.focus()}>
        <input
          id={props.id}
          inputMode="numeric"
          autoComplete="off"
          aria-describedby={props.hint ? `${props.id}-hint` : undefined}
          value={editing ? (props.value === 0 ? "" : String(props.value)) : won(props.value)}
          onFocus={() => setEditing(true)}
          onBlur={() => setEditing(false)}
          onChange={(e) => props.onChange(Math.min(props.max, Number(e.target.value.replace(/\D/g, ""))))}
        />
        <span>원</span>
        {props.hint && (
          <small id={`${props.id}-hint`} className={styles.hint}>
            {props.hint}
          </small>
        )}
      </div>
    </div>
  );
}
