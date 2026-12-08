import type { MetadataRoute } from "next";
import { resolveAppUrl } from "../lib/env/app-url.mjs";
import {
  getCatalogCategories,
  getPublishedProducts,
} from "../features/catalog/queries";
import { buildSitemapEntries } from "../features/catalog/sitemap-entries";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = resolveAppUrl().href;
  try {
    const [categories, products] = await Promise.all([
      getCatalogCategories(),
      getPublishedProducts(),
    ]);
    return buildSitemapEntries(baseUrl, categories, products);
  } catch {
    console.warn("sitemap: catalog unavailable, returning static URLs only");
    return buildSitemapEntries(baseUrl, [], []);
  }
}
