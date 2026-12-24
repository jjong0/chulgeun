// 실행: node --test scripts/check-prices.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { analyze, displayName, extractQuotes, pickPrice, readPrices } from "../lib/extract.mjs";
import { finishedWeek, overdue, toLatest } from "./check-prices.mjs";

const one = (s) => {
  const [p, ...rest] = readPrices(s);
  assert.equal(rest.length, 0, `가격이 하나여야 함: ${s}`);
  return [p.min, p.max];
};

test("가격 표기를 숫자로 바꾼다", () => {
  assert.deepEqual(one("35만 9천 원입니다"), [359000, 359000]);
  assert.deepEqual(one("44만 9,900원"), [449900, 449900]);
  assert.deepEqual(one("152,100원"), [152100, 152100]);
  assert.deepEqual(one("30만 원에 판매"), [300000, 300000]);
  assert.deepEqual(one("4만 원대"), [40000, 49999]);
  assert.deepEqual(one("69만원대"), [690000, 699999]);
  assert.deepEqual(one("80만원대"), [800000, 899999]);
  assert.deepEqual(one("130만 원대"), [1300000, 1399999]);
  assert.deepEqual(one("10만 원대 중반"), [130000, 169999]);
  assert.deepEqual(one("약 5만~6만 원대"), [50000, 69999]);
  assert.deepEqual(one("5만 원 ~ 7만 원대"), [50000, 79999]);
  assert.deepEqual(one("2 ~ 3만원대"), [20000, 39999]);
});

test("예산 조건은 가격으로 읽지 않는다", () => {
  assert.equal(readPrices("100만 원 이하 예산").length, 0);
  assert.equal(readPrices("6만 원 이상이면").length, 0);
});

const P = (...names) => names.map((name) => ({ id: name, name }));
const got = (text, products, floor) =>
  extractQuotes(text, products, floor).quotes.map((q) => [q.product.name, q.max]);

test("한 줄에 제품이 여럿이면 바로 앞 제품에 붙인다", () => {
  assert.deepEqual(got("가탭 A11(177,030원)이나 나패드 프로 13(359,900원)", P("가탭 A11", "나패드 프로 13")), [
    ["가탭 A11", 177030],
    ["나패드 프로 13", 359900],
  ]);
});

test("제목 아래 가격 줄은 제목 제품에 붙인다", () => {
  assert.deepEqual(got("1. 독거미 F75\n특징: 무선\n가격대: 약 5만 원 ~ 7만 원대", P("독거미 F75")), [["독거미 F75", 79999]]);
});

test("표에서 가격이 제품보다 앞에 있어도 읽는다", () => {
  assert.deepEqual(got("5만 ~ 6만 원대\t레볼루션 8\t남녀공용", P("레볼루션 8")), [["레볼루션 8", 69999]]);
});

test("구간 제목은 제품 가격이 아니다", () => {
  const r = extractQuotes("앱코 K560은 무난합니다\n3만 원대 (처음 체험용)", P("앱코 K560"));
  assert.equal(r.quotes.length, 0);
  assert.equal(r.unmatched.length, 1);
});

test("영어 이름과 한글 표기를 맞추고, 더 긴 이름을 고른다", () => {
  const products = P("Samsung Galaxy Buds 4 Pro", "Samsung Galaxy Buds 4");
  assert.deepEqual(got("갤럭시 버즈4 프로는 35만 9천 원", products), [["Samsung Galaxy Buds 4 Pro", 359000]]);
});

test("캡슐값은 본체 가격으로 읽지 않는다", () => {
  assert.deepEqual(got("지니오 S는 99,000원이고 캡슐은 개당 720원", P("지니오 S"), 30000), [["지니오 S", 99000]]);
});

test("공식가를 먼저 고르고, 값이 크게 다르면 확인 필요로 표시한다", () => {
  const p = pickPrice([
    { min: 529000, max: 529000, exact: true, quote: "최저 529,000원" },
    { min: 749000, max: 749000, exact: true, quote: "공식가 74만 9천 원" },
  ]);
  assert.equal(p.max, 749000);
  assert.equal(p.needsReview, true);
});

