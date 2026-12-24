/** 한 사람이 모두가 나눠 쓰는 API 한도를 다 쓰지 못하게 한다. 서버 인스턴스마다 따로 센다. */
export function createLimiter(max: number, windowMs: number) {
  const seen = new Map<string, number[]>();
  return (who: string, now = Date.now()): boolean => {
    if (seen.size > 5_000) for (const [k, times] of seen) if (now - times[times.length - 1] >= windowMs) seen.delete(k);
    const recent = (seen.get(who) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= max) return false;
    seen.set(who, [...recent, now]);
    return true;
  };
}

const perMinute = createLimiter(20, 60_000);
const perDay = createLimiter(150, 24 * 60 * 60_000);

export function allowed(request: Request): boolean {
  const who = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  return perMinute(who) && perDay(who);
}
