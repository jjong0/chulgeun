// AI 답변 원문에서 제품별 가격을 뽑는 규칙. 서버 검색과 scripts/check-prices.mjs가 함께 쓴다.

/* ---------- 가격 읽기 ---------- */

const MAN = 10_000;
const toNumber = (s) => Number(s.replaceAll(",", ""));

// "4만 원대" → 4~4.9만, "30만 원대" → 30~39.9만, "130만 원대" → 130~139.9만, "100만 원대" → 100~199.9만
const bandWidth = (man) => (man >= 100 && man % 100 === 0 ? 100 : man >= 10 && man % 10 === 0 ? 10 : 1);

function band(man, part) {
  const min = man * MAN;
  const width = bandWidth(man) * MAN;
  const [from, to] = { 초반: [0, 0.4], 중반: [0.3, 0.7], 후반: [0.6, 1] }[part] ?? [0, 1];
  return { min: Math.round(min + width * from), max: Math.round(min + width * to) - 1 };
}

const N = String.raw`\d[\d,]*(?:\.\d+)?`;
const PATTERNS = [
  { // 5만~6만 원대, 5만 원 ~ 7만 원대, 20~30만 원대, 40만 원대 후반 ~ 60만 원대 초반
    re: new RegExp(String.raw`(${N})\s*(?:만\s*원?대?)?\s*(초반|중반|후반)?\s*\\?[~∼～〜]\s*(${N})\s*만\s*원(?:(대)(?:\s*(초반|중반|후반))?)?`, "g"),
    read: (m) => {
      const [a, b] = [toNumber(m[1]), toNumber(m[3])];
      return { min: band(a, m[2]).min, max: m[4] ? band(b, m[5]).max : b * MAN };
    },
  },
  { // 35만 9천 원, 44만 9,900원
    re: new RegExp(String.raw`(${N})\s*만\s*(?:(\d)\s*천|(\d{1,3}(?:,\d{3})|\d{3,4}))\s*원`, "g"),
    read: (m) => {
      const won = toNumber(m[1]) * MAN + (m[2] ? Number(m[2]) * 1000 : toNumber(m[3]));
      return { min: won, max: won };
    },
  },
  { // 4만 원대, 10만 원대 중반, 30만 원
    re: new RegExp(String.raw`(${N})\s*만\s*원(?:(대)(?:\s*(초반|중반|후반))?)?`, "g"),
    read: (m) => (m[2] ? band(toNumber(m[1]), m[3]) : { min: toNumber(m[1]) * MAN, max: toNumber(m[1]) * MAN }),
  },
  { // 152,100원
    re: /(\d{1,3}(?:,\d{3})+|\d{4,})\s*원/g,
    read: (m) => ({ min: toNumber(m[1]), max: toNumber(m[1]) }),
  },
];

