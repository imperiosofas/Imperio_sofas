#!/usr/bin/env node
// Copia o catálogo do Supabase TESTE para o Supabase de PRODUÇÃO.
//
//   node scripts/catalog/copy-catalog-test-to-prod.mjs            (simulação, não grava)
//   node scripts/catalog/copy-catalog-test-to-prod.mjs --apply --stock=zero
//   node scripts/catalog/copy-catalog-test-to-prod.mjs --apply --stock=copy
//
// Origem: .env.local (NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SECRET_KEY do TESTE).
// Destino: .env.prod-copy.local (PROD_SUPABASE_URL + PROD_SUPABASE_SECRET_KEY).
// Copia categorias, produtos, variações, estoque, registros de mídia e os arquivos do
// bucket privado catalog-images, mantendo os mesmos IDs e caminhos. Não copia usuários,
// pedidos, carrinhos, favoritos nem avaliações.
//
// --stock=zero  estoque 0 em tudo; produtos sem estoque não podem ser publicados (regra do
//               banco), então ficam como rascunho até o estoque real ser lançado.
// --stock=copy  copia o estoque do TESTE (provisório). Exige conferência antes de ligar o
//               checkout.
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

const TEST_REF = "qsafyqsskwbjnailgoev";
const PROD_REF = "lylzxzyzsfxqnslqhamz";
const BUCKET = "catalog-images";

function readEnvFile(path) {
  const out = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}

function fail(message) {
  console.error(`ERRO: ${message}`);
  process.exit(1);
}

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const stockArg = (args.find((a) => a.startsWith("--stock=")) ?? "").split(
  "=",
)[1];
if (apply && !["zero", "copy"].includes(stockArg))
  fail("com --apply, informe --stock=zero ou --stock=copy.");

const testEnv = readEnvFile(".env.local");
const prodEnv = readEnvFile(".env.prod-copy.local");
const testUrl = testEnv.NEXT_PUBLIC_SUPABASE_URL;
const testKey = testEnv.SUPABASE_SECRET_KEY;
const prodUrl = prodEnv.PROD_SUPABASE_URL;
const prodKey = prodEnv.PROD_SUPABASE_SECRET_KEY;

if (!testUrl || new URL(testUrl).hostname !== `${TEST_REF}.supabase.co`)
  fail("a origem (.env.local) não é o Supabase TESTE.");
if (!prodUrl || new URL(prodUrl).hostname !== `${PROD_REF}.supabase.co`)
  fail("o destino (.env.prod-copy.local) não é o Supabase de produção.");
if (!testKey?.startsWith("sb_secret_")) fail("chave secreta do TESTE ausente.");
if (!prodKey?.startsWith("sb_secret_"))
  fail("cole a chave secreta de produção em .env.prod-copy.local.");
if (testKey === prodKey) fail("as chaves de origem e destino são iguais.");

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const src = createClient(testUrl, testKey, opts);
const dst = createClient(prodUrl, prodKey, opts);

async function readAll(client, table, order) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await client
      .from(table)
      .select("*")
      .order(order)
      .range(from, from + 999);
    if (error) fail(`leitura de ${table}: ${error.message}`);
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

async function count(client, table) {
  const { count: n, error } = await client
    .from(table)
    .select("*", { count: "exact", head: true });
  if (error) fail(`contagem de ${table}: ${error.message}`);
  return n;
}

async function must(promise, what) {
  const { error } = await promise;
  if (error) fail(`${what}: ${error.message}`);
}

function chunks(list, size = 200) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

// ---- leitura da origem
const categories = await readAll(src, "categories", "position");
const products = await readAll(src, "products", "id");
const variants = await readAll(src, "product_variants", "id");
const inventory = await readAll(src, "inventory", "variant_id");
const media = await readAll(src, "product_media", "id");
// Fornecedores: a tabela não é legível pela chave secreta (decisão das migrações) e os
// IDs são gerados em cada banco. Mapeamento por código, conferido por SELECT nos dois
// bancos em 30/11/2026.
const supplierMap = new Map([
  [
    "81df2f95-19a9-46b4-8860-1ed338a1da59",
    "74864491-a97c-4c5d-9550-b0a0c0bae2e2",
  ], // VALE
  [
    "22d93cc6-41ca-4f11-8e38-34552aa61a85",
    "adad0863-c8a6-4fc6-8517-3f04a4a2ee0e",
  ], // MUNDIAL
]);
const withSupplier = products.filter((p) => p.supplier_id);
const unknownSupplier = withSupplier.filter(
  (p) => !supplierMap.has(p.supplier_id),
);
if (unknownSupplier.length)
  fail(`${unknownSupplier.length} produtos com fornecedor fora do mapeamento.`);

