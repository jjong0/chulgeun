import { Fragment } from "react";
import type { Question } from "@/lib/pricing";
import form from "./form.module.css";
import styles from "./source-note.module.css";

/** 서식 맨 아래의 비고 칸 */
export function SourceNote({ questions, weekStart }: { questions: Question[]; weekStart: string }) {
  return (
    <footer className={form.row}>
      <span className={form.label}>비고</span>
      <ul className={styles.notes}>
        <li>세금과 4대 보험은 빼지 않았어요.</li>
        <li>“4만 원대”처럼 범위로 말한 가격은 가장 비싼 값으로 셌어요.</li>
        <li>검색어는 GenRank.com에 보내고, 근무표와 가격은 이 브라우저에만 저장해요.</li>
        <li>
          출처: <a href="https://www.genrank.com/ko-kr">GenRank.com</a>
          {questions.length > 0 && ", "}
          <SourceQuestions questions={questions} weekStart={weekStart} />
        </li>
      </ul>
    </footer>
  );
}

/** 가격이 나온 GenRank 질문 링크와 측정 주 */
export function SourceQuestions({ questions, weekStart }: { questions: Question[]; weekStart: string }) {
  return (
    <>
      {questions.map((q, i) => (
        <Fragment key={q.slug}>
          {i > 0 && ", "}
          <a href={`https://www.genrank.com/ko-kr/q/${q.slug}`}>“{q.text}”</a>
        </Fragment>
      ))}
      {weekStart && ` ${Number(weekStart.slice(5, 7))}월 ${Number(weekStart.slice(8))}일 측정 주`}
    </>
  );
}
