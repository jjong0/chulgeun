// GenRank API를 부르는 곳. 키를 쓰므로 app/api의 서버 코드에서만 가져온다.
import type { ApiDetail, ApiEntity, ApiResults } from "./search.ts";

const API = "https://www.genrank.com/api/v2";
const KEEP_SECONDS = 24 * 60 * 60; // 지수는 한 주에 한 번 바뀐다. 같은 요청은 하루 동안 다시 부르지 않는다.
const KEEP_ANSWERS = 300;

export class GenRankError extends Error {}

let pausedUntil = 0; // 한도를 넘긴 동안 더 부르면 그것도 한도로 세므로 쉰다
const answers = new Map<string, unknown>(); // API가 막혔을 때 다시 쓸, 이 서버가 최근에 받은 답

async function get<T>(path: string, params: Record<string, string>): Promise<T> {
  const key = process.env.GENRANK_API_KEY;
  if (!key) throw new GenRankError("GENRANK_API_KEY가 없어요.");
  const url = `${API}${path}?${new URLSearchParams({ ...params, language: "ko" })}`;
  const instead = (message: string): T => {
    if (answers.has(url)) return answers.get(url) as T;
    throw new GenRankError(message);
  };
  if (Date.now() < pausedUntil) return instead("한도가 풀리기를 기다리는 중이에요.");
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(12_000),
      next: { revalidate: KEEP_SECONDS },
    });
    if (res.ok) {
      const body = (await res.json()) as T;
      answers.delete(url);
      answers.set(url, body);
      if (answers.size > KEEP_ANSWERS) answers.delete(answers.keys().next().value!);
      return body;
    }
  } catch (e) {
    return instead(`GenRank에 연결하지 못했어요: ${e instanceof Error ? e.name : "알 수 없는 오류"}`);
  }
  if (res.status === 429) {
    const seconds = Number(res.headers.get("retry-after")) || 60;
    pausedUntil = Date.now() + Math.min(seconds, 60 * 60) * 1000;
  }
  return instead(`GenRank가 ${res.status}로 답했어요.`);
}

export const searchEntities = (q: string) => get<{ entities?: ApiEntity[] }>("/entities/search", { q, limit: "20" });
export const getEntity = (id: string) => get<ApiDetail>(`/entities/${encodeURIComponent(id)}`, {});
/** 질문 하나마다 하루 한도에서 1건씩 빠진다. 순서만 다른 요청을 두 번 부르지 않게 정렬한다. */
export const getResults = (slugs: string[]) => get<ApiResults>("/questions/results", { slugs: [...slugs].sort().join(",") });
