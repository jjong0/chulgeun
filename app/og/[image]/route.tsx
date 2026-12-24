import { ImageResponse } from "next/og";
import { getItem } from "@/lib/data";
import { SUNDAY_FIRST, inkOf, monthCells } from "@/lib/calendar";
import { WEEKDAYS } from "@/lib/format";
import { DEFAULT_PLAN } from "@/lib/plan";
import { DEFAULT_PLAN_TEXT, monthExample, ogImages } from "@/lib/site";

// 색은 app/globals.css와 맞춘다.
const PRINT = "#17503a";
const RED = "#d0201a";
const INK = { red: RED, blue: "#1552b0", black: "#000" };

// 빌드할 때 /og/earphones.png 같은 정적 그림 파일로 만들어 둔다.
export const dynamic = "force-static";
export const dynamicParams = false;
export const generateStaticParams = () => ogImages.map((name) => ({ image: `${name}.png` }));

/** 빌드 중에 연결이 한 번 끊겼다고 배포가 멈추지 않게 세 번까지 받아 본다. */
async function download(url: string, tries = 3): Promise<Response> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    return res;
  } catch (e) {
    if (tries <= 1) throw e;
    await new Promise((done) => setTimeout(done, 500));
    return download(url, tries - 1);
  }
}

/** 그림에 쓰는 글자만 담은 글꼴을 받는다. ImageResponse는 woff2를 읽지 못해 ttf가 필요하다. */
async function loadFont(family: string, text: string): Promise<ArrayBuffer> {
  const css = await download(`https://fonts.googleapis.com/css2?family=${family}&text=${encodeURIComponent(text)}`).then((r) => r.text());
  const url = css.match(/src: url\((.+?)\) format\('(?:truetype|opentype)'\)/)?.[1];
  if (!url) throw new Error(`공유 이미지 글꼴을 받지 못했어요: ${family}`);
  return download(url).then((r) => r.arrayBuffer());
}

export async function GET(_: Request, { params }: RouteContext<"/og/[image]">) {
  const name = (await params).image.replace(/\.png$/, "");
  const item = getItem(name) ?? getItem("earphones");
  if (!item) throw new Error("data/latest.json에 이어폰이 없어요.");
  const example = monthExample(item);
  if (!example) throw new Error(`공유 이미지에 그릴 ${item.label} 예시가 없어요.`);
  const { month, shifts } = example;
  const lines =
    name === "home" ? ["그 이어폰,", "몇 번 더", "출근해야 돼?"] : name === "stamp" ? ["오늘도", "출근했어?"] : [`${item.label},`, "몇 번", "출근하면 돼?"];
  const count = `${example.upTo ? "최대 " : ""}${shifts.length}번 출근`;
  const year = `${month.slice(0, 4)}년`;
  const cells = monthCells(month);
  const stamped = new Map(shifts.map((s, i) => [s.date, i === shifts.length - 1]));

  const [title, body, numerals] = await Promise.all([
    loadFont("Gothic+A1:wght@900", [...lines, count, "월", ...WEEKDAYS].join("")),
    loadFont("Gothic+A1:wght@700", [example.name, DEFAULT_PLAN_TEXT, year].join("")),
    loadFont("Archivo:wdth,wght@78,800", "0123456789"),
  ]);

  // 화면과 같은 벽걸이 달력. ImageResponse는 grid를 그리지 못해 flex로 칸을 나눈다.
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#fff", fontFamily: "Body", color: "#000" }}>
        <div style={{ height: 34, display: "flex", alignItems: "center", justifyContent: "center", background: PRINT }}>
          <div style={{ width: 16, height: 16, borderRadius: 8, background: "#c3ccc8" }} />
        </div>
        <div style={{ flex: 1, display: "flex" }}>
          <div style={{ width: 580, display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "44px 0 44px 48px" }}>
            <div style={{ display: "flex", flexDirection: "column", fontFamily: "Title", fontSize: lines[0].length > 7 ? 82 : 92, lineHeight: 1.16, letterSpacing: "-0.055em" }}>
              {lines.map((line) => (
                <span key={line}>{line}</span>
              ))}
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: 30 }}>{example.name}</span>
              <span style={{ marginTop: 8, fontFamily: "Title", fontSize: 72, lineHeight: 1.2, letterSpacing: "-0.055em", color: RED }}>{count}</span>
              <span style={{ marginTop: 6, fontSize: 24, color: "#555d59" }}>{DEFAULT_PLAN_TEXT}</span>
            </div>
          </div>
          <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "18px 40px 0 16px" }}>
            <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "center", color: RED }}>
              <span style={{ marginRight: 16, marginBottom: 12, fontSize: 24, color: "#000" }}>{year}</span>
              <span style={{ fontFamily: "Numerals", fontSize: 112, lineHeight: 1, letterSpacing: "-0.04em" }}>{Number(month.slice(5))}</span>
              <span style={{ marginLeft: 6, marginBottom: 12, fontFamily: "Title", fontSize: 28 }}>월</span>
            </div>
            <div style={{ display: "flex", marginTop: 4, borderTop: "3px solid #000", borderBottom: "3px solid #000", fontFamily: "Title", fontSize: 24 }}>
              {SUNDAY_FIRST.map((day) => {
                const works = DEFAULT_PLAN.hoursByDay[day] > 0;
                const ink = day === 6 ? INK.red : day === 5 ? INK.blue : INK.black;
                return (
                  <div key={day} style={{ flex: 1, height: 46, display: "flex", alignItems: "center", justifyContent: "center", background: works ? ink : "#fff", color: works ? "#fff" : ink }}>
                    {WEEKDAYS[day]}
                  </div>
                );
              })}
            </div>
            <div style={{ display: "flex", flexWrap: "wrap" }}>
              {cells.map((date, i) => {
                const final = date ? stamped.get(date) : undefined;
                return (
                  <div key={i} style={{ width: "14.28%", height: cells.length > 35 ? 62 : 74, display: "flex", alignItems: "center", justifyContent: "center", borderBottom: "1px solid #c4c9c6" }}>
                    <div style={{ width: 58, height: 58, display: "flex", alignItems: "center", justifyContent: "center", border: final === undefined ? "5px solid transparent" : `5px solid ${RED}`, borderRadius: 29, background: final ? RED : "transparent", color: final ? "#fff" : date ? INK[inkOf(date)] : "#fff", fontFamily: "Numerals", fontSize: 38, letterSpacing: "-0.03em" }}>
                      {date ? Number(date.slice(8)) : ""}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: [
        { name: "Title", data: title, weight: 900 },
        { name: "Body", data: body, weight: 700 },
        { name: "Numerals", data: numerals, weight: 800 },
      ],
    },
  );
}