test("API 응답 모양 그대로 분석한다", () => {
  const r = analyze(
    { slug: "x", label: "이어폰", question: "q", floor: 10000 },
    {
      week_start: "2026-12-20",
      models: [{ model_id: "a", name: "가 AI" }],
      entities: [],
      responses: [
        { model_id: "a", status: "ok", response_text: "가폰: 4만 원대\n나폰은 120,000원\n다폰: 30만 원", entities: P("가폰프로", "나폰 X", "다폰Z") },
        { model_id: "b", status: "failed", response_text: null, entities: [] },
      ],
    },
  );
  assert.equal(r.products.length, 0); // 이름이 다르면 억지로 맞추지 않는다
  assert.equal(r.unmatched.length, 3);
});

/* 아래는 2026-12-20 주 실제 답변에서 잘못 읽었던 모양 */

test("가격이 제품 앞에서 꾸미면 뒤 제품에 붙인다", () => {
  const products = P("앤커 P31i", "QCY 멜로버즈 프로 플러스", "Samsung Galaxy Buds 4 Pro", "삼성 갤럭시 버즈3 FE");
  assert.deepEqual(got("앤커 P31i가 꼽힙니다. 4만 원대로는 QCY 멜로버즈 프로 플러스도 있습니다", products), [["QCY 멜로버즈 프로 플러스", 49999]]);
  assert.deepEqual(got("갤럭시 버즈4 프로는 30만 원대입니다. 입문용은 10만 원대의 버즈3 FE입니다", products), [
    ["Samsung Galaxy Buds 4 Pro", 399999],
    ["삼성 갤럭시 버즈3 FE", 199999],
  ]);
});

test("차액은 가격이 아니다", () => {
  assert.deepEqual(got("소니 WF-1000XM6입니다. 10만 원 정도 아끼려면 전작 XM5가 31만 원대", P("Sony WF-1000XM6", "Sony WF-1000XM5")), [
    ["Sony WF-1000XM5", 319999],
  ]);
});

test("제품명에 화면 크기가 붙어 나와도 읽고, 다른 숫자와는 섞지 않는다", () => {
  const products = P("레노버 샤오신패드", "레노버 샤오신 패드 프로 13");
  assert.deepEqual(got("레노버 샤오신패드 프로 1313인치 화면. 30만 원대", products), [["레노버 샤오신 패드 프로 13", 399999]]);
  assert.deepEqual(got("갤럭시 버즈35는 5만 원", P("갤럭시 버즈3")), []);
  assert.deepEqual(got("미라클탭 10.1: 15만원대", P("미라클 탭 10", "미라클탭 10.1인치")), [["미라클탭 10.1인치", 159999]]);
});

test("이름 뒤에 플러스나 프로가 붙으면 다른 제품이다", () => {
  assert.deepEqual(got("갤럭시탭 A9 플러스: 30만 원", P("갤럭시탭 A9")), []);
});

test("브랜드와 시리즈 이름에는 가격을 붙이지 않는다", () => {
  assert.deepEqual(got("제품명: 한성컴퓨터 보급형\n가격대: 약 2만 원 ~ 4만 원대", P("한성컴퓨터")), []);
  assert.deepEqual(got("제품명: 키크론 V 시리즈\n가격대: 약 10만 원 전후", P("V 시리즈")), []);
});

test("제목 아래 문장에 가격이라는 말이 있으면 제목 제품에 붙인다", () => {
  assert.deepEqual(got("- 유선 — 레오폴드 FC750R PD\n유선 모델로, 공식몰 표시가는 약 12만 원대예요.", P("레오폴드 FC750R PD")), [["레오폴드 FC750R PD", 129999]]);
});

test("목록에 없는 다른 제품 줄은 위 제품에 붙이지 않는다", () => {
  assert.deepEqual(got("- 베이직북 14: 69만원대\n- 갤럭시북 15: 다나와 최저가 130만 원대", P("베이직북14")), [["베이직북14", 699999]]);
});

