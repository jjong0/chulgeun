import Link from "next/link";
import { items } from "@/lib/data";
import styles from "./item-links.module.css";

/** 품목 화면으로 가는 링크. current는 지금 보고 있는 품목 */
export function ItemLinks({ current }: { current?: string }) {
  return (
    <nav className={styles.nav} aria-label="품목">
      {items.map((item) => (
        <Link key={item.slug} href={`/${item.slug}`} aria-current={item.slug === current ? "page" : undefined}>
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
