import type { MetadataRoute } from "next";

const LEGAL_PATHS = ["/termos", "/privacidade", "/trocas-e-devolucoes"];

export function buildSitemapEntries(
  baseUrl: string,
  categories: { slug: string }[],
  products: { slug: string }[],
): MetadataRoute.Sitemap {
  const url = (path: string) => new URL(path, baseUrl).href;
  return [
    { url: url("/"), changeFrequency: "weekly", priority: 1 },
    { url: url("/loja"), changeFrequency: "daily", priority: 0.9 },
    ...categories.map((c) => ({
      url: url(`/loja/${encodeURIComponent(c.slug)}`),
      priority: 0.8,
    })),
    ...products.map((p) => ({
      url: url(`/produto/${encodeURIComponent(p.slug)}`),
      priority: 0.7,
    })),
    ...LEGAL_PATHS.map((path) => ({ url: url(path), priority: 0.3 })),
  ];
}
