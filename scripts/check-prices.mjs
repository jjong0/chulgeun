// GenRank의 AI 답변 원문에서 제품별 가격을 뽑아, 품목으로 쓸 수 있는지 확인한다.
// 실행: node --env-file=.env.local scripts/check-prices.mjs   (Node 20.6 이상)
import { mkdir, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { analyze, displayName } from "../lib/extract.mjs";

const API = "https://www.genrank.com/api/v2";

// floor: 이보다 싼 금액은 본체 가격이 아니라 캡슐값 같은 부속 가격으로 보고 버린다.
export const ITEMS = [
  { slug: "earphones", label: "무선 이어폰", question: "electronics-audio-best-general", floor: 10_000 },
  { slug: "keyboards", label: "기계식 키보드", question: "electronics-peripherals-best-general-2", floor: 10_000 },
  { slug: "laptops", label: "대학생 노트북", question: "electronics-computers-best-general", floor: 200_000 },
  { slug: "tablets", label: "태블릿", question: "electronics-phones-best-general-6", floor: 50_000 },
  { slug: "coffee-machines", label: "캡슐 커피머신", question: "home-coffee-machines-transactional-capsule", floor: 30_000 },
];

/* ---------- 화면에 쓸 데이터 ---------- */

export function toLatest(report) {
  return {
    weekStart: report[0].weekStart,
    items: report.map((r) => ({
      slug: r.slug,
      label: r.label,
      question: r.questionText,
      questionSlug: r.questionSlug,
      products: [
        ...r.products.map((p) => ({
          entityId: p.entityId,
          name: displayName(p.name),
          models: p.models,
          price: p.price,
          prices: p.quotes.map(({ modelId, model, quote, min, max }) => ({ modelId, model, quote, min, max })),
        })),
        // 답변에 가격이 없던 추천. 화면에서 가격을 직접 넣을 수 있다.
        ...r.unpriced.map((p) => ({ entityId: p.entityId, name: displayName(p.name), models: p.models, price: null, prices: [] })),
      ],
    })),
  };
}

/* ---------- API ---------- */

async function fetchResults(key) {
  const query = new URLSearchParams({ slugs: ITEMS.map((i) => i.question).join(","), language: "ko" });
  const res = await fetch(`${API}/questions/results?${query}`, {
    headers: { Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(30_000),
  });
  const body = await res.json().catch(() => null);
  if (res.ok) return body;
  const hint = {
    401: "키가 틀렸거나 재발급으로 멈춘 키예요. .env.local을 확인하세요.",
    429: `한도를 넘었어요. ${res.headers.get("retry-after") ?? "?"}초 뒤에 다시 실행하세요.`,
    503: "GenRank 서버가 응답하지 않았어요. 잠시 뒤 다시 실행하세요.",
  }[res.status];
  throw new Error(`GenRank ${res.status} ${body?.code ?? ""}: ${hint ?? body?.error ?? "알 수 없는 오류"}`);
}

async function main() {
  const key = process.env.GENRANK_API_KEY;
  if (!key) throw new Error("GENRANK_API_KEY가 없어요. .env.local에 넣고 --env-file=.env.local을 붙여 실행하세요.");

  const body = await fetchResults(key);
  const bySlug = new Map((body.results ?? []).map((r) => [r.question.slug, r]));
  const report = [];
  const won = (n) => n.toLocaleString("ko-KR");

  for (const item of ITEMS) {
    const result = bySlug.get(item.question);
    if (!result) {
      console.log(`\n✕ ${item.label}: 결과를 받지 못했어요 (${item.question})`);
      continue;
    }
    const r = analyze(item, result);
    report.push(r);
    console.log(`\n${r.pass ? "○ 통과" : "✕ 부족"}  ${r.label}: 가격이 있는 제품 ${r.products.length}개 (${r.weekStart} 주)`);
    for (const p of r.products) {
      const { min, max, needsReview } = p.price;
      const ais = new Set(p.quotes.map((q) => q.model)).size;
      console.log(`   ${min === max ? `${won(min)}원` : `${won(min)}~${won(max)}원`}  ${p.name}  AI ${ais}곳${needsReview ? "  [확인 필요]" : ""}`);
    }
    if (r.unmatched.length) console.log(`   제품을 못 찾은 가격 문장 ${r.unmatched.length}개`);
  }

  await mkdir("data", { recursive: true });
  await writeFile("data/price-check.json", JSON.stringify(report, null, 2));
  console.log(`\n통과 ${report.filter((r) => r.pass).length}/${ITEMS.length}. 근거 문장은 data/price-check.json에 저장했어요.`);

  // 하나라도 모자라면 화면은 지난 데이터를 그대로 쓴다.
  if (report.length === ITEMS.length && report.every((r) => r.pass)) {
    await writeFile("data/latest.json", JSON.stringify(toLatest(report), null, 2) + "\n");
    console.log("화면에 쓸 data/latest.json도 갱신했어요.");
  } else {
    console.log("통과하지 못한 품목이 있어 data/latest.json은 바꾸지 않았어요.");
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e.name === "TimeoutError" ? "30초 안에 응답이 없었어요. 다시 실행해 주세요." : e.message);
    process.exitCode = 1;
  });
}