const LIMIT = /^\s*(?:이하|미만|이상|이내|초과|까지)/; // 예산 조건이지 가격이 아니다
const NOT_PRICE = /^\s*(?:정도|가량|쯤)?\s*(?:를|을)?\s*(?:아끼|아낄|저렴|할인|차이|적립|더\s)/; // 차액이지 가격이 아니다
// "월 5만 3,750원", "렌탈료는 4만 원", "5만 원씩": 나눠 내는 돈이지 제품값이 아니다. "9월 129만 원"의 월은 달 이름이다.
const MONTHLY_BEFORE = /(?:(?<![\d가-힣])월|매월|매달|한\s*달에?|렌탈(?:료|비)?|구독료?|할부금?|납입금)\s*(?:은|는|이|가|로|으로)?\s*(?:약|대략|최저|최대)?\s*$/;
const MONTHLY_AFTER = /^\s*(?:\/\s*(?:월|개월)|씩|\(월)/;
const ROUGH = /^\s*(?:안팎|전후|내외|정도|선)|^\s*수준/;

export function readPrices(line) {
  const found = [];
  const taken = [];
  for (const { re, read } of PATTERNS) {
    for (const m of line.matchAll(re)) {
      const start = m.index;
      const end = start + m[0].length;
      if (taken.some(([a, b]) => start < b && end > a)) continue;
      taken.push([start, end]);
      const after = line.slice(end);
      if (LIMIT.test(after) || NOT_PRICE.test(after) || MONTHLY_AFTER.test(after) || MONTHLY_BEFORE.test(line.slice(0, start))) continue;
      const price = read(m);
      if (!(price.max >= price.min)) continue;
      found.push({ ...price, start, end, exact: price.min === price.max && !ROUGH.test(after) });
    }
  }
  return found.sort((a, b) => a.start - b.start);
}

/* ---------- 제품 이름 찾기 ---------- */

// API가 이름을 영어로 줄 때 답변 속 한글 표기와 맞추기 위한 사전
const WORDS = {
  samsung: "삼성", galaxy: "갤럭시", buds: "버즈", tab: "탭", book: "북", apple: "애플", airpods: "에어팟",
  ipad: "아이패드", macbook: "맥북", air: "에어", pro: "프로", plus: "플러스", max: "맥스", mini: "미니",
  sony: "소니", lenovo: "레노버", xiaomi: "샤오미", logitech: "로지텍", keychron: "키크론", leopold: "레오폴드",
  nespresso: "네스프레소", essenza: "에센자", vertuo: "버츄오", pop: "팝", nescafé: "네스카페", nescafe: "네스카페",
  dolce: "돌체", gusto: "구스토", genio: "지니오", basic: "베이직", soundcore: "사운드코어", anker: "앤커",
  slim: "슬림", lite: "라이트", edge: "엣지", rainy: "레이니", legion: "리전", nintendo: "닌텐도", switch: "스위치", iphone: "아이폰", dyson: "다이슨",
  playstation: "플레이스테이션", ultra: "울트라", watch: "워치", nike: "나이키", adidas: "아디다스", samba: "삼바",
};
const MAKERS = /^(?:삼성전자|삼성|애플|소니|lg전자|lg|네스카페|네스프레소|레노버|앤커|엘지|베이직스|qcy|닌텐도|다이슨|나이키|아디다스|뉴발란스|로보락)/;
const KIND = /(?:(?:유선|무선)?기계식키보드|(?:유선|무선)?키보드|태블릿pc|태블릿|노트북|인치)$/; // 이름 끝에 붙은 품목명
// 이름 바로 뒤에 이 말이 붙으면 다른 제품이다: "갤럭시탭 A9" 뒤의 "플러스"
const VARIANT = /^(?:플러스|프로(?!세서|그램)|울트라|맥스|미니(?!게임)|에어(?!프라이)|라이트|엣지|슬림|디지털에디션|oled|fe|e(?![a-z]))/;
// "에어팟 프로" 뒤의 "3는", "3세대". 뒤가 "36만 9천 원"이나 "11인치"면 세대가 아니다.
const GENERATION = /^\s?\d{1,2}(?:\s?세대|(?=(?:은|는|이|가|의|도|를|을|와|과|로)(?:\s|$)|\s*[):|,(]|\s+[가-힣]|\s*$))(?!\s*(?:만|천|원|인치|형|개|번|위|곳|종|년|월|일|시간|가지|명|배|단))/;

// 글자만 남긴 문자열과, 각 글자의 원래 위치를 함께 만든다.
export function squash(text) {
  let out = "";
  const at = [];
  for (const m of text.toLowerCase().matchAll(/[a-zé]+|[가-힣0-9]|\+/g)) {
    const word = m[0] === "+" ? "플러스" : WORDS[m[0]] ?? m[0];
    for (const ch of word) {
      out += ch;
      at.push(m.index);
    }
  }
  return { out, at };
}

// 답변이 제품을 줄여 부르는 방식까지 포함한 검색어
function keysOf(name) {
  const full = squash(name).out;
  const keys = new Set([full, full.replace(MAKERS, "")]);
  const bare = squash(name.replace(/\([^)]*\)/g, "")).out;
  if (/\d/.test(bare)) keys.add(bare).add(bare.replace(MAKERS, ""));
  for (const key of [...keys]) {
    const noKind = key.replace(KIND, "");
    if (noKind.length >= 5) keys.add(noKind);
    const noLine = key.replace(/^갤럭시/, ""); // "버즈3 FE"
    if (noLine.length >= 5) keys.add(noLine);
    const model = key.match(/1000(xm\d)$/); // "WF-1000XM5"를 "XM5"로 부른다
    if (model) keys.add(model[1]);
  }
  return [...keys].filter((key) => key.length >= 3 && !/^\d+$/.test(key)); // "뉴발란스 530"을 "530"만으로 찾지 않는다
}

