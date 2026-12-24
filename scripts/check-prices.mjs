// GenRank의 AI 답변 원문에서 제품별 가격을 뽑아, 품목으로 쓸 수 있는지 확인한다.
// 실행: npm run check-prices
// --if-new를 붙이면 새 주 측정이 끝났을 때만 답변을 받는다. 매주 도는 .github/workflows/update-prices.yml이 쓴다.
import { mkdir, readFile, writeFile } from "node:fs/promises";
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

/** 측정이 끝난 가장 최근 주. 측정 중이거나 실패한 주는 답변이 덜 모였으므로 쓰지 않는다. */
export function finishedWeek(runs) {
  const weeks = runs.filter((r) => r.scope === "national" && r.status === "completed").map((r) => r.week_start);
  return weeks.sort().at(-1) ?? null;
}

/** 월요일(한국 시간)이 됐는데도 이번 주 데이터가 없으면 측정이 늦거나 실패한 것이다. */
export function overdue(saved, now = Date.now()) {
  const today = new Date(now + 9 * 60 * 60_000);
  const day = today.getUTCDay();
  if (day === 0) return false; // 일요일에는 아직 측정 중일 수 있다
  today.setUTCDate(today.getUTCDate() - day);
  return saved < today.toISOString().slice(0, 10);
}

async function get(path, params, key) {
  const query = new URLSearchParams({ ...params, language: "ko" });
  const res = await fetch(`${API}${path}?${query}`, {
    headers: { Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(30_000),
  });
  const body = await res.json().catch(() => null);
  if (res.ok) return body;
  const hint = {
    401: "키가 틀렸거나 재발급으로 멈춘 키예요. .env.local이나 GitHub 저장소의 비밀 값을 확인하세요.",
    429: `한도를 넘었어요. ${res.headers.get("retry-after") ?? "?"}초 뒤에 다시 실행하세요.`,
    503: "GenRank 서버가 응답하지 않았어요. 잠시 뒤 다시 실행하세요.",
  }[res.status];
  throw new Error(`GenRank ${res.status} ${body?.code ?? ""}: ${hint ?? body?.error ?? "알 수 없는 오류"}`);
}

async function main() {
  const key = process.env.GENRANK_API_KEY;
  if (!key) throw new Error("GENRANK_API_KEY가 없어요. .env.local이나 GitHub 저장소의 비밀 값에 넣어 주세요.");

  const week = finishedWeek((await get("/runs", { weeks: "4" }, key)).runs ?? []);
  if (!week) throw new Error("최근 4주 안에 끝난 측정이 없어요.");
  if (process.argv.includes("--if-new")) {
    const saved = await readFile("data/latest.json", "utf8").then((s) => JSON.parse(s).weekStart, () => "");
    if (saved >= week && overdue(saved)) throw new Error(`이번 주 측정이 아직 끝나지 않았어요. 지금 데이터는 ${saved} 주예요.`);
    if (saved >= week) {
      console.log(`이미 ${saved} 주 데이터예요. 새로 끝난 측정이 없어요.`);
      return;
    }
  }

  const body = await get("/questions/results", { slugs: ITEMS.map((i) => i.question).join(",") }, key);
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

  // 하나라도 모자라거나 측정이 끝난 주의 답변이 아니면 화면은 지난 데이터를 그대로 쓴다.
  if (report.length === ITEMS.length && report.every((r) => r.pass && r.weekStart === week)) {
    await writeFile("data/latest.json", JSON.stringify(toLatest(report), null, 2) + "\n");
    console.log("화면에 쓸 data/latest.json도 갱신했어요.");
  } else {
    console.log(`${week} 주 데이터가 모두 통과하지 못해 data/latest.json은 바꾸지 않았어요.`);
    process.exitCode = 1; // 매주 도는 작업이 실패로 끝나 알림이 가게 한다
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e.name === "TimeoutError" ? "30초 안에 응답이 없었어요. 다시 실행해 주세요." : e.message);
    process.exitCode = 1;
  });
}
