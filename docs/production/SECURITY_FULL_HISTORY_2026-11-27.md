# Histórico consolidado de segurança — 26 e 27/11/2026

Documento de passagem técnica: tudo o que foi feito em 26 e 27/11/2026 no e-commerce Império
Sofás. As fontes são os commits, os relatórios em `docs/production/`, os painéis da Vercel e
do Supabase lidos nesses dias, os logs do Supabase e os registros das suítes de teste.
Nenhum valor de segredo aparece aqui. O que não pôde ser conferido está marcado
**NÃO VERIFICADO**.

> **Adendo 27/11 ~16:40 UTC — vale sobre as seções abaixo, escritas antes deste momento:**
>
> 1. **Etapa C executada:** HS256 revogada às ~16:25:35 UTC; ECC (P-256) continua ativa. QA
>    92/0, fluxos 47/0, cron, CEP, smoke e logs OK. Sem recuperação.
> 2. **A integração Supabase ↔ Vercel recriou variáveis no staging:**
>    - logo após a Etapa B: `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
>      `NEXT_PUBLIC_SUPABASE_ANON_KEY`;
>    - logo após a Etapa C: `SUPABASE_JWT_SECRET`, `POSTGRES_URL`, `POSTGRES_PRISMA_URL`,
>      `POSTGRES_URL_NON_POOLING`, `POSTGRES_PASSWORD`, `POSTGRES_POOLER_HOST`,
>      `SUPABASE_PROJECT_REF`, e reescreveu as chaves publicável e secreta.
>      As chaves HS256 recriadas não têm mais efeito. As credenciais do banco **voltaram a
>      estar expostas** na Vercel. O site não mudou (vale o deploy já feito). Por isso, as
>      afirmações de §2, §6 e §9 sobre "staging sem variáveis legadas" **não valem mais**.
>
> Detalhes e recomendações: `SECURITY_STAGE_C_AUDIT.md` §7.
>
> 3. **Auditoria da integração (27/11 ~16:40 UTC, somente leitura):**
>    `SUPABASE_VERCEL_INTEGRATION_AUDIT.md`.
>    - A integração tem escrita nas variáveis "integration-owned" e acesso a **todos** os
>      projetos do time.
>    - Ela escuta Deployments, Deployment Checks, Projects e Domains.
>    - Só há controle por ambiente (Production ligado) e por prefixo, **sem controle por
>      variável**.
>    - A `SUPABASE_SECRET_KEY` usada pelo app pertence à integração.
>    - As `NEXT_PUBLIC_SUPABASE_*` são manuais.
>    - A `SUPABASE_PUBLISHABLE_KEY` não é lida pelo código.
>    - Nenhuma `POSTGRES_*` é usada pelo app; não há conexão direta ao Postgres.
>      Recomendação: apagar a conexão de projeto do staging, recriar a `SUPABASE_SECRET_KEY`
>      manualmente, remover as legadas e as `POSTGRES_*`, depois rotacionar a senha do banco
>      TESTE e fazer o redeploy. **Aguarda autorização.**
> 4. **Correção da integração executada (27/11 ~16:56 UTC e 30/11):** conexão de projeto
>    apagada (Supabase: 0 project connections); as 12 variáveis da integração, incluindo
>    as legadas e as `POSTGRES_*`, sumiram da Vercel junto com a conexão. O responsável
>    recriou a `SUPABASE_SECRET_KEY` à mão e resetou a senha do banco TESTE. Redeploy
>    `GyM4qVVCi` (código `76aee25`) Ready em 30/11 ~16:28 UTC; QA 92/0, fluxos 47/0, smoke,
>    webhook 401, `pg_cron` OK; nenhuma variável recriada após o reset e o deploy. Os riscos
>    §8 #4 (senha do banco já exposta) e a recriação de variáveis ficam **resolvidos** no
>    staging. Detalhes: `SUPABASE_VERCEL_INTEGRATION_AUDIT.md` §7.

Ambientes, para não confundir:

| Nome neste documento | O que é                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------ |
| **TESTE**            | Supabase `qsafyqsskwbjnailgoev` (organização FREE), dados de teste                                           |
| **staging**          | Vercel, time "Imperio Sofas", projeto `imperio-sofas`, branch `staging`, `imperio-sofas-woad.vercel.app`     |
| **landing**          | Vercel, conta pessoal, projeto `imperio-sofas`, domínio `www.imperiosofas.com.br` (Vite, fora do e-commerce) |
| **produção da loja** | **não existe** (nem Supabase nem Vercel de produção)                                                         |

Relatórios detalhados: `INDEPENDENT_PRODUCTION_REVIEW.md`, `SECURITY_STAGE1_REPORT.md`,
`SECURITY_STAGE_B_AUDIT.md`, `SECURITY_STAGE_C_AUDIT.md`.

---

## Cronologia

Horários em BRT (UTC−3), salvo indicação.

| Quando                  | O que aconteceu                                                                                                                                                              | Evidência                                       |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| 26/11 manhã             | Landing: **Git desconectado** do projeto pessoal da Vercel (com autorização). Hash do HTML idêntico à referência antes e depois                                              | `contexto-landing-vercel.md` §8                 |
| 26/11 12:08             | `ec407a9` — 404 real para produto/categoria inexistente (QA-03)                                                                                                              | commit                                          |
| 26/11 12:48             | `2a5ef00` — `check:production` alinhado ao que a loja lê; documentos de go-live                                                                                              | commit                                          |
| 26/11 16:00             | `90afbb2` — webhook passa a enviar o e-mail de pagamento também em "pago tardio"                                                                                             | commit                                          |
| 26/11 16:00             | `7e6e5d5` — modelo `.env.production.example`, checagem de migrações (`check:migrations`, também na CI), validador de CSV do catálogo, runbook de produção, plano de rollback | commit                                          |
| 26/11 tarde             | Revisão independente de pré-produção                                                                                                                                         | `INDEPENDENT_PRODUCTION_REVIEW.md`              |
| 26/11 tarde             | Etapa 1 de segurança: origem de `SUPABASE_JWT_SECRET`; **7 `POSTGRES_*` removidas** do staging; varredura do Git; proteção de branch; guias de 2FA e visibilidade            | `SECURITY_STAGE1_REPORT.md` §1–7                |
| 26/11 18:16             | `916a5a1` — vulnerabilidades de dependências **29 → 0**                                                                                                                      | commit; `npm audit`                             |
| 26/11 18:16–18:23       | `ec73c43` (relatórios) e `76aee25` (smoke do staging); deploy Ready                                                                                                          | commits; Vercel                                 |
| 27/11 manhã             | **Etapa A** autorizada: 5 variáveis legadas removidas do staging; redeploy confirmado pelo responsável com código da Vercel; smoke e regressão local                         | `SECURITY_STAGE1_REPORT.md` "Atualização 27/11" |
| 27/11 12:09             | `135093b` — registro da Etapa A e proposta da B (**commit local, não enviado**)                                                                                              | `git status`: `ahead 1`                         |
| 27/11 ~12:00–12:40      | Auditoria de dependências das chaves legadas (logs, painéis, banco, Vercel)                                                                                                  | `SECURITY_STAGE_B_AUDIT.md` §1–7                |
| 27/11 12:45 (15:45 UTC) | **Etapa B** autorizada e executada: chaves JWT legadas `anon`/`service_role` desativadas no TESTE                                                                            | `SECURITY_STAGE_B_AUDIT.md` §8                  |
| 27/11 12:45–13:00       | Validação: E2E QA 92/0, QA de fluxos 47/0, smoke do staging, cron, CEP, webhook, logs                                                                                        | idem                                            |
| 27/11 ~13:00–13:20      | Auditoria da Etapa C (somente leitura) e este documento                                                                                                                      | `SECURITY_STAGE_C_AUDIT.md`                     |

---

## 1. Situação inicial (manhã de 26/11)

### Arquitetura

- Next.js 16 na Vercel (staging) → Supabase TESTE via `@supabase/ssr`/`supabase-js`. O
  código lê **só as chaves novas**: `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (navegador e SSR) e
  `SUPABASE_SECRET_KEY` (servidor: webhook, e-mails, admin, cron).
