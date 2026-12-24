import latest from "../data/latest.json";
import type { Item } from "./pricing.ts";

export const weekStart: string = latest.weekStart;
export const items: Item[] = latest.items;
export const getItem = (slug: string) => items.find((item) => item.slug === slug);
