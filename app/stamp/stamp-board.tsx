"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Calendar } from "@/components/calendar";
import form from "@/components/form.module.css";
import { PlanForm } from "@/components/plan-form";
import { PriceForm } from "@/components/price-details";
import { SourceQuestions } from "@/components/source-note";
import notes from "@/components/source-note.module.css";
import { goalStore, keptStore, planStore, priceStore, stillToday, useToday } from "@/lib/browser-store";
import { monthOf, shiftMarks, type Mark } from "@/lib/calendar";
import { dateText, priceText, shortWon, won } from "@/lib/format";
import { canStamp, countLeft, onlyOn, toggleStamp, type Goal } from "@/lib/goal";
import { MAX_PRICE } from "@/lib/plan";
import { countText, priceOf, withPrice } from "@/lib/pricing";
import { holidayPay, payOn, whyNoDate } from "@/lib/shifts";
import planner from "../planner.module.css";
import styles from "./stamp-board.module.css";

/** 도장판을 비우기 전의 값. 잘못 눌렀을 때 되돌린다. */
type Closed = { goal: Goal; paid: number; bought: boolean };

export function StampBoard({ links }: { links: ReactNode }) {
  const [plan, updatePlan] = planStore.use();
  const [goal, updateGoal] = goalStore.use();
  const [, updateKept] = keptStore.use();
  const [myPrices, updateMyPrices] = priceStore.use();
  const today = useToday();
  const [closed, setClosed] = useState<Closed | null>(null);

  // 저장된 도장판을 읽기 전에는 "고른 물건이 없어요"가 잠깐 보이지 않게 비워 둔다.
  if (!today) return <div className={styles.loading} />;

  if (!goal) {
    const undo = () => {
      if (!closed) return;
      updateGoal(() => closed.goal);
      updatePlan((p) => ({ ...p, saved: Math.min(MAX_PRICE, p.saved + closed.paid) }));
      setClosed(null);
    };
    return (
      <section className={styles.empty}>
        {closed && (
          <div role="status" className={styles.closed}>
            <p className={planner.name}>{closed.bought ? `${closed.goal.name}, 드디어 샀네요!` : `${closed.goal.name} 도장판을 비웠어요.`}</p>
            <p>
              {closed.bought ? `출근 도장 ${Object.keys(closed.goal.stamps).length}번을 찍었고, ` : "번 돈은 그대로 두었어요. "}
              모아 둔 돈은 {won(plan.saved)}원이에요.
            </p>
            <button type="button" className={styles.link} onClick={undo}>
              되돌리기
            </button>
          </div>
        )}
        <p className={planner.name}>{closed ? "다음엔 뭐 살 거야?" : "아직 고른 물건이 없어요"}</p>
        <p>살 물건을 찾아 “이걸로 할래”를 누르면, 출근할 때마다 여기에 도장을 찍을 수 있어요.</p>
        <Link href="/" className={styles.find}>
          살 물건 찾기
        </Link>
        {links}
      </section>
    );
  }

  const price = priceOf(goal, myPrices);
  const result = price && countLeft(price.max, goal, plan, today);
  const shifts = result?.kind === "ok" ? result.shifts : [];
  const stampDates = Object.keys(goal.stamps).sort();
  const earned = Object.values(goal.stamps).reduce((sum, n) => sum + n, 0);
  const stampedToday = today in goal.stamps;
  const canEarn = plan.wage > 0;

  const marks = new Map<string, Mark>([
    ...shiftMarks(shifts, "open"),
    ...stampDates.map((date): [string, Mark] => [date, { kind: "stamped", note: `+${goal.stamps[date] < 100_000 ? won(goal.stamps[date]) : shortWon(goal.stamps[date])}`, spoken: "출근함, 번 돈", turn: 0 }]),
  ]);
  const months = [monthOf(today), monthOf(goal.since), ...[...marks.keys()].map(monthOf)].sort();

  const stamp = (date: string) => {
    if (!stillToday(today) || (!canEarn && !(date in goal.stamps))) return;
    // 연달아 눌러도 앞의 도장을 잃지 않게, 그려진 값이 아니라 지금 저장된 값에서 바꾼다.
    updateGoal((g) => {
      if (!g) return g;
      let next = g;
      updatePlan((p) => {
        const done = toggleStamp(g, p, date);
        next = done.goal;
        return done.plan;
      });
      return next;
    });
  };
  const savePrice = (won: number | null) => updateMyPrices((prices) => withPrice(prices, goal.entityId, won));
  const close = (bought: boolean) => {
    if (!stillToday(today)) return;
    let paid = 0; // 그 사이 고친 모아 둔 돈을 덮지 않게, 되돌릴 때는 뺀 만큼만 다시 더한다
    if (bought && price)
      updatePlan((p) => {
        paid = Math.min(p.saved, price.max);
        return { ...p, saved: p.saved - paid };
      });
    updateKept(() => onlyOn(today, goal.stamps));
    setClosed({ goal, paid, bought });
    updateGoal(() => null);
  };

  return (
    <>
      <div className={planner.body}>
        <section className={planner.result} aria-label="고른 물건">
          <p className={planner.name}>{goal.name}</p>
          {price ? (
            <p>
              <strong>{priceText(price)}</strong> <span className={planner.small}>{price.mine ? "내가 본 가격" : "AI가 말한 가격"}</span>
              {!price.mine && goal.questions.length > 0 && (
                <span className={styles.source}>
                  <SourceQuestions questions={goal.questions} weekStart={goal.weekStart} />
                </span>
              )}
            </p>
          ) : (
            <div className={planner.ask}>
              <p>가격을 넣으면 남은 출근을 세어 드려요.</p>
              <PriceForm product={goal} price={null} onSave={savePrice} />
            </div>
          )}
          <div aria-live="polite">
            {price &&
              result &&
              (result.kind === "ok" ? (
                <>
                  <p className={planner.count}>{countText(price, result)} 남았어</p>
                  <p className={planner.when}>{dateText(result.date, today)}이면 살 수 있어요</p>
                </>
              ) : result.kind === "ready" ? (
                <>
                  <p className={planner.count}>다 모았어!</p>
                  <p className={planner.when}>모아 둔 돈 {won(plan.saved)}원으로 살 수 있어요</p>
                </>
              ) : (
                <p className={planner.when}>{whyNoDate(result, plan)}</p>
              ))}
            <p className={planner.small}>
              {stampDates.length > 0 ? `도장 ${stampDates.length}번으로 ${won(earned)}원 벌었어요. 입금은 월급날 돼요.` : "도장을 찍으면 번 돈이 모아 둔 돈에 더해져요."}
            </p>
          </div>

          {result?.kind === "ready" && (
            <button type="button" className={planner.decide} onClick={() => close(true)}>
              샀어요
            </button>
          )}
          <button type="button" className={styles.stamp} data-done={stampedToday} disabled={!canEarn && !stampedToday} onClick={() => stamp(today)}>
            {stampedToday ? "오늘 도장 지우기" : "오늘 출근 도장 찍기"}
          </button>
          {!stampedToday && canEarn && payOn(today, plan) === 0 && <p className={styles.rest}>오늘은 쉬는 날이에요. 대타로 나갔다면 찍어 주세요.</p>}

          <div className={styles.more}>
            {price && (
              <details className={styles.price}>
                <summary className={styles.link}>가격 고치기</summary>
                <PriceForm key={goal.entityId} product={goal} price={price} onSave={savePrice} />
              </details>
            )}
            <button type="button" className={styles.link} onClick={() => close(false)}>
              도장판 비우기
            </button>
          </div>
        </section>

        <section className={planner.month} aria-label="도장판">
          <Calendar
            marks={marks}
            first={months[0]}
            last={months[months.length - 1]}
            open={monthOf(today)}
            round={goal.entityId}
            today={today}
            press={{ can: (date) => canStamp(goal, date, today), run: stamp }}
            foot="지난 출근은 날짜를 눌러 찍거나 지워요. 점선은 앞으로 출근할 날이고, 그 아래 숫자는 그날까지 벌고 더 모아야 할 돈이에요."
          />
        </section>

        <section className={planner.plan} aria-label="근무 조건">
          <PlanForm days={false} />
        </section>
      </div>

      <footer className={form.row}>
        <span className={form.label}>비고</span>
        <ul className={notes.notes}>
          <li>모아 둔 돈에는 도장으로 번 돈이 들어 있어요. 실제와 다르면 고쳐 주세요.</li>
          {plan.includeHolidayPay && holidayPay(plan) > 0 && <li>주휴수당은 그 주를 빠짐없이 나온 것으로 보고 마지막 근무일 도장에 더해요.</li>}
          <li>세금과 4대 보험은 빼지 않았어요.</li>
          <li>도장은 이 브라우저에만 저장해요. 방문 기록을 지우면 함께 사라질 수 있어요.</li>
          <li>
            출처: <a href="https://www.genrank.com/ko-kr">GenRank.com</a>
            {goal.questions.length > 0 && ", "}
            <SourceQuestions questions={goal.questions} weekStart={goal.weekStart} />
          </li>
        </ul>
      </footer>
    </>
  );
}
