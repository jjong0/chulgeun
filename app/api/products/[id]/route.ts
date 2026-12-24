import { items, weekStart } from "@/lib/data";
import { getEntity, getResults } from "@/lib/genrank";
import { allowed } from "@/lib/limit";
import { savedLookup, toLookup, topQuestions } from "@/lib/search";

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;

export async function GET(request: Request, { params }: RouteContext<"/api/products/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) return Response.json({ error: "없는 제품이에요." }, { status: 404 });
  const fromSaved = (error: string, status: number) => {
    const saved = savedLookup(items, weekStart, id);
    return Response.json(saved ?? { error }, { status: saved ? 200 : status, headers: { "Cache-Control": "no-store" } });
  };
  if (!allowed(request)) return fromSaved("검색을 너무 많이 했어요. 잠시 뒤에 다시 하거나, 가격을 직접 넣어 주세요.", 429);
  try {
    const detail = await getEntity(id);
    const slugs = topQuestions(detail);
    const lookup = toLookup(detail, slugs.length ? await getResults(slugs) : {}, slugs);
    return Response.json(lookup, { headers: { "Cache-Control": "public, s-maxage=21600" } });
  } catch (e) {
    console.error("[products]", e instanceof Error ? e.message : e);
    return fromSaved("지금은 AI 답변을 가져오지 못했어요. 가격을 알면 직접 넣어 주세요.", 503);
  }
}
