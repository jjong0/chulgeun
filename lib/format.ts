const MAN = 10_000;
const DAY = 86_400_000;
export const WEEKDAYS = ["월", "화", "수", "목", "금", "토", "일"];

export const won = (n: number) => n.toLocaleString("ko-KR");

/** 359000 → "359,000원", 40000~49999 → "4만 원대", 100000~139999 → "10만~13만 원대" */
export function priceText({ min, max }: { min: number; max: number }): string {
  if (min === max) return `${won(min)}원`;
  const lo = min / MAN;
  const hi = (max + 1) / MAN; // 범위의 끝은 "…9,999원"이다
  if (!Number.isInteger(lo) || !Number.isInteger(hi)) return `${won(min)}~${won(max)}원`;
  const width = lo % 100 === 0 ? 100 : lo % 10 === 0 ? 10 : 1;
  return hi - lo === width || hi - lo === 1 ? `${lo}만 원대` : `${lo}만~${hi - 1}만 원대`;
}

export function hoursText(hours: number): string {
  const whole = Math.floor(hours);
  return hours % 1 ? `${whole}시간 30분` : `${whole}시간`;
}

/* 날짜는 "2027-01-04" 문자열로 다루고 UTC로만 계산한다. */

export const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);

/** 월요일이 0 */
export const weekdayOf = (date: string) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;

/** "1월 18일 월요일". base에서 11달 넘게 뒤면 헷갈리지 않게 연도를 붙인다. */
export function dateText(date: string, base: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const year = date < addDays(base, 334) ? "" : `${y}년 `;
  return `${year}${m}월 ${d}일 ${WEEKDAYS[weekdayOf(date)]}요일`;
}

/** 달력 칸에 적는 짧은 돈. 273400 → "27.3만", 9000 → "9,000" */
export const shortWon = (n: number) => (n < MAN ? won(n) : `${Math.round(n / 1000) / 10}만`);
