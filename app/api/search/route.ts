import { items } from "@/lib/data";
import { searchEntities } from "@/lib/genrank";
import { allowed } from "@/lib/limit";
import { candidates, cleanQuery, savedCandidates } from "@/lib/search";

export async function GET(request: Request) {
  const q = cleanQuery(new URL(request.url).searchParams.get("q"));
  if (q.length < 2 || q.length > 40) return Response.json({ error: "두 글자부터 40자까지 넣어 주세요." }, { status: 400 });
  // API를 부를 수 없을 때는 미리 받아 둔 제품에서 찾고, 화면에 그렇게 적는다.
  const fromSaved = () => Response.json({ candidates: savedCandidates(items, q), saved: true }, { headers: { "Cache-Control": "no-store" } });
  if (!allowed(request)) return fromSaved();
  try {
    const { entities = [] } = await searchEntities(q);
    return Response.json({ candidates: candidates(entities), saved: false }, { headers: { "Cache-Control": "public, s-maxage=21600" } });
  } catch (e) {
    console.error("[search]", e instanceof Error ? e.message : e);
    return fromSaved();
  }
}
