"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { SUNDAY_FIRST, addMonths, inkOf, monthCells, monthOf, type Mark } from "@/lib/calendar";
import { WEEKDAYS } from "@/lib/format";
import styles from "./calendar.module.css";
import { Weekdays } from "./weekdays";

type Props = {
  marks: Map<string, Mark>;
  first: string; // 넘길 수 있는 첫 달과 마지막 달
  last: string;
  open: string; // 처음 펼치는 달
  round: string; // 바뀌면 다시 open을 펼치고 도장을 처음부터 찍는다
  today: string | null;
  foot: ReactNode;
  press?: { can: (date: string) => boolean; run: (date: string) => void }; // 날짜를 눌러 도장을 찍는다
};

const monthName = (month: string) => `${Number(month.slice(5))}월`;

/** 도장이 찍히는 달력. 양쪽 위의 작은 달력으로 달을 넘긴다. */
export function Calendar({ marks, first, last, open, round, today, foot, press }: Props) {
  const [view, setView] = useState({ round, month: open });
  const month = view.round === round && view.month >= first && view.month <= last ? view.month : open;

  const cells = monthCells(month);
  const inMonth = [...marks.keys()].filter((date) => monthOf(date) === month).length;
  const mini = (by: number) => {
    const target = addMonths(month, by);
    const can = target >= first && target <= last;
    return <Mini month={target} marks={marks} onFlip={can ? () => setView({ round, month: target }) : null} />;
  };

  return (
    <div className={styles.calendar} data-pending={today === null}>
      <div className={styles.head}>
        {mini(-1)}
        <h2 className={styles.month} aria-live="polite">
          <span className={styles.year}>{month.slice(0, 4)}년</span>
          <span className={styles.number}>{Number(month.slice(5))}</span>
          <span className={styles.unit}>월</span>
        </h2>
        {mini(1)}
      </div>

      <p className={styles.hint} id="workdays">
        일하는 요일을 눌러 고르세요
      </p>
      <Weekdays labelledBy="workdays" />

      <table className={styles.days}>
        <caption className="visually-hidden">
          {monthName(month)} 출근 {inMonth}번
        </caption>
        <thead className="visually-hidden">
          <tr>
            {SUNDAY_FIRST.map((day) => (
              <th key={day} scope="col">
                {WEEKDAYS[day]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody key={`${round}/${month}/${today}`}>
          {Array.from({ length: cells.length / 7 }, (_, row) => (
            <tr key={row}>
              {cells.slice(row * 7, row * 7 + 7).map((date, i) => {
                if (!date) return <td key={i} />;
                const mark = marks.get(date);
                const day = Number(date.slice(8));
                const note = mark?.note ?? (date === today ? "오늘" : "");
                const body = (
                  <>
                    <span
                      className={styles.day}
                      data-stamp={mark?.kind}
                      style={mark ? ({ "--turn": mark.turn, "--tilt": `${((day * 47) % 90) - 45}deg` } as CSSProperties) : undefined}
                    >
                      {day}
                    </span>
                    {note && (
                      <small className={styles.small}>
                        {mark && <span className="visually-hidden">{mark.spoken} </span>}
                        {note}
                      </small>
                    )}
                  </>
                );
                return (
                  <td key={i} data-ink={inkOf(date)}>
                    {press?.can(date) ? (
                      <button
                        type="button"
                        className={styles.press}
                        aria-pressed={mark?.kind === "stamped"}
                        aria-label={`${monthName(month)} ${day}일 출근 도장${note && `, ${note}`}`}
                        onClick={() => press.run(date)}
                      >
                        {body}
                      </button>
                    ) : (
                      body
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      {foot && <p className={styles.foot}>{foot}</p>}
    </div>
  );
}

/** 지난달과 다음 달. 출근이 있는 기간 안에서는 눌러서 넘긴다. */
function Mini({ month, marks, onFlip }: { month: string; marks: Map<string, Mark>; onFlip: (() => void) | null }) {
  const cells = monthCells(month);
  const count = cells.filter((d) => d && marks.has(d)).length;
  // 끝까지 넘겨도 키보드 초점을 잃지 않게, 더 넘길 달이 없어도 단추는 남겨 둔다.
  return (
    <button type="button" className={styles.mini} onClick={onFlip ?? undefined} aria-disabled={!onFlip} aria-label={onFlip ? `${monthName(month)}로 넘기기, 출근 ${count}번` : `${monthName(month)}, 출근 없음`}>
      <span className={styles.miniName}>{monthName(month)}</span>
      <span className={styles.miniDays} aria-hidden="true">
        {cells.map((date, i) => (
          <span key={i} data-ink={date ? inkOf(date) : undefined} data-stamp={date ? marks.get(date)?.kind : undefined}>
            {date && Number(date.slice(8))}
          </span>
        ))}
      </span>
    </button>
  );
}