test("근거 문장에는 가격이 들어 있고 링크 주소는 없다", () => {
  const long = "나패드 프로 13은 화면이 큽니다. " + "설명입니다. ".repeat(60) + "공식 가격은 359,000원입니다. ([a.com](https://a.com/x))";
  const { quote } = extractQuotes(long, P("나패드 프로 13")).quotes[0];
  assert.equal(quote, "공식 가격은 359,000원입니다.");
});

test("같은 제품의 다른 이름을 묶고, 출고가보다 지금 공식가를 고른다", () => {
  const response = (model_id, response_text, name) => ({ model_id, status: "ok", response_text, entities: P(name) });
  const r = analyze(
    { slug: "x", label: "태블릿", question: "q", floor: 50000 },
    {
      responses: [
        response("a", "아이패드 11세대는 한국 출고가 52만 9,000원", "iPad 11세대"),
        response("b", "iPad 11은 애플 공식가 74만 9천 원", "아이패드 11"),
      ],
    },
  );
  assert.equal(r.products.length, 1);
  assert.equal(r.products[0].price.max, 749000);
  assert.equal(r.products[0].price.needsReview, true);
});

test("화면용 이름은 한글 표기로 바꾸고 모델 번호는 그대로 둔다", () => {
  assert.equal(displayName("Samsung Galaxy Buds 4 Pro"), "삼성 갤럭시 버즈 4 프로");
  assert.equal(displayName("Sony WF-1000XM6"), "소니 WF-1000XM6");
});

test("화면용 데이터에는 가격, 근거 문장, 말한 AI가 들어간다", () => {
  const r = analyze(
    { slug: "x", label: "이어폰", question: "q", floor: 10000 },
    {
      week_start: "2026-12-20",
      question: { text: "추천해 줘" },
      models: [{ model_id: "a", name: "가 AI" }],
      responses: [{ model_id: "a", status: "ok", response_text: "나폰 X는 120,000원", entities: P("나폰 X") }],
    },
  );
  const latest = toLatest([r]);
  assert.equal(latest.weekStart, "2026-12-20");
  assert.equal(latest.items[0].question, "추천해 줘");
  assert.deepEqual(latest.items[0].products[0].prices, [{ modelId: "a", model: "가 AI", quote: "나폰 X는 120,000원", min: 120000, max: 120000 }]);
  assert.equal(latest.items[0].products[0].price.model, "가 AI");
});

test("가격이 없는 추천도 추천한 AI와 함께 남기고, 많이 추천된 순으로 둔다", () => {
  const response = (model_id, response_text, ...names) => ({ model_id, status: "ok", response_text, entities: P(...names) });
  const r = analyze(
    { slug: "x", label: "이어폰", question: "q", floor: 10000 },
    {
      week_start: "2026-12-20",
      responses: [
        response("a", "가폰 1은 120,000원, 나폰 2도 좋아요", "가폰 1", "나폰 2", "다폰 시리즈"),
        response("b", "다폰 3과 나폰 2", "다폰 3", "나폰 2", "가폰 1"),
      ],
    },
  );
  assert.deepEqual(r.products.map((p) => [p.name, p.models]), [["가폰 1", ["a", "b"]]]);
  assert.deepEqual(r.unpriced.map((p) => [p.name, p.models]), [["나폰 2", ["a", "b"]], ["다폰 3", ["b"]]]);
  const last = toLatest([r]).items[0].products.at(-1);
  assert.equal(last.price, null);
  assert.deepEqual(last.prices, []);
});

test("제조사를 빼고 부른 옛 모델의 가격을 새 모델에 붙이지 않는다", () => {
  const products = [{ id: "new", name: "Switch 2" }, { id: "old", name: "닌텐도 스위치 (OLED)" }];
  const { quotes } = extractQuotes("스위치 2 권장소비자가는 75만 8천 원으로 인상됐어요. 부담된다면 구형 스위치 OLED(46만 5천 원)도 고려할 만합니다.", products);
  assert.deepEqual(quotes.map((q) => [q.product.id, q.min]), [["new", 758000], ["old", 465000]]);
});

