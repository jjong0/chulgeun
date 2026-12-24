import type { MetadataRoute } from "next";
import { items, weekStart } from "@/lib/data";
import { siteUrl } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${siteUrl}/`, lastModified: weekStart },
    { url: `${siteUrl}/stamp` },
    ...items.map((item) => ({ url: `${siteUrl}/${item.slug}`, lastModified: weekStart })),
  ];
}
