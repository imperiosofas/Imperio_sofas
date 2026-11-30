# Etapa B — auditoria final de dependências e riscos (2026-11-27)

Auditoria **somente leitura** antes de desativar as chaves legadas JWT (`anon` e
`service_role`) do Supabase TESTE (`qsafyqsskwbjnailgoev`). Nenhuma chave foi desativada,
nenhuma variável, configuração, banco, migration ou branch foi alterada; nada foi commitado.
Nenhum valor de segredo aparece neste documento.

> **Atualização 27/11 ~15:45 UTC — Etapa B EXECUTADA** (autorizada pelo responsável). Resultado
> na seção 8 ao final: chaves legadas desativadas, todos os testes OK, **sem necessidade de
> recuperação**.
>
> **Correção posterior (27/11, ~16:28 UTC):** a afirmação de que a integração "não recriou"
> as variáveis valia **até a Etapa B**. Logo após a desativação (~15:47 UTC), a integração
> Supabase ↔ Vercel **recriou** no staging `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` e
> `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Após a Etapa C recriou também `SUPABASE_JWT_SECRET` e as
> `POSTGRES_*`. Ver `SECURITY_STAGE_C_AUDIT.md` §7.
>
> Ver também: `SECURITY_STAGE_C_AUDIT.md` (auditoria da chave HS256) e
> `SECURITY_FULL_HISTORY_2026-11-27.md` (histórico consolidado).

## Veredito

**APROVADO** para executar a Etapa B no Supabase TESTE, com as condições da seção
"Condições de execução". Motivo: em 24 h de logs (o máximo do plano Free), **zero**
requisições usaram as chaves legadas `anon` ou `service_role`; todo o tráfego da aplicação usa
as chaves novas, e não há nenhum chamador interno (cron, gatilho HTTP, webhook de banco,
Auth Hook, Vault) que dependa delas. A reversão é imediata e restaura as mesmas chaves.

## 1. Evidências — logs do Supabase TESTE

Fonte: Logs Explorer, coleção `edge_logs` (API Gateway — passa por ele toda chamada a REST,
Auth, Storage, Realtime e Functions). Consultas agregadas, só contagens e categorias.

**Período efetivamente coberto:** 26/11/2026 15:47 → 27/11/2026 15:20 (UTC, ~23,5 h). O plano
Free não permite consultar mais de 24 h (3 e 7 dias bloqueados).

Total: **5.416 requisições**.

| Chave enviada (`apikey`)      | Autorização                       | Origem (user-agent / cliente) | Requisições |
| ----------------------------- | --------------------------------- | ----------------------------- | ----------: |
| publicável (`sb_publishable`) | sessão de usuário (JWT **ES256**) | node / supabase-ssr           |       2.044 |
| publicável                    | publicável                        | node / supabase-js            |       1.442 |
| **secreta** (`sb_secret`)     | secreta                           | node / supabase-js            |         586 |
| publicável                    | publicável                        | node / supabase-ssr           |         565 |
| publicável                    | publicável                        | node / (sem x-client-info)    |         459 |
| nenhuma                       | nenhuma                           | navegador                     |         118 |
| publicável                    | sessão de usuário (ES256)         | node / supabase-js            |         100 |
| secreta                       | nenhuma                           | node / supabase-js            |          51 |
| publicável                    | publicável                        | navegador / supabase-ssr      |          36 |
| JWT `supabase_admin` HS256    | JWT `supabase_admin` HS256        | `@supabase-infra`             |          12 |
| publicável                    | sessão de usuário (ES256)         | navegador / supabase-ssr      |           3 |

Conclusões:

- **Chave legada `anon`: 0 usos. Chave legada `service_role`: 0 usos.** Nenhuma sessão de
  usuário assinada com HS256 (todas ES256, a chave nova).
- As 12 chamadas HS256 são da **infraestrutura do próprio Supabase** (`supabase_admin`,
  `POST /admin/v1/network-bans/retrieve`, host do projeto). É um token interno da plataforma,
  não as chaves `anon`/`service_role`, e não é afetado por "Disable JWT-based API keys".
- Requisições **sem chave** (navegador): `GET /storage/v1/object/sign` (URLs assinadas — a
  autorização vai no token da URL) e `OPTIONS` de pré-voo CORS em `/auth/v1/*`. Não dependem
  das chaves legadas.
- Chamadores identificados: a aplicação Next.js (servidor `node` na Vercel e QA local) e
  navegadores. Nenhum outro serviço apareceu.

## 2. Evidências — painéis e banco (somente leitura)

| Item verificado                                                                                 | Resultado                                                                                                                                                                                        |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Settings → API Keys → Legacy                                                                    | chaves legadas **ainda ativas** (nada foi alterado)                                                                                                                                              |
| Settings → Integrations                                                                         | GitHub não conectado; Vercel "Imperio Sofas" com **1** projeto conectado (`imperio-sofas`)                                                                                                       |
| Vercel `imperio-sofas` (staging), nomes                                                         | 21 variáveis; **nenhuma** legada (`SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, `SUPABASE_URL`, `POSTGRES_*`) — a integração **não** as recriou depois da etapa A     |
| Vercel `imperio-sofas-z28b`, nomes                                                              | **contém `SUPABASE_SERVICE_ROLE_KEY`** (legada) e cópias de MP/Bling/Resend/CRON etc.; sem Git, sem domínio, **todos os deploys em Error** (último 26/10) → nada em execução usa essas variáveis |
| `cron.job`                                                                                      | 1 job: `expire-pending-orders`, `*/5 * * * *`, ativo, executa `select public.expire_pending_orders();` (SQL puro, não usa chave)                                                                 |
| Extensões                                                                                       | `pg_cron`, `pg_stat_statements`, `pgcrypto`, `plpgsql`, `supabase_vault`, `uuid-ossp` — **sem `pg_net`/`http`** (o banco não faz chamadas HTTP)                                                  |
| Gatilhos com HTTP / webhooks de banco                                                           | **0**                                                                                                                                                                                            |
| Funções que citam `net.http`, `apikey`, URL do projeto ou `service_role` (schemas da aplicação) | **0**                                                                                                                                                                                            |
| Vault                                                                                           | **0** segredos                                                                                                                                                                                   |
| Auth Hooks                                                                                      | **nenhum** configurado                                                                                                                                                                           |
| Políticas RLS                                                                                   | por papel: `authenticated` 24, `public` 2, `anon,authenticated` 1 — nenhuma depende da chave legada (papéis do Postgres continuam existindo com as chaves novas)                                 |
| Edge Functions                                                                                  | só `email-password-mfa` (stub 410, 0 invocações, não chamada pelo código); "Verify JWT with legacy secret" ligado                                                                                |
| Segredos das Edge Functions                                                                     | padrões `SUPABASE_ANON_KEY`/`SUPABASE_SERVICE_ROLE_KEY` marcados DEPRECATED; a função não os lê                                                                                                  |
| Repositório: crons da Vercel                                                                    | não há `vercel.json`; `/api/cron/expire-orders` usa `CRON_SECRET` + cliente de serviço (`SUPABASE_SECRET_KEY`)                                                                                   |
| CI (GitHub Actions)                                                                             | usa Supabase **local** (`npx supabase start`), não o TESTE                                                                                                                                       |
| Landing `www.imperiosofas.com.br`                                                               | HTML e JS sem nenhuma referência a Supabase                                                                                                                                                      |

## 3. Impacto esperado por área

"Testado" = observado em evidência real; "Esperado" = dedução da arquitetura, ainda não
observado com as chaves desativadas (isso só acontece ao executar a etapa B).

| Área                               | Testado                                                                                 | Esperado após desativar                                                               |
| ---------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Auth / sessões                     | 2.147 chamadas com sessão ES256 + chave publicável, todas 200; 0 com HS256 de usuário   | sem impacto; sessões ativas continuam válidas                                         |
| Banco / RLS                        | REST/RPC só com publicável ou secreta                                                   | sem impacto                                                                           |
| Storage / imagens                  | objetos via publicável; URLs assinadas sem chave legada                                 | sem impacto (`/media/catalog` e URLs assinadas continuam)                             |
| Integração Supabase ↔ Vercel       | não recriou variáveis legadas; fornece `SUPABASE_SECRET_KEY`                            | pode passar a mostrar chaves legadas como inválidas; app não as lê                    |
| Scripts locais / rotinas admin     | `.env.local`, `scripts/`, QA só com chaves novas (verificação de 26–27/11)              | sem impacto                                                                           |
| Cron / expiração de pedidos        | `pg_cron` em SQL puro; rota da Vercel usa chave secreta                                 | sem impacto                                                                           |
| Webhooks Mercado Pago              | MP chama a Vercel; a rota grava com a chave secreta (586 chamadas secretas OK nos logs) | sem impacto — **não exercitado nesta auditoria**                                      |
| Edge Function `email-password-mfa` | 0 invocações                                                                            | chamada com chave nova seria recusada pela verificação legada; irrelevante (stub 410) |
| Projeto Vercel `z28b`              | sem deploy funcionando                                                                  | sua `SUPABASE_SERVICE_ROLE_KEY` deixa de valer — **efeito positivo**                  |
| Painel do Supabase / infra         | chamadas `supabase_admin` internas                                                      | sem impacto                                                                           |

## 4. Plano de recuperação

1. **Caminho:** Supabase TESTE → Settings → API Keys → aba **Legacy API keys** →
   **Re-enable JWT-based API keys**.
2. **Mesmas chaves?** Sim. A desativação não troca nem regenera as chaves; elas continuam
   assinadas pelo segredo HS256 "Previous". Isso vale **enquanto a etapa C não for executada**
   — depois de revogar a chave HS256, as chaves legadas não voltam.
3. **Tempo:** um clique; propagação esperada de segundos a poucos minutos (não medido).
4. **Testes logo após desativar (e após reativar, se for o caso):**
   - home, listagem, produto e imagens do staging (200 e imagens carregando);
   - login, conta, favoritos; admin (lista de pedidos, edição de produto, upload);
   - carrinho + cotação de frete + checkout sandbox até a preferência do MP;
   - `GET /api/cron/expire-orders` com `CRON_SECRET` → 200 (ou aguardar 5 min e ver o job
     `expire-pending-orders` como `succeeded` em Integrations → Cron);
   - Logs Explorer: repetir a consulta de chaves e procurar status 401/403.
5. **Sinais de falha:** 401/403 nos `edge_logs` com `x_sb_error_code` mencionando chave legada
   ou "Invalid API key"; páginas do staging com erro 500; login que não conclui; imagens
   quebradas; job de cron com falha; webhook do MP com 5xx nos logs da Vercel.

## 5. Condições de execução

1. Executar só no Supabase TESTE; não tocar a etapa C.
2. Ter o painel aberto na aba Legacy API keys para reverter na hora.
3. Rodar a lista de testes da seção 4 logo depois e observar os logs por 24 h.
4. Não fazer deploy junto (mudar uma coisa de cada vez).

## 6. Limitações

- Logs cobrem **só ~24 h**. Um chamador externo com frequência menor (semanal, manual) e
  que não tenha rodado no período não aparece. Mitigação: nenhum foi encontrado nos painéis,
  no banco ou no repositório, e a reversão é imediata.
- Valores das variáveis da Vercel não foram lidos (exige verificação por e-mail); a análise
  usou nomes e o tráfego real.
- A conta pessoal da Vercel (landing) não tem variáveis do Supabase verificadas, mas a landing
  não chama o Supabase.
- O comportamento exato da integração Vercel após a desativação não está documentado;
  pode tentar sincronizar chaves. Não afeta o app, que não lê nomes legados.

## 7. Riscos residuais (fora da etapa B)

- **Projeto `imperio-sofas-z28b`** guarda cópias de segredos (MP, Bling, Resend, CRON,
  assinatura de cotação, criptografia de integração e a `service_role` legada). Recomendado,
  com autorização: apagar as variáveis ou o projeto inteiro (não tem Git, domínio nem deploy
  válido).
- Etapa C (revogar HS256) continua pendente e sem autorização.
- "Verify JWT with legacy secret" na função `email-password-mfa`: desligar ou apagar a função
  stub numa limpeza futura.
- Observação de processo: a cópia local de `staging` tem ~120 arquivos de `src/` marcados como
  modificados que diferem **só em fim de linha** (LF/CRLF, `core.autocrlf=true`); não foram
  criados por esta auditoria e não têm diferença de conteúdo.

## 8. Execução da Etapa B (27/11/2026)

**Autorização:** do responsável, exclusivamente para o Supabase TESTE; etapa C continua
**não autorizada**.

**Projeto conferido antes da mudança** (Settings → General): nome `imperiosofas`, ID
`qsafyqsskwbjnailgoev`, região `us-east-1` — o projeto TESTE. Não existe projeto de produção.

**O que foi feito (uma única ação):** Settings → API Keys → Legacy API keys →
**Disable JWT-based API keys** → aviso "Apps using Supabase may break" (integração Vercel,
já avaliada na seção 3) → digitado `disable` → **Confirm to disable anon and service_role**.
Horário: ~15:45:30 UTC. Depois de recarregar, o painel mostra "Re-enabling legacy API keys"
com o botão **Re-enable JWT-based API keys** (confirma a desativação).

**Desativado:** somente as chaves legadas `anon` e `service_role` quando usadas no cabeçalho
`apikey`.
**Não alterado:** chaves `sb_publishable_…`/`sb_secret_…` (nenhuma gerada, apagada ou
trocada); JWT Keys (a HS256 "Previous" **não** foi revogada); Auth, Storage, banco,
migrations, Edge Functions, Vercel, código, branches. Nada foi commitado, enviado ou
publicado.

Observação do próprio painel: as chaves legadas ficam desativadas no cabeçalho `apikey`, mas
"continuam válidas como JWT" enquanto o segredo HS256 antigo existir. Ou seja, o resíduo
só desaparece por completo na etapa C.

### Testes de validação (após a desativação)

| Área pedida                  | Teste                                                                                                                                                                    | Resultado                    |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------- |
| Login e sessões              | E2E QA local contra o TESTE: cadastro, login, senha errada, troca de senha, sessão expirada, logout (B1, B4a–d, E2c, E2e, E5a/b)                                         | OK                           |
| Catálogo e imagens           | staging: `/`, `/loja`, `/loja/sofas`, 2 produtos → 200; 4 imagens `/_next/image` (catálogo) → 200 `image/webp`; QA upload de imagem e rejeição de imagem falsa (D4, D4b) | OK                           |
| Favoritos e carrinho         | QA: favoritar (A5, A7), adicionar ao carrinho, quantidade, offline, duplo clique (A8, C-*, E3a, E4b); staging `/api/cart/summary` → 200                                  | OK                           |
| Checkout com pedido pendente | QA: checkout com retirada, pedido pendente, estado pendente, banner de retorno, termos e consentimento (A9, A9b, E4c, E4c2, F-*)                                         | OK                           |
| Rotina de expiração          | `cron.job_run_details`: execução de 15:50:00 UTC (primeira após a mudança) → **succeeded**                                                                               | OK                           |
| CEP                          | staging `/api/logistics/cep?cep=01310100` → 200 (endereço encontrado); cotação de frete coberta pelo checkout do QA                                                      | OK                           |
| Webhook do Mercado Pago      | staging: POST sem assinatura → **401** (rota ativa, rejeita corretamente); caminho de pagamento simulado do QA (`F-mock-payment-paid`) → pago                            | **Parcial** — ver limitações |
| Smoke das páginas principais | staging: páginas públicas 200, rotas protegidas 307 → `/conta?next=…`, 404 corretos; QA "links logados" 12/12 sem link quebrado                                          | OK                           |
| Admin                        | QA: pedidos, detalhe, reembolso, reestoque, edição rápida de preço, cliente bloqueado no admin                                                                           | OK                           |

Suítes: **E2E QA 92 PASS / 0 FAIL** (9 specs, 5,6 min) e **QA de fluxos 47 PASS / 0 FAIL**
(cliente e admin), build local OK, mesmo código do staging (`76aee25`), banco TESTE. Limpeza
sem resíduo (pedidos 2/2, produtos 63/63, estoque e preço restaurados, usuários temporários
apagados).

**Logs após a mudança** (`edge_logs` desde 15:45:30 UTC, ~1.850 requisições, incluindo o
tráfego dos testes): só chaves publicável e secreta + o token interno `supabase_admin`;
**nenhum 401**, nenhum erro de chave. As únicas respostas não-2xx (7) são casos negativos
esperados dos testes: senha errada (3), e-mail não confirmado (1), imagem falsa rejeitada (1),
cliente bloqueado no admin (2 × 403).

**Recuperação:** **não foi necessária**. Nenhum serviço falhou.

### Limitações desta validação

- **Webhook do Mercado Pago:** o caminho completo (assinatura válida → consulta do pagamento
  no MP → gravação com a chave secreta) exige um pagamento sandbox real no MP e o segredo do
  webhook, que não existe no `.env.local`. Validado: a rota responde e rejeita sem assinatura,
  e a gravação usa o mesmo cliente de serviço (`SUPABASE_SECRET_KEY`) que respondeu 200 em
  todas as chamadas secretas após a mudança.
- Fluxos com login rodaram **localmente** (mesmo código e banco), não no endereço `woad`
  (regra de só digitar credenciais de teste em host com rótulo de teste).
- `/api/cron/expire-orders` no staging responde 503 (o `CRON_SECRET` do staging é
  vazio/curto — pendência anterior, sem relação com a etapa B); a expiração real é feita pelo
  `pg_cron`, validado acima.
- O envio de uma requisição usando a chave legada (para ver o 401) **não** foi feito, para não
  manusear o valor da chave; a desativação foi confirmada pelo painel.
- Recomendado: repetir a consulta de logs em 24 h para pegar chamadores de baixa frequência.

### Recuperação, se aparecer algo depois

Supabase TESTE → Settings → API Keys → Legacy API keys → **Re-enable JWT-based API keys**. As
mesmas chaves voltam (a HS256 não foi revogada).
