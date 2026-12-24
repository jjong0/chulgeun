"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { Calendar } from "@/components/calendar";
import form from "@/components/form.module.css";
import layout from "@/components/layout.module.css";
import { PlanForm } from "@/components/plan-form";
import { PriceDetails, PriceForm } from "@/components/price-details";
import { SearchBox, type ItemLink } from "@/components/search-box";
import { FindingNote } from "@/components/finding-note";
import { SourceNote, SourceQuestions } from "@/components/source-note";
import { goalStore, keptStore, lookupStore, planStore, priceStore, stillToday, useToday } from "@/lib/browser-store";
import { monthOf, shiftMarks } from "@/lib/calendar";
import { addDays, dateText, priceText, won } from "@/lib/format";
import { biggestFinding, type Finding } from "@/lib/finding";
import { choose } from "@/lib/goal";
import { countText, priceOf, questionUrl, saidBy, swapTo, withPrice, type Lookup, type Product } from "@/lib/pricing";
import { countShifts, whyNoDate } from "@/lib/shifts";
import styles from "./planner.module.css";

function noPriceText(product: Product): string {
  const said = product.models.length;
  if (said === 0) return "사려는 곳의 가격을 넣으면 바로 세어 드려요.";
  return `${said > 1 ? `AI ${said}곳이` : `${product.models[0]}가`} 추천했지만 가격은 말하지 않았어요. 사려는 곳의 가격을 넣으면 바로 세어 드려요.`;
}

type Props = { example: Lookup; findings: Finding[]; title: ReactNode; itemLinks: ItemLink[]; links: ReactNode };

