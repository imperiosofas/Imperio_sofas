import assert from "node:assert/strict";
import test from "node:test";
import { buildSitemapEntries } from "../src/features/catalog/sitemap-entries.ts";

const base = "https://example.com/";

test("lists static, category and product URLs as absolute", () => {
  const urls = buildSitemapEntries(
    base,
    [{ slug: "sofas" }],
    [{ slug: "p-1" }],
  ).map((e) => e.url);
  assert.deepEqual(urls, [
    "https://example.com/",
    "https://example.com/loja",
    "https://example.com/loja/sofas",
    "https://example.com/produto/p-1",
    "https://example.com/termos",
    "https://example.com/privacidade",
    "https://example.com/trocas-e-devolucoes",
  ]);
});

test("excludes private paths and falls back with empty lists", () => {
  const urls = buildSitemapEntries(base, [], []).map((e) => e.url);
  assert.equal(urls.length, 5);
  assert.ok(
    !urls.some((u) => /\/(conta|carrinho|checkout|pedido|admin|api)/.test(u)),
  );
});
