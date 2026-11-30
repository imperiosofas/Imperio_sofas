# Ambiente de produção — montagem de 30/11/2026

Registro do que foi criado e configurado. Nenhum valor de segredo aparece aqui.
**A loja não está aberta para vendas:** `commerce_settings.checkout_enabled = false`.

## Endereços

| Item               | Valor                                                                      |
| ------------------ | -------------------------------------------------------------------------- |
| Loja (produção)    | `https://imperio-sofas-prod.vercel.app` (sem domínio próprio ainda)        |
| Supabase           | projeto `imperiosofas-prod`, ref `lylzxzyzsfxqnslqhamz`, `sa-east-1`, FREE |
| Vercel             | time "Imperio Sofas" (Hobby), projeto `imperio-sofas-prod`, branch `main`  |
| Região das funções | `gru1` (São Paulo) — confirmado no cabeçalho `x-vercel-id`                 |
| Código publicado   | `b236d13` (`main` avançado por fast-forward a partir de `3289699`)         |
| TESTE / staging    | inalterados: `qsafyqsskwbjnailgoev` / `imperio-sofas-woad.vercel.app`      |

## Supabase de produção

- Criado com Data API, acesso automático a tabelas novas e RLS automática ligados. Senha do
  banco gerada e guardada pelo responsável.
- **42 migrações** aplicadas com `supabase db push` (simulação antes). Conferência: 32
  tabelas, 0 sem RLS; bucket `catalog-images` privado; cron `expire-pending-orders` a cada
  5 min; `checkout_enabled = false`; logística (Vale, Mundial, 12 cidades, galpão) igual ao
  TESTE.
- **Auth** igual ao TESTE: confirmar e-mail, troca segura de e-mail e de senha, exigir senha
  atual, senha mínima 8, OTP 3600 s / 8 dígitos; limites: 30 e-mails/h, intervalo de 60 s,
  demais iguais.
- **SMTP** pela integração Resend → Supabase (chave "Supabase Integration" criada pelo
  Resend): `no-reply@imperiosofas.com.br`, "Império Sofás", `smtp.resend.com:465`.
- **Modelos** "Confirm sign up" e "Reset password" copiados do TESTE (idênticos a
  `supabase/email-templates/`). Demais modelos no padrão.
- **URL:** Site URL `https://imperio-sofas-prod.vercel.app`; redirect só
  `https://imperio-sofas-prod.vercel.app/**`.
- **Catálogo** copiado do TESTE com `scripts/catalog/copy-catalog-test-to-prod.mjs
--apply --stock=copy`: 8 categorias, 63 produtos (53 publicados, 10 rascunhos), 105
  variações, 105 estoques, 122 mídias e 122 arquivos. **Estoque = valor provisório do
  TESTE (10), por decisão do responsável** — precisa ser substituído pelo real antes de
  ligar o checkout.
- **Admin:** `imperiosofas.js@gmail.com` criou a conta no site de produção e confirmou pelo
  e-mail (prova de entrega do SMTP); membership em `catalog_admins`. `/admin/produtos`
  conferido (63/53/10).
- CLI desvinculada do projeto ao final (`supabase unlink`).

## Vercel de produção

- Importado do GitHub **sem** a integração Supabase (evita a recriação de variáveis vista no
  staging).
- Variáveis, todas só em **Production**: `APP_ENV=production`, `CATALOG_SOURCE=supabase`,
  `INTEGRATION_MODE=live`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
  `SUPABASE_SECRET_KEY`, `RESEND_API_KEY` (chave própria `vercel-prod`). Valores colados pelo
  responsável.
- **Pendência:** `SUPABASE_SECRET_KEY` e `RESEND_API_KEY` ficaram sem a marca "Sensitive"
  (as 5 não secretas ficaram com ela). Revelar exige código por e-mail; recriar as duas como
  Sensitive na próxima rotação.
- `APP_URL` não definido: o app usa `VERCEL_PROJECT_PRODUCTION_URL`. Definir quando houver
  domínio próprio.

## Smoke test (30/11, ~18:20 UTC)

`/`, `/loja`, produto, `/conta`, `/termos`, `/privacidade`, `/api/cart/summary` → 200;
produto inexistente → 404; foto `/media/catalog/...` → 200 `image/webp`; webhook do Mercado
Pago → **503** (esperado: pagamento sem credenciais na produção); resposta servida de `gru1`.

## Antes de abrir as vendas (bloqueios)

1. Estoque real por SKU no admin de produção.
2. Mercado Pago de produção: `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `MP_ENV=live`,
   `MP_EXPECTED_COLLECTOR_ID`; webhook apontando para
   `https://<domínio>/api/webhooks/mercadopago`; chave Pix na conta; `npm run
check:production`.
3. Vercel Pro (Hobby não admite uso comercial) e Supabase Pro (backup, sem pausa).
4. Domínio final (`APP_URL`, Site URL/redirect do Supabase, webhook do MP).
5. Compra real de valor baixo + estorno; então `checkout_enabled = true`.
6. `CRON_SECRET` (opcional — o `pg_cron` já expira pedidos) e `STORE_NOTIFY_EMAIL`.
7. 2FA nas contas e proteção da branch `main` (hoje um push no `main` publica a produção).