test("다른 제품을 설명하는 줄에 비교로 나온 제품에는 가격을 붙이지 않는다", () => {
  const products = [{ id: "airwrap", name: "다이슨 에어랩" }, { id: "flex", name: "샤크닌자 플렉스스타일" }];
  const line = "- 샤크닌자 플렉스스타일: 고가 에어랩 대안으로 거론되며 29만 원대로 소개됩니다.";
  assert.deepEqual(extractQuotes(line, products).quotes.map((q) => q.product.id), ["flex"]);
  assert.equal(extractQuotes(line, products.slice(0, 1)).quotes.length, 0);
  assert.equal(extractQuotes("- 추천: 다이슨 에어랩 59만 9천 원", products).quotes[0].product.id, "airwrap");
});

test("숫자만 남는 모델명으로는 제품을 찾지 않는다", () => {
  assert.equal(extractQuotes("배송비 포함 530점, 판매가 99,000원", [{ id: "nb", name: "뉴발란스 530" }]).quotes.length, 0);
});

test("범위의 앞쪽에 초반·후반이 붙어도 끝까지 읽는다", () => {
  assert.deepEqual(one("40만 원대 후반 ~ 60만 원대"), [460000, 699999]);
  assert.deepEqual(one("50만 원대 후반 ~ 60만 원대 초반"), [560000, 639999]);
});

test("제품 앞에서 꾸미는 가격은 뒤 제품에 붙인다", () => {
  const line = "3만원대 초경량 무선인 FURYCUBE G11(PAW3311 센서)과 4만원대 FPS 전용 Machenike L9X1(PAW3395 센서)을 함께 소개합니다.";
  const products = [{ id: "g11", name: "FURYCUBE G11" }, { id: "l9", name: "Machenike L9X1" }];
  assert.deepEqual(extractQuotes(line, products).quotes.map((q) => [q.product.id, q.min]), [["g11", 30000], ["l9", 40000]]);
  // 뒤 제품을 모를 때 그 가격을 앞 제품에 떠넘기지 않는다.
  assert.deepEqual(extractQuotes(line, products.slice(0, 1)).quotes.map((q) => q.min), [30000]);
});

test("공식 발표를 언급한 문장은 공식 가격이 아니다", () => {
  const q = (won, quote) => ({ min: won, max: won, exact: true, modelId: "m", model: "m", quote });
  assert.equal(pickPrice([q(2050400, "512GB 2,050,400원. Apple 뉴스룸 공식 발표 참고"), q(1797400, "256GB 1,797,400원")]).max, 1797400);
  assert.equal(pickPrice([q(2050400, "512GB 2,050,400원. Apple 뉴스룸 공식"), q(1797400, "256GB 1,797,400원")]).max, 1797400); // 길어서 잘린 문장
  assert.equal(pickPrice([q(300000, "최저가 30만 원"), q(359000, "삼성 공식 기준가는 35만 9천 원")]).max, 359000);
});

const found = (text, ...names) => extractQuotes(text, names.map((name) => ({ id: name, name }))).quotes.map((q) => [q.product.id, q.min]);

test("이름 뒤에 세대나 변형이 붙으면 다른 제품이다", () => {
  assert.deepEqual(found("닌텐도 스위치 2는 75만 8천 원", "닌텐도 스위치", "Switch 2"), [["Switch 2", 758000]]);
  assert.deepEqual(found("에어팟 프로 3는 36만 9천 원", "에어팟 프로"), []);
  assert.deepEqual(found("에어팟 프로 3세대 36만 9천 원", "에어팟 프로"), []);
  assert.deepEqual(found("아이폰 17e는 99만 원", "아이폰 17"), []);
  assert.deepEqual(found("갤럭시탭 S10 라이트는 47만 원", "갤럭시탭 S10"), []);
  assert.deepEqual(found("소니 WH-1000XM5는 45만 9천 원", "Sony WF-1000XM5"), []);
  // 바로 뒤의 숫자가 가격이면 같은 제품이다.
  assert.deepEqual(found("에어팟 프로 36만 9천 원", "에어팟 프로"), [["에어팟 프로", 369000]]);
  assert.deepEqual(found("에어팟 프로 369,000원", "에어팟 프로"), [["에어팟 프로", 369000]]);
  assert.deepEqual(found("에어팟 프로 30만 원대", "에어팟 프로"), [["에어팟 프로", 300000]]);
  assert.deepEqual(found("전작 XM5가 31만 원대", "Sony WF-1000XM5"), [["Sony WF-1000XM5", 310000]]);
});

