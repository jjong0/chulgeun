import test, { after, mock } from "node:test";
import assert from "node:assert/strict";
import { getResults, searchEntities } from "./genrank.ts";

process.env.GENRANK_API_KEY = "test-key";
let calls: string[] = [];
let reply = () => Response.json({ entities: [] });
mock.method(globalThis, "fetch", async (url: string) => {
  calls.push(url);
  return reply();
});
mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
after(() => mock.reset());

test("질문 순서만 다르면 같은 주소로 부른다", async () => {
  reply = () => Response.json({ results: [] });
  await getResults(["b", "a"]);
  await getResults(["a", "b"]);
  assert.equal(calls[0], calls[1]);
});

test("한도를 넘기면 풀릴 때까지 부르지 않고, 전에 받은 답은 계속 쓴다", async () => {
  reply = () => Response.json({ entities: [{ id: "1", name: "스위치 2" }] });
  await searchEntities("스위치");
  reply = () => Response.json({ code: "RATE_LIMITED" }, { status: 429, headers: { "Retry-After": "30" } });
  await assert.rejects(searchEntities("노트북"), /429/);

  calls = [];
  await assert.rejects(searchEntities("노트북"), /기다리는 중/);
  assert.equal((await searchEntities("스위치")).entities?.[0].name, "스위치 2");
  assert.equal(calls.length, 0);

  mock.timers.tick(31_000);
  reply = () => Response.json({ entities: [] });
  assert.deepEqual((await searchEntities("노트북")).entities, []);
  assert.equal(calls.length, 1);
});

test("서버 오류와 연결 실패는 키나 주소를 드러내지 않는다", async () => {
  reply = () => Response.json({}, { status: 503 });
  await assert.rejects(searchEntities("가방"), (e: Error) => /503/.test(e.message) && !/test-key|https/.test(e.message));
  reply = () => {
    throw new TypeError("connect https://secret");
  };
  await assert.rejects(searchEntities("가방"), (e: Error) => /연결하지 못했어요/.test(e.message) && !/secret/.test(e.message));
});