- Pagamento: Mercado Pago (sandbox no staging) → webhook `/api/webhooks/mercadopago` com
  assinatura HMAC → RPC `order_apply_payment_event` com a chave secreta.
- Expiração de pedidos: `pg_cron` `expire-pending-orders` a cada 5 min (SQL puro).
- Imagens: bucket privado + rota em cache `/media/catalog`.
- Planos: Vercel **Hobby** (time e pessoal), Supabase **FREE**.

### Chaves e variáveis antigas presentes

| Onde                              | O que havia                                                                                                                                                                                 |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vercel staging (integração 23/09) | `SUPABASE_JWT_SECRET`, `SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_URL`, 7 × `POSTGRES_*` (incluindo senha do banco), `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` |
| Vercel staging (criada à mão)     | `SUPABASE_SERVICE_ROLE_KEY`                                                                                                                                                                 |
| Vercel `imperio-sofas-z28b`       | `SUPABASE_SERVICE_ROLE_KEY` e cópias de MP, Bling, Resend, CRON etc. (projeto sem Git, sem domínio, deploys em erro)                                                                        |
| Supabase TESTE → API Keys         | chaves legadas `anon` e `service_role` (JWT HS256) **ativas**                                                                                                                               |
| Supabase TESTE → JWT Keys         | atual **ECC P-256** (desde 23/09/2026); anterior **HS256** ainda aceita para verificação                                                                                                    |