// 브랜드나 시리즈 이름은 값을 매길 수 있는 제품이 아니다: "한성컴퓨터", "V 시리즈"
export const isGeneric = (name) => /시리즈|계열|라인$/.test(name) || !/[\s\d]/.test(name.replace(/\([^)]*\)/g, "").trim());

// 같은 제품을 다르게 적은 이름을 하나로 묶는다: "iPad 11세대"와 "아이패드 11"
export const sameKey = (name) => squash(name).out.replace(MAKERS, "").replace(/세대$/, "");

export function findMentions(line, products) {
  const { out, at } = squash(line);
  const hits = [];
  for (const product of products) {
    for (const key of keysOf(product.name)) {
      for (let i = out.indexOf(key); i !== -1; i = out.indexOf(key, i + 1)) {
        // "버즈3"이 "버즈35"에 걸리지 않게 한다.
        const next = i + key.length;
        // 단, "프로 1313인치"처럼 화면 크기가 붙어 나온 것은 같은 제품이다.
        const rest = line.slice((at[next - 1] ?? 0) + 1);
        if (/\d$/.test(key) && /^\.?\d/.test(rest) && !/^(?:\d{2}(?:\.\d+)?|\d\.\d+)인치/.test(rest)) continue;
        if (VARIANT.test(out.slice(next)) || (!/\d$/.test(key) && GENERATION.test(rest))) continue;
        // "WH-1000XM5"의 XM5는 이어폰 WF-1000XM5가 아니다.
        const line1000 = out.slice(0, i).match(/w[hf]1000$/)?.[0];
        if (line1000 && /^xm\d$/.test(key) && !squash(product.name).out.includes(line1000)) continue;
        hits.push({ product, from: i, to: next, start: at[i], end: at[next - 1] + 1 });
      }
    }
  }
  // 겹치면 더 긴 이름만 남긴다: "지니오 S"보다 "지니오 S 플러스"
  return hits
    .sort((a, b) => b.to - b.from - (a.to - a.from))
    .filter((h, i, all) => !all.slice(0, i).some((x) => h.from < x.to && h.to > x.from))
    .sort((a, b) => a.start - b.start);
}

/* ---------- 답변 하나에서 제품별 가격 뽑기 ---------- */

const PART_PRICE = /(?:개당|잔당|캡슐\s*(?:1개|값|가격)|\d+개에)[^,.]{0,14}$/;
const PRICE_LINE = /가격|최저가|판매가|판매처|표시가|정가|출시가|출고가/;
const BUDGET_LINE = /예산|추천 대상/; // 제품값이 아니라 사는 사람의 조건
// "- 갤럭시북 15: 설명"처럼 다른 제품을 새로 꺼내는 줄. "가격대:", "특징:"은 위 제목에 딸린 줄이다.
const NEW_SUBJECT = /^[\s*\-•·]*(?![^:]*(?:가격|최저가|판매|특징|장점|단점|포인트))[^:]{2,40}:\s/;
const COMPARED = /^[a-z0-9]*\s*(?:의\s*)?(?:대안|대비|보다|대신)/i; // "에어랩 대안으로"의 에어랩은 견줄 상대일 뿐이다
const OWN_LINE = /^(?:#+|\d+\.)\s*(?!(?:가격|최저가|판매|출고|정가))|^[\s*\-•·]*(?![^(]*(?:가격|최저가|판매|특징|장점|단점|포인트))[^:(]{2,40}\((?:가격|최저가|판매가)/; // 새 번호나 "샤크 플렉스스타일 (가격 …"은 위 제목 이야기가 아니다
const TURNS_TO = /부담(?:되면|된다면|스럽다면|이 되면)|비싸(?:면|다면)|아니면|반면/; // "에어랩이 부담되면 …" 뒤는 다른 제품 이야기다
const PRICE_ROW = /^\s*(?:[^|\t]*(?:가격|최저가|판매가|출고가|정가)[^|\t]*)$/;
const LEADS_TO = /^(?:의|짜리|로는|에는)\s+$/; // "10만 원대의 버즈3 FE"

// "3만원대 초경량 무선인 G11과 4만원대 FPS 전용 L9X1"처럼 꾸미는 말을 사이에 두고 뒤 제품을 가리킨다.
const DESCRIBES = /^\s+(?!.*(?:그리고|또는|혹은|및|보다)\s)[가-힣a-z·\-\s]{1,18}\s$/i;
const NEXT_ONE = /(?:과|와|및)\s*$/; // 가격 바로 앞이 "…과"이면 앞 제품 이야기는 끝났다

// 링크 주소와 답변에 섞인 인용 표식을 지운다.
const clean = (s) =>
  s.replaceAll("**", "").replace(/\s*\(\[[^\]]*\]\([^)]*\)\)/g, "").replace(/\]\([^)]*\)/g, "]").replace(/\s*_[\w-]{10,}(?=\s|\)|$)/g, "").trim();

