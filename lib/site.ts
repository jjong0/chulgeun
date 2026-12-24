import { addMonths, monthOf } from "./calendar.ts";
import { items, weekStart } from "./data.ts";
import { addDays } from "./format.ts";
import { DEFAULT_PLAN } from "./plan.ts";
import { countOf, type Item } from "./pricing.ts";
import { countShifts, type Shift } from "./shifts.ts";

/** 공유 이미지와 대표 주소에 쓰는 배포 주소. 배포할 때 SITE_URL로 정한다. */
export const siteUrl =
  process.env.SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3100");

export const DEFAULT_PLAN_TEXT = "월·수·금 5시간, 시급 10,700원";

/** 기본 근무표로 셌을 때 가장 적은 횟수와 가장 많은 횟수 */
export function countRange(item: Item): { fewest: number; most: number; priced: number } {
  const counts = item.products.flatMap((p) => {
    const count = p.price && countOf(countShifts(p.price.max, DEFAULT_PLAN, addDays(weekStart, 1)));
    return count ? [count] : [];
  });
  return { fewest: Math.min(...counts), most: Math.max(...counts), priced: counts.length };
}

/** 공유 이미지에 그릴 예시. 다음 달 1일부터 기본 근무표로 일해 그달 안에 사는 제품 중 출근이 가장 많은 것. 그런 제품이 없으면 가장 싼 것 */
export function monthExample(item: Item): { month: string; name: string; shifts: Shift[]; upTo: boolean } | null {
  const month = addMonths(monthOf(weekStart), 1);
  const examples = item.products
    .flatMap((p) => {
      const result = p.price && countShifts(p.price.max, DEFAULT_PLAN, `${month}-01`);
      return p.price && result?.kind === "ok" ? [{ month, name: p.name, shifts: result.shifts, upTo: p.price.min !== p.price.max }] : [];
    })
    .sort((a, b) => b.shifts.length - a.shifts.length);
  return examples.find((e) => monthOf(e.shifts[e.shifts.length - 1].date) === month) ?? examples.at(-1) ?? null;
}

export const ogImages = ["home", "stamp", ...items.map((item) => item.slug)];
export const ogImage = (name: string) => ({ url: `/og/${name}.png`, width: 1200, height: 630 });