### Principais riscos

1. Qualquer cópia do segredo HS256 (`SUPABASE_JWT_SECRET`) ou da `service_role` dava **acesso
   total ao banco ignorando RLS**, e essas cópias estavam em variáveis que nada usava.
2. As contas da Vercel estavam **sem 2FA** (aviso no painel). O repositório é **público**.
3. `main` e `staging` estavam **sem proteção de branch**.
4. Havia 29 vulnerabilidades em dependências de desenvolvimento, 14 delas altas.
5. A landing ainda estava ligada ao repositório do e-commerce: um push no `main` poderia
   substituí-la.

### GitHub, Vercel, Supabase

- GitHub `imperiosofas/Imperio_sofas`: público; `main` = `3289699` (29/09); `staging` era a
  linha de trabalho; Dependabot com 7 branches.
- Vercel: time "Imperio Sofas" com `imperio-sofas` (produção = `staging`) e `imperio-sofas-z28b`
  (sem Git); conta pessoal com a landing.
- Supabase: só o projeto TESTE. **Não há produção.**

### Dependências

29 vulnerabilidades: 2 baixas, 13 moderadas e 14 altas. Todas estavam na árvore de
**desenvolvimento** (13 das altas vinham de `@lhci/cli`). A auditoria das dependências de
produção (`npm audit --omit=dev`) já dava **0**.

---

## 2. Etapa A — limpeza das variáveis da Vercel (27/11)

A remoção das `POSTGRES_*` foi feita antes, em 26/11. Na Etapa A, foram removidas do
projeto **staging** (`imperio-sofas`) cinco variáveis, conferindo projeto, nome e ambiente no
diálogo antes de cada confirmação:

| Variável                        | Para que servia                                                     | Por que foi seguro remover                         |
| ------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------- |
| `SUPABASE_JWT_SECRET`           | segredo HS256 que assina/valida JWTs; permite forjar `service_role` | nenhum código, script ou teste o lê                |
| `SUPABASE_SERVICE_ROLE_KEY`     | chave legada de acesso total (ignora RLS)                           | o servidor usa `SUPABASE_SECRET_KEY`               |
| `SUPABASE_ANON_KEY`             | chave legada pública                                                | substituída pela publicável                        |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | idem, exposta ao navegador                                          | o código lê `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` |
| `SUPABASE_URL`                  | URL do projeto (cópia da integração)                                | o código lê `NEXT_PUBLIC_SUPABASE_URL`             |

A segurança da remoção foi comprovada por uma busca em todo o repositório (código, scripts,
testes, configuração, Edge Function) e no histórico. Os nomes só aparecem em documentos,
migrações SQL (o **papel** `service_role` do Postgres, não a chave) e exemplos de `.env`.

**Preservadas:**