test("목록에 없는 제품의 가격을 앞 제품에 떠넘기지 않는다", () => {
  assert.deepEqual(found("1. 다이슨 에어랩\n2. 샤크 플렉스스타일 (가격 29만 원대)", "다이슨 에어랩"), []);
  assert.deepEqual(found("### 다이슨 에어랩\n- 샤크 플렉스스타일 (가격 29만 원대)", "다이슨 에어랩"), []);
  assert.deepEqual(found("다이슨 에어랩이 부담되면 샤크 플렉스스타일(29만 원대)이 있어요", "다이슨 에어랩"), []);
  assert.deepEqual(found("1. 다이슨 에어랩\n- 가격: 59만 9천 원", "다이슨 에어랩"), [["다이슨 에어랩", 599000]]);
});

test("제품이 가로로 놓인 비교표는 같은 칸의 가격만 읽는다", () => {
  const table = "| 항목 | 에어팟 프로 3 | 보스 QC 울트라 |\n| --- | --- | --- |\n| 가격 | 369,000원 | 199,000원 |";
  assert.deepEqual(found(table, "에어팟 프로 3"), [["에어팟 프로 3", 369000]]);
  assert.deepEqual(found(table, "에어팟 프로 3", "보스 QC 울트라"), [["에어팟 프로 3", 369000], ["보스 QC 울트라", 199000]]);
  assert.deepEqual(found("### 에어팟 프로 3\n| 항목 | 내용 |\n| --- | --- |\n| 가격 | 369,000원 |", "에어팟 프로 3"), [["에어팟 프로 3", 369000]]);
});

test("월 할부금과 렌탈료는 제품값이 아니다", () => {
  assert.deepEqual(found("아이폰 17은 129만 원이고, 24개월 할부로 월 5만 3,750원이에요.", "아이폰 17"), [["아이폰 17", 1290000]]);
  assert.deepEqual(found("아이폰 17은 매달 약 5만 원씩 냅니다", "아이폰 17"), []);
  assert.deepEqual(found("아이폰 17 렌탈료는 4만 9,900원", "아이폰 17"), []);
  assert.deepEqual(found("아이폰 17은 2026년 9월 129만 원에 나왔어요", "아이폰 17"), [["아이폰 17", 1290000]]);
});

test("측정이 끝난 전국 측정 중 가장 최근 주를 고른다", () => {
  const run = (week_start, status, scope = "national") => ({ week_start, status, scope });
  assert.equal(finishedWeek([run("2026-12-27", "running"), run("2026-12-20", "completed"), run("2026-12-13", "completed")]), "2026-12-20");
  assert.equal(finishedWeek([run("2026-12-13", "completed"), run("2026-12-20", "completed"), run("2026-12-27", "failed")]), "2026-12-20");
  assert.equal(finishedWeek([run("2026-12-27", "completed", "regional"), run("2026-12-20", "completed")]), "2026-12-20");
  assert.equal(finishedWeek([run("2026-12-27", "running")]), null);
});

test("월요일에도 이번 주 데이터가 없으면 늦은 것으로 본다", () => {
  const at = (kst) => Date.parse(`${kst}+09:00`);
  assert.equal(overdue("2026-12-20", at("2026-12-26T23:59")), false); // 토요일
  assert.equal(overdue("2026-12-20", at("2026-12-27T07:17")), false); // 일요일
  assert.equal(overdue("2026-12-20", at("2026-12-28T00:01")), true); // 월요일
  assert.equal(overdue("2026-12-27", at("2026-12-28T07:17")), false);
  assert.equal(overdue("2026-12-27", at("2027-01-02T12:00")), false); // 해가 바뀐 같은 주
  assert.equal(overdue("2026-12-27", at("2027-01-04T07:17")), true);
});
