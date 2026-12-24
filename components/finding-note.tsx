"use client";

import Link from "next/link";
import { SourceQuestions } from "@/components/source-note";
import { planStore, useToday } from "@/lib/browser-store";
import { countFinding, timesText, type Finding } from "@/lib/finding";
import { addDays, priceText } from "@/lib/format";
import styles from "./finding-note.module.css";

const MOST_STAMPS = 200;

/** AI 추천을 내 근무표로 세었을 때 드러나는 사실. 출근 횟수만큼 도장을 찍어 견준다. more: 첫 화면처럼 품목 화면으로 보낼 때 */
export function FindingNote({ finding, weekStart, more = false }: { finding: Finding; weekStart: string; more?: boolean }) {
  const [plan] = planStore.use();
  const today = useToday();
  const counted = countFinding(finding, plan, addDays(today ?? weekStart, 1));
  if (!counted) return null;
  const page = more ? `/${finding.slug}` : "";
  return (
    <section className={styles.finding}>
      <div className={styles.head}>
        <h2>
          {more && `${finding.label}, `}
          {counted.title}
        </h2>
        <p>
          <SourceQuestions questions={[finding.question]} weekStart={weekStart} />
        </p>
      </div>
      <ul className={styles.rows}>
        {[counted.more, counted.less].map((row) => (
          <li key={row.product.entityId}>
            <strong className={styles.count}>{timesText(row)}</strong>
            <div>
              <Link href={`${page}#product-${row.product.entityId}`} className={styles.name}>
                {row.product.name}
              </Link>
              <p className={styles.said}>
                AI {row.product.models.length}곳이 추천, {row.product.price && `${priceText(row.product.price)}(${row.product.price.model} 답변)`}
              </p>
            </div>
            {row.count > 0 && row.count <= MOST_STAMPS && (
              <div className={styles.stamps} aria-hidden="true">
                {Array.from({ length: row.count }, (_, i) => (
                  <i key={i} />
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
      {more && (
        <Link href={page} className={styles.all}>
          AI가 추천한 {finding.label} 모두 보기
        </Link>
      )}
    </section>
  );
}