- `SUPABASE_SECRET_KEY`, que o servidor usa.
- `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, usadas pelo código.
- `SUPABASE_PUBLISHABLE_KEY`, por instrução do responsável, embora a Vercel não a use.
- A integração Supabase, que fornece a chave secreta.

**Redeploy:** a Vercel só aplica a remoção no próximo deploy. Foi feito um "Redeploy" do
deployment do commit `76aee25`, com o mesmo código. A Vercel exigiu um código de
verificação por e-mail, que o responsável digitou. O deploy ficou **Ready** em 1 min 8 s
e aparece no painel como "Redeploy of 9eNkvNnKE".

**Como confirmamos que a remoção entrou em vigor:**

- A lista de variáveis recarregada não tem mais os nomes.
- O deployment ativo é o redeploy, posterior à remoção.
- Em 27/11, a lista do staging foi relida e tem 21 variáveis, **nenhuma legada**: a integração
  não as recriou.

**Testes depois da Etapa A:**

- **Smoke do staging:** 22 páginas sem erro (celular e desktop), rotas protegidas
  redirecionando, 404 corretos, CEP 200, webhook sem assinatura 401, imagens 200.
- **Regressão local contra o TESTE:** 169/169 testes unitários, build OK, E2E QA 92/0.

---

## 3. Auditoria de dependências das chaves legadas (27/11)

**Logs:** Logs Explorer do Supabase, coleção `edge_logs` (API Gateway, por onde passa toda
chamada a REST, Auth, Storage, Realtime e Functions). Foram feitas consultas SQL agregadas
pelos atributos `request.sb.jwt.apikey.payload.role/algorithm`,
`request.sb.jwt.authorization.payload.*`, `request.sb.apikey.apikey.prefix`, user-agent e
`x-client-info`. As consultas mostram só contagens e categorias, nunca valores.

**Período:** 26/11 15:47 → 27/11 15:20 UTC (~23,5 h). O plano Free só permite consultar 24 h.

**Resultado:** **5.416 requisições**.

| Tipo                                                     | Requisições |
| -------------------------------------------------------- | ----------: |
| Chave legada `anon`                                      |       **0** |
| Chave legada `service_role`                              |       **0** |
| Chave publicável nova                                    |      ~4.750 |
| Chave secreta nova                                       |         637 |
| Sem chave (URLs assinadas de Storage, pré-voo CORS)      |         118 |
| Token interno `supabase_admin` HS256 (`@supabase-infra`) |          12 |

O que significam HS256 e ES256 nos logs:

- **ES256:** tokens de sessão de usuário assinados com a chave nova (ECC P-256). Todas as
  2.147 chamadas autenticadas de usuário eram ES256.
- **HS256:** a única ocorrência foi o token **interno da plataforma** (`supabase_admin`,
  `POST /admin/v1/network-bans/retrieve`, user-agent `@supabase-infra`), não as chaves do
  projeto.

**Sem API key:** `GET /storage/v1/object/sign` (a autorização vai no token da URL) e
`OPTIONS` de CORS em `/auth/v1/*`.

**Outras fontes investigadas:**

| Fonte                             | Como                         | Resultado                                                                      |
| --------------------------------- | ---------------------------- | ------------------------------------------------------------------------------ |
| Código, scripts, QA, `.env.local` | busca por nomes de variáveis | só chaves novas                                                                |
| Edge Functions                    | painel + código              | só o stub `email-password-mfa` (410, 0 invocações)                             |
| Cron                              | `cron.job`                   | 1 job SQL puro                                                                 |
| Webhooks de banco / HTTP          | extensões, gatilhos, funções | sem `pg_net`/`http`; 0 gatilhos HTTP; 0 funções suspeitas                      |
| Vault                             | `vault.secrets`              | 0 segredos                                                                     |
| Auth Hooks                        | painel                       | nenhum                                                                         |
| Integrações Supabase              | painel                       | GitHub não conectado; Vercel com 1 projeto conectado                           |
| Vercel staging / `z28b`           | lista de nomes               | staging limpo; `z28b` com `SUPABASE_SERVICE_ROLE_KEY` e sem deploy funcionando |
| CI                                | `.github/workflows/ci.yml`   | usa Supabase local                                                             |
| Landing                           | HTML + JS públicos           | não chama Supabase                                                             |

**Limitações:**

- Os logs cobrem só 24 h: um chamador semanal ou manual não apareceria.
- Os valores das variáveis da Vercel não foram lidos (exige código por e-mail).
- O comportamento da integração da Vercel depois da mudança não está documentado.

---

## 4. Etapa B — desativação das chaves legadas (27/11, 15:45 UTC)

- **Projeto confirmado** em Settings → General: `imperiosofas` / `qsafyqsskwbjnailgoev` /
  us-east-1, o TESTE.
- **Ação:** Settings → API Keys → Legacy API keys → "Disable JWT-based API keys". A Supabase
  avisou "Apps using Supabase may break" (integração da Vercel, avaliada na auditoria). A
  confirmação foi feita digitando `disable` → "Confirm to disable anon and service_role".
- **O que significa desativar:** o gateway passa a **recusar** as chaves `anon` e
  `service_role` quando enviadas no cabeçalho `apikey`. Segundo o próprio painel, elas
  "continuam válidas como JWT", porque o segredo HS256 que as assinou ainda é aceito para
  verificar tokens.
- **Desativar × revogar:**
  - **Desativar** (Etapa B) desliga o uso das duas chaves como API key. É reversível com um
    clique e as **mesmas** chaves voltam.
  - **Revogar** (Etapa C) faz o projeto deixar de confiar em **qualquer** JWT assinado com o
    segredo HS256 antigo, inclusive as chaves legadas usadas como token. Ver
    `SECURITY_STAGE_C_AUDIT.md`.
- **Deixaram de funcionar como API key:** `anon` e `service_role` legadas.
- **Continuam funcionando:**
  - chaves `sb_publishable_…` e `sb_secret_…`;
  - sessões de usuário (ES256);
  - Auth, banco/RLS, Storage, cron;
  - painel do Supabase.
- **Não alterado:**
  - chaves novas;
  - JWT Keys (HS256 **não** revogada);
  - banco, migrations e Edge Functions;
  - Vercel, código e branches.
- **Recuperação:** Settings → API Keys → Legacy API keys → **Re-enable JWT-based API keys**.
  Não foi necessária.

---

## 5. Inventário de testes

Legenda de ambiente:

- **Local** = código no computador, sem rede externa.
- **Local→TESTE** = servidor Next local (`next start`, porta 3190) falando com o Supabase
  TESTE.
- **Staging** = requisições direto em `imperio-sofas-woad.vercel.app`.
- **TESTE (painel)** = consulta no Supabase.

| Teste                               | Quando                                         | Ambiente              | Resultado                                                        | Limitação                                                  |
| ----------------------------------- | ---------------------------------------------- | --------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------- |
| Unitários (comando da CI)           | 26/11 e 27/11 (após A)                         | Local                 | 169/169                                                          | —                                                          |
| Typecheck, lint, build              | 26/11, 27/11                                   | Local                 | OK / 0 erros / OK                                                | —                                                          |
| `check:migrations`                  | 26/11                                          | Local                 | OK (42 migrações, RLS em todas as tabelas)                       | estático                                                   |
| E2E do repositório                  | 26/11                                          | Local                 | 39 PASS, 1 pulado; 2 falhas de tempo na 1ª rodada, OK ao repetir | servidor de desenvolvimento                                |
| E2E QA (9 specs, 92 checks)         | 26/11; 27/11 após A; 27/11 após B              | Local→TESTE           | **92/0** nas três rodadas, sem resíduo                           | não roda no `woad` (regra de credenciais)                  |
| QA de fluxos cliente/admin          | 27/11 após B                                   | Local→TESTE           | **47/0**                                                         | idem                                                       |
| Login e sessões                     | idem                                           | Local→TESTE           | OK (login, senha errada, sessão expirada, logout)                | idem                                                       |
| Cadastro                            | idem                                           | Local→TESTE           | OK (cadastro, senha fraca rejeitada)                             | e-mail de confirmação não verificado em caixa real         |
| Catálogo                            | após A e após B                                | Staging + Local→TESTE | `/`, `/loja`, categoria, produtos 200; 404 corretos              | —                                                          |
| Imagens e upload                    | após A e após B                                | Staging + Local→TESTE | imagens 200 `image/webp`; upload OK, imagem falsa rejeitada      | imagens podem vir do cache da Vercel                       |
| Favoritos                           | após B                                         | Local→TESTE           | OK (A5, A7)                                                      | —                                                          |
| Carrinho                            | após B                                         | Local→TESTE + Staging | OK; `/api/cart/summary` 200                                      | —                                                          |
| Checkout / pedido pendente          | após B                                         | Local→TESTE           | OK (retirada, pendente, duplo clique, termos)                    | pagamento simulado (mock)                                  |
| Pedidos e histórico                 | após B                                         | Local→TESTE           | OK                                                               | —                                                          |
| Administração                       | após B                                         | Local→TESTE           | OK (pedidos, reembolso, reestoque, preço, cliente bloqueado)     | —                                                          |
| Alteração de senha                  | após B                                         | Local→TESTE           | OK (B4a–d)                                                       | —                                                          |
| CEP                                 | após A e após B                                | Staging               | 200 com endereço                                                 | depende de serviço externo de CEP                          |
| Cron de expiração                   | após B                                         | TESTE (painel)        | execução 15:50 UTC **succeeded**                                 | rota da Vercel 503 (`CRON_SECRET` curto, pendência antiga) |
| Webhook Mercado Pago                | após A e após B                                | Staging               | sem assinatura → **401**                                         | caminho completo exige pagamento sandbox (não feito)       |
| Smoke na Vercel                     | após A (22 páginas, navegador) e após B (curl) | Staging               | OK                                                               | sem login no `woad`                                        |
| Logs do Supabase                    | antes e depois de B                            | TESTE (painel)        | antes: 0 legadas; depois: ~1.850 req, 0 × 401                    | janela de 24 h                                             |
| Concorrência / harness de pagamento | 26/11 (revisão)                                | Local→TESTE           | 18/18 e 19/19                                                    | anteriores às etapas A/B                                   |
| Lighthouse CI                       | 26/11                                          | Local                 | healthcheck OK                                                   | —                                                          |

---

## 6. Estado atual dos serviços (27/11, ~16:10 UTC)

| Item                                 | Estado                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Evidência                                         |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `main` (remoto)                      | `3289699` (29/09) — **intocado**                                                                                                                                                                                                                                                                                                                                                                                                                                       | `git log origin/main`                             |
| `staging` (remoto)                   | `76aee25` (26/11 18:23)                                                                                                                                                                                                                                                                                                                                                                                                                                                | `git log origin/staging`                          |
| Commit local pendente                | `135093b` (registro da Etapa A) — **não enviado**                                                                                                                                                                                                                                                                                                                                                                                                                      | `git status`: `ahead 1`                           |
| Alterações locais não commitadas     | `SECURITY_STAGE1_REPORT.md` (atualizado), `SECURITY_STAGE_B_AUDIT.md`, `SECURITY_STAGE_C_AUDIT.md`, este documento (novos); ~120 arquivos de `src/` só com diferença de fim de linha                                                                                                                                                                                                                                                                                   | `git status`, `git diff --ignore-cr-at-eol` vazio |
| Deployment do staging                | "Redeploy of 9eNkvNnKE" (commit `76aee25`), Production, **Ready**                                                                                                                                                                                                                                                                                                                                                                                                      | painel Vercel                                     |
| Variáveis do staging (21)            | `MP_WEBHOOK_SECRET`, `MP_ACCESS_TOKEN`, `MP_EXPECTED_COLLECTOR_ID`, `MP_ENV`, `INTEGRATION_MODE`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `CATALOG_SOURCE`, `APP_ENV`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `APP_URL`, `BLING_CLIENT_ID`, `BLING_CLIENT_SECRET`, `BLING_REDIRECT_URI`, `INTEGRATION_ENCRYPTION_KEY`, `INTEGRATION_KEY_VERSION`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `CRON_SECRET`, `QUOTE_SIGNING_SECRET` | painel (nomes)                                    |
| Integração Supabase na Vercel        | instalada no time ("Updated Sep 23"), 1 projeto conectado (`imperio-sofas`)                                                                                                                                                                                                                                                                                                                                                                                            | painéis Vercel e Supabase                         |
| Projetos Supabase                    | **só o TESTE** `qsafyqsskwbjnailgoev` (FREE)                                                                                                                                                                                                                                                                                                                                                                                                                           | painel                                            |
| Chaves novas                         | publicável e secreta **ativas**, em uso                                                                                                                                                                                                                                                                                                                                                                                                                                | logs                                              |
| Chaves legadas `anon`/`service_role` | **desativadas** como API key desde 15:45 UTC                                                                                                                                                                                                                                                                                                                                                                                                                           | painel API Keys                                   |
| JWT Keys                             | atual ECC P-256; anterior **HS256 não revogada** (verifica tokens)                                                                                                                                                                                                                                                                                                                                                                                                     | painel JWT Keys                                   |
| `imperio-sofas-z28b`                 | sem Git, sem domínio, último deploy em erro (26/10); **guarda cópias de segredos**, inclusive `SUPABASE_SERVICE_ROLE_KEY`                                                                                                                                                                                                                                                                                                                                              | painel                                            |
| Landing                              | Git desconectado; produção `90cbf52`; hash idêntico à referência (26/11)                                                                                                                                                                                                                                                                                                                                                                                               | `contexto-landing-vercel.md`                      |

---

## 7. Vulnerabilidades e melhorias

**Dependências:**

- Situação: 29 vulnerabilidades (14 altas), todas em ferramentas de desenvolvimento.
- Correção em `916a5a1`:
  - `npm audit fix` com atualizações compatíveis (typescript-eslint, minimatch, hono, qs,
    body-parser, fast-uri, ip-address);
  - `@lhci/cli` 0.15.1 → 0.16.1.
- Resultado: **29 → 16 → 0**. Os pacotes do site não mudaram (`next` 16.4.6,
  `react` 19.2.8, `supabase-js` 2.117.1).

**Melhorias de segurança efetivamente feitas:**

| Melhoria                                                                          | Efeito                                                                                                       |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Landing desconectada do Git do e-commerce                                         | push no `main` não substitui mais a landing                                                                  |
| 7 `POSTGRES_*` removidas do staging                                               | a senha do banco deixa de estar na Vercel (**a senha não foi trocada**)                                      |
| 5 variáveis Supabase legadas removidas do staging                                 | o segredo HS256 e a `service_role` deixam de estar no staging                                                |
| Chaves legadas `anon`/`service_role` desativadas no TESTE                         | não servem mais como API key                                                                                 |
| Vulnerabilidades 29 → 0                                                           | CI e máquinas de desenvolvimento                                                                             |
| `check:production` recusa tokens `TEST-` do MP e exige as variáveis que a loja lê | evita lançar com credencial de teste (**não** bloqueia variáveis Supabase legadas — recomendado acrescentar) |
| `check:migrations` na CI                                                          | RLS e bucket privado verificados a cada push                                                                 |
| Varredura do Git                                                                  | nenhum segredo real em 116 commits                                                                           |

**Riscos que ainda existem:** ver §8.

---

## 8. Pendências e riscos restantes

### Técnicas e de segurança (ordem de prioridade)

| #   | Problema                                                                                                        | Impacto                                           | Gravidade       | O que fazer                                                 | Quem           | Bloqueia produção?                   |
| --- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | --------------- | ----------------------------------------------------------- | -------------- | ------------------------------------ |
| 1   | HS256 antiga ainda aceita no TESTE; a `service_role` legada "continua válida como JWT" e existe cópia em `z28b` | quem tiver a cópia pode ter acesso total ao TESTE | Alta (TESTE)    | Etapa C e/ou apagar as variáveis do `z28b`                  | Você aprova    | Não (TESTE); produção nasce sem isso |
| 2   | `imperio-sofas-z28b` guarda cópias de segredos (MP, Bling, Resend, CRON, `service_role`)                        | vazamento por acesso ao time                      | Alta            | apagar variáveis ou o projeto                               | Você aprova    | Não, mas resolver antes              |
| 3   | Contas sem 2FA (Vercel confirmado; demais NÃO VERIFICADO)                                                       | tomada de conta = controle total                  | Alta            | ativar 2FA (`ACCOUNT_SECURITY_2FA.md`)                      | Você e cliente | **Sim**                              |
| 4   | Senha do banco TESTE já esteve na Vercel (`POSTGRES_PASSWORD`)                                                  | quem copiou mantém acesso direto ao Postgres      | Média           | trocar a senha do banco TESTE (rotação — exige autorização) | Você aprova    | Não                                  |
| 5   | Sem proteção de branch em `main`/`staging`                                                                      | push direto/force-push                            | Média           | rulesets (`REPOSITORY_VISIBILITY.md`)                       | Você (admin)   | **Sim** para `main`                  |
| 6   | Repositório público com relatórios de segurança                                                                 | atacante conhece pontos fracos                    | Média           | tornar privado depois do Vercel Pro                         | Você/cliente   | Recomendado                          |
| 7   | Sem monitoramento/alertas (T-01) e sem reconciliação de pagamento (T-02)                                        | falhas silenciosas de pagamento                   | Alta (operação) | implementar                                                 | Nós            | **Sim**                              |
| 8   | Webhook MP não validado de ponta a ponta após A/B                                                               | falha só apareceria num pagamento                 | Média           | pagamento sandbox completo                                  | Nós + você     | Validar antes                        |
| 9   | Achados P3: CSP sem `script-src`, cookie de sessão não HttpOnly, idade do timestamp do webhook                  | endurecimento                                     | Baixa/Média     | corrigir                                                    | Nós            | Recomendado                          |
| 10  | `CRON_SECRET` do staging curto/vazio (rota 503)                                                                 | nenhum (o `pg_cron` expira os pedidos)            | Baixa           | definir valor de 32+ caracteres                             | Você           | Não                                  |
| 11  | Edge Function stub com "Verify JWT with legacy secret" ligado                                                   | nenhum hoje                                       | Baixa           | apagar o stub ou desligar a opção                           | Você aprova    | Não                                  |
| 12  | `RESEND_API_KEY` do staging com valor não verificado; e-mails nunca homologados em ambiente hospedado           | clientes sem e-mail                               | Média           | etapa 2 (homologação de e-mail)                             | Nós + você     | **Sim**                              |

### Infraestrutura

- Supabase Pro (I-01) e Vercel Pro (I-02) **bloqueiam a produção**.
- Também pendentes: domínio do Resend, monitoramento externo e a janela de manutenção do
  Supabase em 30/11 (ver `INDEPENDENT_PRODUCTION_REVIEW.md` §6).

### Comerciais e operacionais (separadas das técnicas)

- Modelo de frete (C-01), nota fiscal (C-02) e conta Mercado Pago de produção (C-03) são
  **bloqueadores**.
- Também pendentes: meios de pagamento/Pix/boleto (C-04), estoque real (C-05), domínio
  (C-06), atendimento (C-07), titularidade das contas (C-10).
- Detalhes: `INDEPENDENT_PRODUCTION_REVIEW.md` §5.

---

## 9. Conclusão executiva

**Como está hoje:** o site de teste funciona normalmente e foi testado de ponta a ponta
depois das mudanças. A loja de produção ainda não existe.

**O que ficou mais seguro:**

- As cópias de segredos que davam acesso total ao banco saíram do projeto de staging.
- As chaves antigas não servem mais como API key.
- A landing não pode mais ser sobrescrita por engano.
- Não há vulnerabilidade conhecida nas dependências.
- O verificador de pré-produção já recusa credenciais de teste do Mercado Pago; bloquear as
  variáveis Supabase legadas nele ainda é uma recomendação.

**O que ainda não está protegido:**

- O segredo HS256 antigo ainda é aceito pelo TESTE (Etapa C pendente).
- Um projeto Vercel abandonado (`z28b`) guarda cópias de segredos.
- As contas não têm 2FA e as branches não têm proteção.
- O repositório é público.
- Não há monitoramento de erros nem reconciliação de pagamentos.

**Concluído:**

- Etapas A e B, com testes e relatórios.
- Varredura do Git.
- Dependências zeradas.
- Separação da landing.

**O que falta para uma produção confiável:**

- Contas com 2FA, Supabase Pro e Vercel Pro.
- Monitoramento e reconciliação de pagamentos.
- E-mails homologados.
- Proteção de branch.
- Decisões comerciais: frete, nota fiscal e Mercado Pago de produção.
- Um projeto de produção **novo**, criado já sem chaves legadas.