export function Planner({ example, findings, title, itemLinks, links }: Props) {
  const [plan] = planStore.use();
  const [goal, updateGoal] = goalStore.use();
  const [kept] = keptStore.use();
  const [myPrices, updateMyPrices] = priceStore.use();
  const [saved, updateLookup] = lookupStore.use();
  const today = useToday();
  const router = useRouter();
  const sheet = useRef<HTMLDivElement>(null);
  const [searchRound, setSearchRound] = useState(0);

  const lookup = saved ?? example;
  const { product } = lookup;
  const price = priceOf(product, myPrices);
  // 오늘 날짜를 알기 전에는 횟수만 보이고 날짜 자리는 비워 둔다.
  const start = addDays(today ?? example.weekStart, 1);
  const result = price && countShifts(price.max, plan, start);

  const shifts = result?.kind === "ok" ? result.shifts : [];
  const last = shifts.at(-1);
  const thisMonth = monthOf(today ?? example.weekStart);
  const lastMonth = last ? monthOf(last.date) : thisMonth;

  const others = lookup.others
    .map((p) => {
      const price = priceOf(p, myPrices);
      return { product: p, price, result: price && countShifts(price.max, plan, start), said: saidBy(p) };
    })
    .sort((a, b) => (a.price?.max ?? 0) - (b.price?.max ?? 0));
  const finding = biggestFinding(findings, plan, start);
  const decided = goal?.entityId === product.entityId;

  const show = (next: Lookup) => {
    updateLookup(() => next);
    // 휴대폰에서는 결과가 근무표 아래에 있어서 그리로 데려간다.
    setTimeout(() => sheet.current?.focus());
  };
  const swap = (id: string) => {
    setSearchRound((n) => n + 1); // 기다리던 검색을 버리고 검색 칸을 비운다
    show(swapTo(lookup, id));
  };
  const decide = () => {
    if (!today || !stillToday(today)) return;
    if (!decided) updateGoal((before) => choose(product, lookup, before, today, kept));
    router.push("/stamp");
  };
  const savePrice = (won: number | null) => {
    updateMyPrices((prices) => withPrice(prices, product.entityId, won));
    setTimeout(() => sheet.current?.focus());
  };

  return (
    <main className={layout.sheet}>
      <header className={layout.head}>
        <h1 className={layout.title}>{title}</h1>
        {goal && (
          <p className={styles.goal}>
            <Link href="/stamp">{goal.name} 도장판 보기</Link>
          </p>
        )}
      </header>

      <div className={styles.body}>
        <section className={styles.find} aria-label="살 물건">
          <SearchBox key={searchRound} itemLinks={itemLinks} onPick={show} />

          <div className={styles.result} ref={sheet} tabIndex={-1} role="group" aria-label="살 수 있는 날">
            {!saved && <p className={styles.small}>예시로 이어폰을 세어 봤어요. 살 물건을 검색하면 바뀌어요.</p>}
            <p className={styles.name}>{product.name}</p>
            {price ? (
              <p>
                <strong>{priceText(price)}</strong> <span className={styles.small}>{price.mine ? "내가 본 가격" : `${product.price?.model} 답변`}</span>
              </p>
            ) : (
              <p className={styles.ask}>{noPriceText(product)}</p>
            )}
            {!price?.mine && lookup.questions.length > 0 && (
              <p className={styles.small}>
                <SourceQuestions questions={lookup.questions} weekStart={lookup.weekStart} />
              </p>
            )}
            <div aria-live="polite">
              {price &&
                result &&
                (result.kind === "ok" ? (
                  <>
                    <p className={styles.count}>{countText(price, result)} 출근</p>
                    <p className={styles.when} data-pending={today === null}>
                      {today ? `${dateText(result.date, today)}이면 살 수 있어요` : "날짜를 세는 중이에요"}
                    </p>
                    <p className={styles.small}>번 날 기준이에요. 입금은 월급날 돼요.</p>
                  </>
                ) : (
                  <p className={styles.when}>{whyNoDate(result, plan)}</p>
                ))}
            </div>
            {price ? (
              <PriceDetails key={product.entityId} product={product} price={price} questions={lookup.questions} weekStart={lookup.weekStart} onSave={savePrice} />
            ) : (
              <PriceForm key={product.entityId} product={product} price={null} onSave={savePrice} />
            )}
            {price && (
              <button type="button" className={styles.decide} onClick={decide}>
                {decided ? "도장판 보기" : "이걸로 할래"}
              </button>
            )}
          </div>
        </section>

        <section className={styles.month} aria-label="출근 달력">
          <Calendar
            marks={shiftMarks(shifts, "work")}
            first={thisMonth}
            last={lastMonth}
            open={lastMonth}
            round={`${shifts[0]?.date}/${last?.date}/${shifts.length}`}
            today={today}
            foot={
              last && `도장 아래 숫자는 그날까지 벌고 더 모아야 할 돈이에요. ${last.left < 0 ? `사고 나면 ${won(-last.left)}원이 남아요.` : "사는 날 딱 맞게 모여요."}`
            }
          />
        </section>

        <section className={styles.plan} aria-label="근무 조건">
          <PlanForm days={false} />
        </section>
      </div>

      {others.length > 0 && (
        <section>
          <div className={styles.listHead}>
            <h2>AI가 함께 추천한 제품</h2>
            {lookup.othersFrom && (
              <p>
                <a href={questionUrl(lookup.othersFrom.slug)}>“{lookup.othersFrom.text}”</a>에 가격까지 답한 제품이에요. 누르면 바꿔서 세어 봐요.
              </p>
            )}
          </div>
          <ul className={styles.list}>
            {others.map((row) => (
              <li key={row.product.entityId}>
                <button type="button" className={styles.other} onClick={() => swap(row.product.entityId)}>
                  <strong className={styles.otherCount}>{row.price && row.result ? countText(row.price, row.result) : "-"}</strong>
                  <strong className={styles.otherName}>{row.product.name}</strong>
                  <span className={styles.otherSaid}>
                    {!row.price && "가격 없음"}
                    {row.price?.mine && `내가 본 가격: ${priceText(row.price)}${row.said.length ? ", " : ""}`}
                    {row.said.map((q) => `${q.model}: ${priceText(q)}`).join(", ")}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {finding && <FindingNote finding={finding} weekStart={example.weekStart} more />}

      <div className={form.row}>
        <span className={form.label}>AI 추천</span>
        <div className={styles.links}>
          <p className={styles.small}>아직 못 정했다면 여기서 골라 보세요.</p>
          {links}
        </div>
      </div>

      <SourceNote questions={lookup.questions} weekStart={lookup.weekStart} />
    </main>
  );
}
