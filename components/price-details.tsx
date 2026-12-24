"use client";

import { useId, useState, type FormEvent } from "react";
import { priceText, won } from "@/lib/format";
import { MAX_PRICE } from "@/lib/plan";
import { disagrees, type Price, type Product, type Question } from "@/lib/pricing";
import { SourceQuestions } from "./source-note";
import styles from "./price-details.module.css";

type Props = { product: Product; price: Price | null; questions: Question[]; weekStart: string; onSave: (won: number | null) => void };

/** AI가 가격을 말한 문장과 가격 고치기. 접어 둔다. */
export function PriceDetails({ product, price, questions, weekStart, onSave }: Props) {
  return (
    <details className={styles.details}>
      <summary>{product.prices.length > 0 ? "가격 근거 보고 고치기" : "가격 고치기"}</summary>
      {disagrees(product) && <p className={styles.caution}>AI마다 말한 가격이 많이 달라요. 사기 전에 확인하세요.</p>}
      {product.prices.map((q, i) => (
        <figure key={i} className={styles.quote}>
          <blockquote>{q.quote}</blockquote>
          <figcaption>
            {q.model}, {priceText(q)}
          </figcaption>
        </figure>
      ))}
      {/* 내가 본 가격을 넣으면 가격 옆 링크가 사라지므로 AI가 한 말 밑에 단다 */}
      {price?.mine && product.prices.length > 0 && (
        <p className={styles.source}>
          <SourceQuestions questions={questions} weekStart={weekStart} />
        </p>
      )}
      <PriceForm product={product} price={price} onSave={onSave} />
    </details>
  );
}

export function PriceForm({ product, price, onSave }: Pick<Props, "price" | "onSave"> & { product: Pick<Product, "name"> & { price: unknown } }) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const id = useId();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const value = Number(text);
    if (!(value > 0)) return setError("가격을 숫자로 넣어 주세요.");
    setError("");
    setText("");
    onSave(value);
  };

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <label htmlFor={id}>
        내가 본 가격<span className="visually-hidden">, {product.name}</span>
      </label>
      <div className={styles.inputs}>
        <div className={styles.won}>
          <input
            id={id}
            inputMode="numeric"
            autoComplete="off"
            placeholder={price?.mine ? won(price.max) : undefined}
            aria-invalid={error !== ""}
            aria-describedby={error ? `${id}-error` : undefined}
            value={text === "" ? "" : won(Number(text))}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, "");
              setText(digits && String(Math.min(MAX_PRICE, Number(digits))));
            }}
          />
          <span>원</span>
        </div>
        <button type="submit">넣기</button>
      </div>
      {error && (
        <p id={`${id}-error`} className={styles.error}>
          {error}
        </p>
      )}
      {price?.mine && (
        <button type="button" className={styles.reset} onClick={() => onSave(null)}>
          {product.price ? "AI가 말한 가격으로 되돌리기" : "넣은 가격 지우기"}
        </button>
      )}
    </form>
  );
}