// 가격이 들어 있는 문장만 근거로 남긴다.
function sentenceAt(line, start, end) {
  const from = Math.max(0, ...[...line.slice(0, start).matchAll(/[.!?]\s+/g)].map((m) => m.index + m[0].length));
  const stop = line.slice(end).search(/[.!?](?:\s|$)/);
  const to = stop === -1 ? line.length : end + stop + 1;
  return line.slice(Math.max(from, start - 150), Math.min(to, end + 80)).trim();
}

export function extractQuotes(text, products, floor = 0) {
  const quotes = [];
  const unmatched = [];
  let heading = null; // 바로 위 제목 줄에 나온 제품
  let header = null; // 지금 읽는 표의 첫 줄
  for (const raw of text.split("\n")) {
    const line = clean(raw);
    if (!line) continue;
    const cut = line.includes("|") ? "|" : line.includes("\t") ? "\t" : null;
    const cells = cut ? line.split(cut) : null;
    if (!cells) header = null;
    else header ??= cells;
    const mentions = findMentions(line, products);
    const prices = readPrices(line).filter(
      (p) => p.max >= floor && !PART_PRICE.test(line.slice(Math.max(0, p.start - 24), p.start)),
    );
    if (!prices.length) {
      if (mentions.length === 1) heading = mentions[0].product;
      else if (mentions.length > 1 || /^(?:#|\d+\.\s)/.test(line)) heading = null;
      continue;
    }
    // "| 가격 | 369,000원 | 199,000원 |": 제품이 가로로 놓인 표는 첫 줄의 같은 칸이 그 가격의 제품이다.
    const across = cells && header !== cells && !mentions.length && PRICE_ROW.test(cells.find((c) => c.trim()) ?? "") && cells.filter((c) => c.trim()).length > 2;
    for (const price of prices) {
      if (across) {
        const above = findMentions(header[line.slice(0, price.start).split(cut).length - 1] ?? "", products)[0]?.product;
        if (above && !isGeneric(above.name)) quotes.push({ product: above, min: price.min, max: price.max, exact: price.exact, quote: `${above.name}: ${line.slice(price.start, price.end).trim()}` });
        else unmatched.push(line.slice(0, 120));
        continue;
      }
      const before = NEXT_ONE.test(line.slice(0, price.start)) ? undefined : mentions.filter((m) => m.start < price.start && !COMPARED.test(line.slice(m.end)) && !TURNS_TO.test(line.slice(m.end, price.start))).at(-1);
      const led = mentions.find((m) => m.start >= price.end && LEADS_TO.test(line.slice(price.end, m.start)))
        ?? (line[price.end - 1] === "대" ? mentions.filter((m) => m.start >= price.end).slice(0, 1).find((m) => DESCRIBES.test(line.slice(price.end, m.start))) : undefined);
      const inTable = line.includes("\t") || line.includes("|");
      const product =
        led?.product ||
        before?.product ||
        (inTable && mentions[0]?.product) ||
        (mentions.every((m) => isGeneric(m.product.name)) && PRICE_LINE.test(line) && !BUDGET_LINE.test(line) && !NEW_SUBJECT.test(line) && !OWN_LINE.test(line) && heading);
      if (product && !isGeneric(product.name))
        quotes.push({ product, min: price.min, max: price.max, exact: price.exact, quote: inTable ? line.slice(0, 200) : sentenceAt(line, price.start, price.end) });
      else unmatched.push(line.slice(0, 120));
    }
    if (mentions.length === 1) heading = mentions[0].product;
  }
  return { quotes, unmatched };
}

// 공식가라고 밝힌 값 → 출고가·정가 → 정확한 금액 → 가장 좁은 범위 순서로 고른다.
// 출고가는 출시 때 값이라 지금 공식가와 다를 수 있다.
export function pickPrice(quotes) {
  const score = (q) => (!q.exact ? 3 : /공식(?!\s*(?:발표|뉴스|자료|출시|인증|수입|$))/.test(q.quote) ? 0 : /출고가|기준가|정가/.test(q.quote) ? 1 : 2);
  const best = [...quotes].sort((a, b) => score(a) - score(b) || a.max - a.min - (b.max - b.min) || a.max - b.max)[0];
  const lo = Math.min(...quotes.map((q) => q.max));
  const hi = Math.max(...quotes.map((q) => q.max));
  return { min: best.min, max: best.max, modelId: best.modelId, model: best.model, quote: best.quote, needsReview: !best.exact || hi / lo > 1.3 };
}

// 이름 속 영어를 답변에서 쓰는 한글 표기로 바꾼다. "Sony WF-1000XM6" → "소니 WF-1000XM6"
export const displayName = (name) => name.replace(/[a-zé]+/gi, (word) => WORDS[word.toLowerCase()] ?? word);

const PASS = 3; // 가격이 있는 제품이 이만큼은 있어야 품목으로 쓴다

export function analyze(item, result) {
  const modelNames = new Map((result.models ?? []).map((m) => [m.model_id, m.name]));
  const products = new Map();
  const unmatched = [];
  for (const res of result.responses ?? []) {
    if (res.status !== "ok" || !res.response_text) continue;
    const known = [...(res.entities ?? []), ...(result.entities ?? [])].filter((e) => e?.name);
    const found = extractQuotes(res.response_text, known, item.floor);
    unmatched.push(...found.unmatched);
    for (const { product, ...quote } of found.quotes) {
      const id = sameKey(product.name);
      if (!products.has(id)) products.set(id, { entityId: product.id ?? product.name, name: product.name, quotes: [] });
      products.get(id).quotes.push({ ...quote, modelId: res.model_id, model: modelNames.get(res.model_id) ?? res.model_id });
    }
  }
  // 이번 주 답변에 나온 제품마다 추천한 AI를 모은다. 가격이 없어도 빼지 않는다.
  const named = new Map();
  for (const res of result.responses ?? []) {
    if (res.status !== "ok") continue;
    for (const e of res.entities ?? []) {
      if (!e?.name || isGeneric(e.name)) continue;
      const id = sameKey(e.name);
      if (!named.has(id)) named.set(id, { entityId: e.id ?? e.name, name: e.name, models: new Set() });
      named.get(id).models.add(modelNames.get(res.model_id) ?? res.model_id);
    }
  }
  const list = [...products]
    .map(([id, p]) => ({ ...p, price: pickPrice(p.quotes), models: [...new Set([...(named.get(id)?.models ?? []), ...p.quotes.map((q) => q.model)])] }))
    .sort((a, b) => a.price.max - b.price.max);
  const unpriced = [...named]
    .filter(([id]) => !products.has(id))
    .map(([, p]) => ({ ...p, models: [...p.models] }))
    .sort((a, b) => b.models.length - a.models.length);
  return { slug: item.slug, label: item.label, questionSlug: item.question, questionText: result.question?.text, weekStart: result.week_start, pass: list.length >= PASS, products: list, unpriced, unmatched };
}
