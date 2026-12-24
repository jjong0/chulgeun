import { inkOf } from "@/lib/calendar";
import { WEEKDAYS, addDays, dateText, weekdayOf } from "@/lib/format";
import styles from "./day-leaf.module.css";

/** 하루에 한 장씩 뜯는 일력. 살 수 있는 날을 크게 보여 준다. */
export function DayLeaf({ date, today }: { date: string; today: string }) {
  const month = `${Number(date.slice(5, 7))}월`;
  return (
    <p className={styles.leaf} data-ink={inkOf(date)}>
      <span className="visually-hidden">{dateText(date, today)}이면 살 수 있어요</span>
      <span aria-hidden="true" className={styles.month}>
        {date < addDays(today, 334) ? month : `${date.slice(2, 4)}년 ${month}`}
      </span>
      <span aria-hidden="true" className={styles.day}>
        {Number(date.slice(8))}
      </span>
      <span aria-hidden="true" className={styles.weekday}>
        {WEEKDAYS[weekdayOf(date)]}요일
      </span>
    </p>
  );
}