const missingFiles = [];
for (const m of media) {
  const dir = m.storage_path.split("/").slice(0, -1).join("/");
  const name = m.storage_path.split("/").pop();
  const { data, error } = await src.storage
    .from(BUCKET)
    .list(dir, { search: name });
  if (error || !data?.some((f) => f.name === name))
    missingFiles.push(m.storage_path);
}

const byStatus = products.reduce(
  (acc, p) => ((acc[p.status] = (acc[p.status] ?? 0) + 1), acc),
  {},
);
const destProducts = await count(dst, "products");
const destCategories = await count(dst, "categories");

console.log("Origem (TESTE):");
console.log(
  `  categorias ${categories.length}, produtos ${products.length} ${JSON.stringify(byStatus)}`,
);
console.log(
  `  variações ${variants.length}, estoque ${inventory.length}, mídias ${media.length}`,
);
console.log(`  arquivos de mídia ausentes no bucket: ${missingFiles.length}`);
console.log(`  produtos com fornecedor: ${withSupplier.length}`);
console.log(
  `Destino (PRODUÇÃO): categorias ${destCategories}, produtos ${destProducts}`,
);

if (missingFiles.length)
  fail(`mídias sem arquivo: ${missingFiles.slice(0, 5).join(", ")}`);
if (destProducts > 0 || destCategories > 0)
  fail("o destino já tem catálogo; a cópia só roda num banco vazio.");

if (!apply) {
  console.log(
    "\nSIMULAÇÃO: nada foi gravado. Use --apply --stock=zero|copy para copiar.",
  );
  process.exit(0);
}

console.log(`\nAplicando (estoque: ${stockArg})...`);

// 1. categorias
await must(dst.from("categories").insert(categories), "categorias");

// 2. produtos como rascunho (a publicação exige variação, estoque e mídia)
const draftProducts = products.map((p) => ({
  ...p,
  status: "draft",
  supplier_id: p.supplier_id ? supplierMap.get(p.supplier_id) : null,
}));
for (const part of chunks(draftProducts))
  await must(dst.from("products").insert(part), "produtos");

// 3. variações
for (const part of chunks(variants))
  await must(dst.from("product_variants").insert(part), "variações");

// 4. estoque
const stockRows = inventory.map((i) => ({
  variant_id: i.variant_id,
  on_hand: stockArg === "copy" ? i.on_hand - i.reserved : 0,
  reserved: 0,
  low_stock_threshold: i.low_stock_threshold,
}));
for (const part of chunks(stockRows))
  await must(
    dst.from("inventory").upsert(part, { onConflict: "variant_id" }),
    "estoque",
  );

// 5. arquivos do bucket
let copied = 0;
for (const m of media) {
  const { data: blob, error } = await src.storage
    .from(BUCKET)
    .download(m.storage_path);
  if (error) fail(`download ${m.storage_path}: ${error.message}`);
  const { error: upErr } = await dst.storage
    .from(BUCKET)
    .upload(m.storage_path, blob, {
      contentType: blob.type || "image/webp",
      upsert: false,
    });
  if (upErr) fail(`upload ${m.storage_path}: ${upErr.message}`);
  copied += 1;
  if (copied % 20 === 0) console.log(`  arquivos ${copied}/${media.length}`);
}

// 6. registros de mídia
for (const part of chunks(media))
  await must(dst.from("product_media").insert(part), "mídias");

// 7. status original (só publica o que o banco aceitar)
const notPublished = [];
for (const p of products.filter((x) => x.status !== "draft")) {
  const { error } = await dst
    .from("products")
    .update({ status: p.status })
    .eq("id", p.id);
  if (error) notPublished.push(`${p.slug} (${error.message})`);
}

// ---- conferência
console.log("\nResultado na produção:");
for (const t of [
  "categories",
  "products",
  "product_variants",
  "inventory",
  "product_media",
])
  console.log(`  ${t}: ${await count(dst, t)}`);
const { count: active } = await dst
  .from("products")
  .select("*", { count: "exact", head: true })
  .eq("status", "active");
console.log(`  produtos publicados: ${active}`);
console.log(`  arquivos copiados: ${copied}`);
if (notPublished.length)
  console.log(
    `  ficaram como rascunho (${notPublished.length}): ${notPublished.slice(0, 10).join("; ")}`,
  );
