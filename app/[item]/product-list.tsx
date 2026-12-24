"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { DayLeaf } from "@/components/day-leaf";
import { PriceDetails, PriceForm } from "@/components/price-details";
import { goalStore, keptStore, planStore, priceStore, stillToday, useToday } from "@/lib/browser-store";
import { addDays, priceText } from "@/lib/format";
import { choose } from "@/lib/goal";
import { countOf, countText, priceOf, questionUrl, withPrice, type Item, type Product } from "@/lib/pricing";
import { countShifts, weekHours, type Result } from "@/lib/shifts";
import styles from "./product-list.module.css";

const FIRST_UNPRICED = 5;

export function ProductList({ item, weekStart }: { item: Item; weekStart: string }) {
  const [plan] = planStore.use();
  const [goal, updateGoal] = goalStore.use();
  const [kept] = keptStore.use();
  const [myPrices, updateMyPrices] = priceStore.use();
  const today = useToday();
  const router = useRouter();
  const [showAll, setShowAll] = useState(false);
  const [notice, setNotice] = useState("");

  const start = addDays(today ?? weekStart, 1);
  const rows = item.products
    .flatMap((product) => {
      const price = priceOf(product, myPrices);
      return price ? [{ product, price, result: countShifts(price.max, plan, start) }] : [];
    })
    .sort((a, b) => a.price.max - b.price.max || b.product.models.length - a.product.models.length);
  const unpriced = item.products.filter((p) => !priceOf(p, myPrices));
  const noWork = !(weekHours(plan) > 0) ? "일하는 요일을 하나 이상 골라 주세요." : !(plan.wage > 0) ? "시급을 넣어 주세요." : "";

  const decide = (product: Product) => {
    if (!today || !stillToday(today)) return;
    if (goal?.entityId !== product.entityId) updateGoal((before) => choose(product, { questions: [{ text: item.question, slug: item.questionSlug }], weekStart }, before, today, kept));
    router.push("/stamp");
  };
  const savePrice = (product: Product, won: number | null) => {
    updateMyPrices((prices) => withPrice(prices, product.entityId, won));
    if (won === null) return setNotice(`${product.name}에 넣은 가격을 지웠어요.`);
    // 순위가 바뀌어 자리를 옮긴 제품으로 화면과 초점을 따라 보낸다.
    setTimeout(() => document.getElementById(`product-${product.entityId}`)?.focus());
    const count = countOf(countShifts(won, plan, start));
    setNotice(`${product.name}, 내가 본 가격으로 다시 셌어요.${count === null ? "" : ` 출근 ${count}번이에요.`}`);
  };

  return (
    <>
      <section>
        <div className={styles.head}>
          <h2>출근 횟수가 적은 순</h2>
          <p>{noWork || "왼쪽 날짜부터 살 수 있어요. 번 날 기준이고, 입금은 월급날 돼요."}</p>
        </div>
        <p className="visually-hidden" role="status">
          {notice}
        </p>
        <ol className={styles.list}>
          {rows.map(({ product, price, result }) => {
            const chosen = goal?.entityId === product.entityId;
            return (
              <li key={product.entityId} id={`product-${product.entityId}`} tabIndex={-1} className={styles.product}>
                <div className={styles.date} data-pending={today === null}>
                  {result.kind === "ok" ? <DayLeaf date={result.date} today={today ?? weekStart} /> : <p className={styles.noDate}>{whenText(result)}</p>}
                </div>
                <div className={styles.what}>
                  {result.kind === "ok" && <p className={styles.count}>{countText(price, result)} 출근</p>}
                  <h3>{product.name}</h3>
                  <p>
                    <strong>{priceText(price)}</strong> {price.mine ? <span className={styles.small}>내가 본 가격</span> : <SourceLink item={item} product={product}>{product.price?.model} 답변</SourceLink>}
                  </p>
                  <PriceDetails product={product} price={price} questions={[{ text: item.question, slug: item.questionSlug }]} weekStart={weekStart} onSave={(won) => savePrice(product, won)} />
                </div>
                <button
                  type="button"
                  className={styles.choose}
                  aria-label={`${product.name}, ${chosen ? "도장판 보기" : "이걸로 할래"}`}
                  data-chosen={chosen}
                  onClick={() => decide(product)}
                >
                  {chosen ? "도장판 보기" : "이걸로 할래"}
                </button>
              </li>
            );
          })}
        </ol>
      </section>

      {unpriced.length > 0 && (
        <section>
          <div className={styles.head}>
            <h2>AI가 추천했지만 가격은 말하지 않은 제품</h2>
            <p>내가 본 가격을 넣으면 출근 횟수를 세어 위 표에 넣어요.</p>
          </div>
          <ul className={styles.list}>
            {(showAll ? unpriced : unpriced.slice(0, FIRST_UNPRICED)).map((product) => (
              <li key={product.entityId} className={styles.unpriced}>
                <div>
                  <h3>{product.name}</h3>
                  <p>
                    <SourceLink item={item} product={product}>{product.models.length > 1 ? `AI ${product.models.length}곳이 추천` : `${product.models[0]} 추천`}</SourceLink>
                  </p>
                </div>
                <PriceForm product={product} price={null} onSave={(won) => savePrice(product, won)} />
              </li>
            ))}
          </ul>
          {!showAll && unpriced.length > FIRST_UNPRICED && (
            <button type="button" className={styles.more} onClick={() => setShowAll(true)}>
              {unpriced.length - FIRST_UNPRICED}개 더 보기
            </button>
          )}
        </section>
      )}
    </>
  );
}

/** 이 가격이나 추천이 나온 GenRank.com 질문으로 가는 링크 */
function SourceLink({ item, product, children }: { item: Item; product: Product; children: ReactNode }) {
  return (
    <a className={styles.small} href={questionUrl(item.questionSlug)} title={`GenRank.com “${item.question}”`}>
      {children}
      <span className="visually-hidden">, {product.name}, GenRank.com 질문 보기</span>
    </a>
  );
}

function whenText(result: Result): string {
  if (result.kind === "ready") return "지금 살 수 있어요";
  if (result.kind === "tooFar") return "10년 넘게 걸려요";
  return "근무표를 채워 주세요";
}
