"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { ownLookup, type Lookup } from "@/lib/pricing";
import type { Candidate } from "@/lib/search";
import styles from "./search-box.module.css";

type Found = { q: string; candidates: Candidate[]; saved: boolean };
export type ItemLink = { slug: string; label: string };

const OFFLINE = "연결이 끊겼어요. 인터넷을 확인하고 다시 해 주세요.";

async function getJson<T>(url: string, signal: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { signal });
  } catch (e) {
    throw signal.aborted ? e : new Error(OFFLINE);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) throw new Error(body?.error ?? "지금은 검색이 안 돼요. 가격을 알면 직접 넣어 주세요.");
  return body;
}

/** 사고 싶은 물건을 찾는다. 한도를 아끼려고 글자마다가 아니라 "찾기"를 누를 때만 부른다. */
export function SearchBox({ itemLinks, onPick }: { itemLinks: ItemLink[]; onPick: (lookup: Lookup) => void }) {
  const [text, setText] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const id = useId();

  const q = text.replace(/\s+/g, " ").trim();

  /** 기다리던 답을 버린다. 늦게 온 답이 나중에 고른 것을 덮지 않는다. */
  const cancel = () => {
    request.current?.abort();
    request.current = null;
    setLoadingId(null);
  };
  useEffect(
    () => () => {
      request.current?.abort();
      request.current = null;
    },
    [],
  );

  const run = async <T,>(url: string, waiting: string, done: (body: T) => void) => {
    cancel();
    const current = new AbortController();
    request.current = current;
    setError("");
    setStatus(waiting);
    try {
      const body = await getJson<T>(url, current.signal);
      if (request.current !== current) return;
      setStatus("");
      done(body);
    } catch (e) {
      if (request.current !== current) return;
      setStatus("");
      setError(e instanceof Error ? e.message : OFFLINE);
    } finally {
      if (request.current === current) setLoadingId(null);
    }
  };

  const search = (e: FormEvent) => {
    e.preventDefault();
    if (q.length < 2) {
      cancel();
      setFound(null);
      setStatus("");
      return setError("두 글자 이상 넣어 주세요.");
    }
    setFound(null);
    run<Omit<Found, "q">>(`/api/search?q=${encodeURIComponent(q.toLowerCase())}`, "찾는 중이에요", (body) => setFound({ q, ...body }));
  };

  const finish = (lookup: Lookup) => {
    cancel();
    setFound(null);
    setError("");
    setStatus("");
    setText(lookup.product.name);
    onPick(lookup);
  };

  const choose = (c: Candidate) => {
    run<Lookup>(`/api/products/${c.id}`, "AI 답변에서 가격을 찾는 중이에요", finish);
    setLoadingId(c.id);
  };

  const ownName = found?.q ?? q;
  const items = found ? itemLinks.filter((item) => item.label.includes(found.q)) : [];

  return (
    <search className={styles.box}>
      <label className={styles.label} htmlFor={id}>
        뭐 살 거야?
      </label>
      <div>
        <form className={styles.form} onSubmit={search} noValidate>
          <input
            id={id}
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            maxLength={40}
            placeholder="닌텐도 스위치 2"
            aria-invalid={error !== "" && q.length < 2}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button type="submit">찾기</button>
        </form>
      <div role="status">
        {status && <p className={styles.status}>{status}</p>}
        {error && <p className={styles.error}>{error}</p>}
        {found?.saved && <p className={styles.status}>지금은 실시간 검색이 막혀서 미리 받아 둔 제품에서만 찾았어요.</p>}
        {found && found.candidates.length === 0 && <p className={styles.status}>“{found.q}”에 맞는 제품을 못 찾았어요.</p>}
        {found && found.candidates.length > 0 && <p className="visually-hidden">제품 {found.candidates.length}개를 찾았어요.</p>}
      </div>

      {(found || (error && q.length >= 2)) && (
        <ul className={styles.results}>
          {items.map((item) => (
            <li key={item.slug}>
              <Link href={`/${item.slug}`}>
                <strong>{item.label} 추천에서 고르기</strong>
              </Link>
            </li>
          ))}
          {found?.candidates.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => choose(c)} aria-busy={loadingId === c.id}>
                <strong>{c.name}</strong>
                <span>{c.category}</span>
              </button>
            </li>
          ))}
          <li>
            <button type="button" onClick={() => finish(ownLookup(ownName))}>
              <strong>“{ownName}” 가격 직접 넣기</strong>
              <span>찾는 물건이 없을 때</span>
            </button>
          </li>
        </ul>
      )}
      </div>
    </search>
  );
}
