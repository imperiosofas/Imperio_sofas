# Integração Supabase ↔ Vercel — auditoria e plano de correção (2026-11-27)

> **Atualização 30/11/2026:** o plano da §5 foi **executado** (27/11 e 30/11). Conexão
> apagada, variáveis da integração removidas, `SUPABASE_SECRET_KEY` manual, senha do banco
> TESTE resetada, redeploy `GyM4qVVCi` Ready, QA 92/0 e fluxos 47/0. Registro em §7. As
> seções 1–6 abaixo são a auditoria original, somente leitura.

Investigação **somente leitura**. Nada foi desconectado, removido, rotacionado ou
reconfigurado, e nada foi commitado ou publicado. Os painéis só foram abertos para leitura:
o painel "Edit" da conexão foi fechado sem salvar e o menu "⋮" foi fechado com Esc. Nenhum
valor de segredo aparece aqui. O projeto `imperio-sofas-z28b` não foi tocado.

## Resposta curta

| Pergunta                                | Resposta                                                                                                                                                                                                                      |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Qual alternativa?                       | **Alternativa 2**: apagar a conexão de projeto `imperiosofas → imperio-sofas` no Supabase, depois de garantir manualmente as variáveis que o app usa. Opcional, após 1 semana estável: remover a integração inteira da Vercel |
| Como impedir a recriação?               | Sem conexão de projeto, o Supabase não tem para onde sincronizar. As variáveis do app passam a ser **do usuário** (criadas à mão), e a integração não pode escrever nelas                                                     |
| É seguro desconectar só o staging?      | **Sim, com uma condição**: a `SUPABASE_SECRET_KEY` é hoje **da integração** e precisa existir como variável manual antes do próximo deploy. O deploy em execução não é afetado (a Vercel só aplica variáveis no deploy)       |
| Quais variáveis devem ficar?            | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (já manuais) e `SUPABASE_SECRET_KEY` (recriar manual). `SUPABASE_PUBLISHABLE_KEY` **não é lida pelo código**; manter só se o responsável quiser            |
| Como rotacionar a senha do banco TESTE? | Depois de corrigir a sincronização: Supabase → Database → **Reset database password**. Nada do app depende dela. Ver §6                                                                                                       |

## 1. A integração atual (evidências de 27/11, ~16:40 UTC)

| Item                         | Achado                                                                                                                                                                     | Fonte                                    |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Integração                   | **Supabase** (Supabase Inc.), instalada no time Vercel "Imperio Sofas", "Updated Sep 23", id de instalação `icfg_w2ln…`                                                    | Vercel → Integrations → Supabase         |
| Modo                         | "External Integration Connection": liga um projeto Supabase existente (o Storage da Vercel está vazio, não há banco criado pela Vercel)                                    | página da integração; Etapa 1            |
| Permissões na Vercel         | Leitura: Team, Projects, User. Leitura e escrita: Integration Resources, **Integration-owned Project Environment Variables**, Deployments, Installation, Deployment Checks | Vercel → integração → Settings           |
| Acesso                       | "Supabase has access to **all projects** in the Imperio Sofas team" (logo, `imperio-sofas` **e** `imperio-sofas-z28b`)                                                     | idem                                     |
| Eventos que escuta           | Deployments, Deployment Checks, Projects, Domains                                                                                                                          | idem                                     |
| Lado Supabase                | Conexão Vercel "Imperio Sofas (TEAM)"; **1 conexão de projeto**: `imperiosofas` → `imperio-sofas`, criada há ~2 meses                                                      | Supabase TESTE → Settings → Integrations |
| Projeto Supabase vinculado   | `qsafyqsskwbjnailgoev` (TESTE), o único da organização                                                                                                                     | idem                                     |
| Controle por ambiente        | "Sync environment variables to Vercel": **Production ligado**, Preview desligado, Development desligado; prefixo público `NEXT_PUBLIC_`                                    | painel "Edit" (fechado sem salvar)       |
| Ações disponíveis na conexão | "**Resync environment variables**" e "**Delete connection**"                                                                                                               | menu "⋮" (fechado sem clicar)            |
| Controle por variável        | **não existe** no painel nem na documentação                                                                                                                               | painel + documentação                    |

### Eventos que provocaram recriação (observado)

| Evento (27/11)                                                     | Efeito na Vercel `imperio-sofas` (Production)                                                                                                                                                                                                     |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Etapa A (remoção manual, manhã) e remoção das `POSTGRES_*` (26/11) | **nada** até o próximo evento de chave: a lista conferida às ~15:35 UTC estava limpa                                                                                                                                                              |
| Etapa B, desativar chaves legadas (15:45:30 UTC)                   | ~15:46–15:47: **adicionou** `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`                                                                                                                                     |
| Etapa C, revogar HS256 (16:25:35 UTC)                              | ~16:26: **atualizou ou recriou** `POSTGRES_URL`, `POSTGRES_PRISMA_URL`, `POSTGRES_URL_NON_POOLING`, `POSTGRES_PASSWORD`, `POSTGRES_POOLER_HOST`, `SUPABASE_PROJECT_REF`, `SUPABASE_JWT_SECRET`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` |

Observações:

- A integração **não recriou** `SUPABASE_URL`, `POSTGRES_USER`, `POSTGRES_HOST` e
  `POSTGRES_DATABASE`, que foram apagadas antes. Também não mexeu em
  `NEXT_PUBLIC_SUPABASE_URL`/`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, que existem como
  variáveis **manuais** (tipo Config, criadas em 26/10). O conjunto que ela escreve hoje
  difere da lista publicada na Vercel, e uma variável manual com o mesmo nome parece
  bloquear a da integração (observação, não documentado).
- **Gatilhos documentados:** nenhum. A documentação não lista eventos de sincronização.
  Observados: mudanças de chave no Supabase (B e C). Prováveis e não verificados: reset da
  senha do banco, "Resync" manual e eventos da Vercel que a integração escuta
  (Deployments/Projects).

### Documentação oficial (consultada em 27/11)

- Supabase, [Vercel Marketplace](https://supabase.com/docs/guides/integrations/vercel-marketplace): lista
  as variáveis sincronizadas. Não descreve gatilhos, controle por variável nem o efeito de
  desconectar.
- Vercel, [página da integração](https://vercel.com/marketplace/supabase): "Sync all your Project env vars
  to your Vercel projects automatically"; o prefixo pode ser mudado no Supabase.
- Vercel, [variáveis de ambiente](https://vercel.com/docs/environment-variables): integrações podem criar
  variáveis e a integração dona aparece no painel. Em recursos nativos, "the variable scope
  matches the environments on the project connection".
- Vercel, [gerenciar integrações](https://vercel.com/docs/integrations/install-an-integration/manage-integrations-reference):
  uma integração **desabilitada** e não reabilitada é removida em 30 dias, e "any
  environment variables that were created by that integration will also be removed".
  **Não documentado:** o que acontece com as variáveis ao apagar a conexão de projeto, ao
  restringir o acesso ou ao remover manualmente a integração.
- Supabase KB: "You cannot directly 'unlink' a project from a Vercel organization" (se
  refere à organização). A conexão de **projeto** tem o botão "Delete connection" no painel.

**Conclusão:** não há forma documentada de bloquear variáveis específicas. O comportamento
ao desconectar não é documentado e precisa ser **observado** durante a execução, por isso o
plano da §5 não depende dele.

## 2. Inventário das variáveis Supabase/Postgres no projeto `imperio-sofas`

Lista completa (32 variáveis), lida por nome; ícone da integração conferido por captura de
tela. Uso real verificado com `git grep -w` em código, scripts, testes, CI e configuração,
mais `.env.local` (só nomes) e Edge Functions.

### A. Necessárias para a aplicação

| Variável                               | Ambiente   | Dona                       | Uso real                                                                                                                                           |
| -------------------------------------- | ---------- | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | Production | **manual** (Config, 26/10) | `src/lib/supabase/{client,server,service,config}.ts`, `src/proxy.ts`, rota `/media/catalog`, `supabaseCatalogRepository.ts`, `password-actions.ts` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Production | **manual** (Config, 26/10) | mesmos arquivos (cliente, SSR, proxy, mídia)                                                                                                       |
| `SUPABASE_SECRET_KEY`                  | Production | **integração**             | `src/lib/supabase/service.ts`, `src/lib/env/server.ts` (webhook, e-mails, admin, cron), scripts de catálogo e QA                                   |
| `SUPABASE_PUBLISHABLE_KEY`             | Production | **integração**             | **nenhum** — o código só lê a versão `NEXT_PUBLIC_`. Mantida até hoje por instrução do responsável                                                 |

### B. Legadas ou desnecessárias (nenhum uso no código)

| Variável                        | Ambiente   | Dona       | Situação do valor                                      |
| ------------------------------- | ---------- | ---------- | ------------------------------------------------------ |
| `SUPABASE_JWT_SECRET`           | Production | integração | segredo HS256 **revogado** (Etapa C) → sem efeito      |
| `SUPABASE_SERVICE_ROLE_KEY`     | Production | integração | JWT HS256 → inválido (B + C)                           |
| `SUPABASE_ANON_KEY`             | Production | integração | JWT HS256 → inválido                                   |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Production | integração | JWT HS256 → inválido                                   |
| `SUPABASE_PROJECT_REF`          | Production | integração | identificador público do projeto, não secreto; sem uso |

### C. Credenciais do banco (nenhum uso no código)

| Variável                   | Ambiente   | Dona       | Finalidade                                  | Risco                         |
| -------------------------- | ---------- | ---------- | ------------------------------------------- | ----------------------------- |
| `POSTGRES_PASSWORD`        | Production | integração | senha do usuário `postgres` do banco TESTE  | **alto**: acesso direto total |
| `POSTGRES_URL`             | Production | integração | string de conexão (pooler) **com senha**    | alto                          |
| `POSTGRES_PRISMA_URL`      | Production | integração | string de conexão para Prisma **com senha** | alto                          |
| `POSTGRES_URL_NON_POOLING` | Production | integração | conexão direta **com senha**                | alto                          |
| `POSTGRES_POOLER_HOST`     | Production | integração | host do pooler                              | baixo (sem senha)             |

As outras 18 variáveis (MP, Bling, Resend, CRON, APP_*, `INTEGRATION_*`,
`QUOTE_SIGNING_SECRET`, `SENTRY_DSN`, `CATALOG_SOURCE`) são manuais e fora do escopo.

## 3. As três alternativas

| Critério                   | **1. Manter a integração e desligar só as variáveis desnecessárias**    | **2. Apagar a conexão do staging e manter as variáveis à mão**                                                    | **3. Manter a integração, mas separar de outro jeito suportado**                                                                                          |
| -------------------------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Viabilidade                | **Não suportado**: não há controle por variável (painel e documentação) | Suportado: botão "Delete connection"                                                                              | Variantes possíveis: (a) desligar o ambiente Production na conexão (fica sem nenhum ambiente); (b) "Manage Access" na Vercel para excluir `imperio-sofas` |
| Segurança                  | —                                                                       | **Alta**: a origem da sincronização desaparece; só variáveis manuais e mínimas                                    | Média: a conexão continua existindo e um clique (ou um evento não documentado) pode reativar a escrita                                                    |
| Risco de indisponibilidade | —                                                                       | Baixo: o deploy atual não muda; só falharia se o próximo deploy saísse sem `SUPABASE_SECRET_KEY` (o plano impede) | Igual à 2 em relação à `SUPABASE_SECRET_KEY`; comportamento de (a) e (b) não documentado                                                                  |
| Futuros deploys            | —                                                                       | Previsíveis: só variáveis manuais                                                                                 | Dependem de a integração respeitar a configuração                                                                                                         |
| Chaves novas               | —                                                                       | Rotação de chave passa a ser **manual** na Vercel (aceitável; é raro e intencional)                               | Igual                                                                                                                                                     |
| Integração                 | —                                                                       | Continua instalada no time, sem conexão de projeto; pode ser removida depois                                      | Continua instalada e com acesso                                                                                                                           |
| Reversibilidade            | —                                                                       | Alta: "Add new project connection" recria a conexão (e a sincronização)                                           | Alta                                                                                                                                                      |
| Manutenção                 | —                                                                       | Baixa: 3 variáveis manuais                                                                                        | Média: estado "meio ligado", difícil de auditar                                                                                                           |

**Escolha: Alternativa 2.** É a única que elimina a origem com um mecanismo explícito do
painel e deixa o estado final simples de auditar. A integração não traz nada que o projeto
use: não há banco criado pela Vercel, não há Supabase Branching e as URLs de
redirecionamento estão configuradas à mão.

**Passo complementar opcional** (depois de 1 semana estável): remover a integração do time
(Vercel → Integrations → Supabase → Settings → "Remove Supabase"). Isso tira o acesso dela a
**todos** os projetos, inclusive o `z28b`. A Vercel documenta a remoção das variáveis da
integração no caso de integração desabilitada. Por isso, só remover quando nenhuma variável
necessária for da integração, o que é exatamente o estado ao fim do plano.

**Produção:** projeto Vercel novo, **sem** a integração; só as variáveis de
`PRODUCTION_ENV_TEMPLATE.md`, criadas à mão.

## 4. A senha do banco TESTE

| Pergunta                                  | Resposta                                                                                                                                                                                                 | Evidência                                                   |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| A aplicação usa?                          | **Não**. Nenhuma `POSTGRES_*`/`DATABASE_URL` no código, scripts, testes, CI ou configuração                                                                                                              | `git grep -w` (0 arquivos para cada nome)                   |
| Conexão direta ao PostgreSQL?             | **Não**. Sem `pg`, `postgres`, `@vercel/postgres`, Prisma, Drizzle ou Kysely; tudo passa pela API (supabase-js)                                                                                          | `package.json`, imports                                     |
| Scripts ou serviços dependem dela?        | Não. A CI usa Supabase **local**. As migrações no TESTE foram aplicadas por `apply_migration` (API de gerenciamento, sem senha). `supabase link`/`db push` da CLI pediriam a senha **no momento do uso** | `.github/workflows/ci.yml`, `docs/remediation/…`, runbook   |
| O Supabase usa essas variáveis da Vercel? | Não: elas são **cópias** que a integração empurra para a Vercel. Os serviços internos (PostgREST, Auth, Storage) usam papéis próprios, não a senha do `postgres`                                         | documentação de conexão; arquitetura                        |
| Impacto de rotacionar                     | Derruba só conexões que usam a senha antiga ("breaks existing connections that use the old password"). Não há nenhuma conhecida. O app, o `pg_cron` e os serviços do Supabase não são afetados           | documentação Supabase                                       |
| Risco se a integração estiver ativa       | **A nova senha seria provavelmente empurrada de novo para a Vercel** (`POSTGRES_PASSWORD`/`POSTGRES_URL*`). Por isso a rotação vem **depois** de apagar a conexão                                        | comportamento observado em B/C (reset de senha não testado) |

### Plano de rotação (após a §5, passo 4)

1. Confirmar que a conexão de projeto foi apagada e que as `POSTGRES_*` não existem mais na
   Vercel.
2. Supabase TESTE → Project Settings → **Database** → **Reset database password**. O
   responsável gera a senha forte e guarda no gerenciador de senhas. Eu **não** digito
   nem vejo a senha.
3. Não atualizar nenhuma variável: nada usa a senha.
4. Validar: smoke do staging, uma consulta somente leitura no SQL Editor (usa o acesso do
   painel), o cron de 5 min `succeeded` e a lista da Vercel **sem** `POSTGRES_*` depois de
   alguns minutos. Esta última prova que o reset não ressincronizou.
5. Registrar a data. Futuras migrações com a CLI vão pedir a nova senha.

## 5. Plano de execução (aguarda autorização)

Princípio: o deploy em execução usa as variáveis do momento do build. Nada muda para o
usuário até o passo 5, e o passo 5 só acontece com o estado das variáveis conferido.

| #   | Passo                                 | Detalhe                                                                                                                                                                                                                                                                                                                                                     | Quem                            | Verificação                                                 |
| --- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- | ----------------------------------------------------------- |
| 0   | Retrato antes                         | Lista de nomes, dono, ambiente; deploy ativo                                                                                                                                                                                                                                                                                                                | Eu                              | registro no relatório                                       |
| 1   | Corrigir a origem                     | Supabase TESTE → Settings → Integrations → Vercel → conexão `imperiosofas → imperio-sofas` → "⋮" → **Delete connection**                                                                                                                                                                                                                                    | Eu, com autorização             | painel: "0 project connections"                             |
| 1b  | Observar o efeito                     | Reler a lista da Vercel. **Caso X:** as variáveis da integração somem. **Caso Y:** ficam como estão (órfãs)                                                                                                                                                                                                                                                 | Eu                              | registrar qual caso ocorreu (comportamento não documentado) |
| 2   | Garantir as variáveis necessárias     | `NEXT_PUBLIC_SUPABASE_URL` e `…_PUBLISHABLE_KEY` já são manuais. **`SUPABASE_SECRET_KEY`:** se sumiu (X), criar manual, tipo **Sensitive**, Production. Se ficou (Y), apagar a da integração e criar a manual. **O valor é colado pelo responsável** (copiado do Supabase → API Keys); eu não digito chaves                                                 | Responsável (valor); eu conduzo | nome presente, dono "manual", ambiente Production           |
| 2b  | (Opcional) `SUPABASE_PUBLISHABLE_KEY` | Não é lida pelo código. Recomendo **não recriar**; se o responsável quiser mantê-la, criar manual                                                                                                                                                                                                                                                           | Responsável decide              | —                                                           |
| 3   | Remover legadas e `POSTGRES_*`        | Se sobraram (caso Y): apagar `SUPABASE_JWT_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_PROJECT_REF`, `POSTGRES_URL`, `POSTGRES_PRISMA_URL`, `POSTGRES_URL_NON_POOLING`, `POSTGRES_PASSWORD`, `POSTGRES_POOLER_HOST`                                                                               | Eu, com autorização             | lista sem esses nomes                                       |
| 4   | Rotacionar a senha do banco TESTE     | Conforme §4                                                                                                                                                                                                                                                                                                                                                 | Responsável (senha); eu conduzo | §4 item 4                                                   |
| 5   | Novo deploy do staging                | "Redeploy" do deployment atual (mesmo commit `76aee25`), com o código de verificação da Vercel                                                                                                                                                                                                                                                              | Responsável confirma            | deploy Ready                                                |
| 6   | Testes                                | E2E QA (92) e fluxos (47) Local→TESTE; no staging: smoke, imagens, carrinho anônimo, CEP, webhook 401; cron `succeeded`. **Teste específico da chave secreta no staging:** a rota `/media/catalog` e as páginas usam a publicável; a secreta é usada no webhook e no admin. Validar com o webhook de pagamento sandbox ou com um fluxo de admin, a combinar | Eu                              | todos verdes                                                |
| 7   | Não reaparecem                        | Reler a lista em ~15 min e no dia seguinte                                                                                                                                                                                                                                                                                                                  | Eu                              | nenhum nome legado ou `POSTGRES_*`                          |
| 8   | Provocar um evento                    | Um evento seguro que antes sincronizava, sem mexer em chaves: o próprio reset de senha do passo 4 já serve, e um novo deploy (passo 5) também conta                                                                                                                                                                                                         | —                               | lista inalterada após os eventos                            |

**Critério de parada:** se o staging falhar depois do passo 5, a correção é a variável
`SUPABASE_SECRET_KEY` (conferir nome, ambiente e valor) e um novo redeploy. Recriar a conexão
("Add new project connection") também restaura as variáveis da integração. Se não for
possível de imediato, "Promote"/"Instant Rollback" para o deploy anterior na Vercel volta
às variáveis antigas.

## 6. Riscos e pontos não verificados

| Item                                                | Situação                                                                                                                                                               |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| O que acontece com as variáveis ao apagar a conexão | **NÃO DOCUMENTADO**: o plano trata os dois casos                                                                                                                       |
| Se o reset de senha dispara sincronização           | **NÃO VERIFICADO**: por isso vem depois do passo 1                                                                                                                     |
| Se eventos de deploy disparam sincronização         | **NÃO VERIFICADO**: o passo 7 cobre                                                                                                                                    |
| Integração tem acesso ao `imperio-sofas-z28b`       | **sim** ("all projects"). Não há conexão de projeto com ele e o `z28b` não foi conferido, por instrução. Remover a integração (passo complementar) encerra esse acesso |
| Valores das variáveis da integração                 | não lidos (exige código da Vercel), e não necessários                                                                                                                  |
| `SUPABASE_SECRET_KEY` esteve com a integração       | ela não é JWT e não foi afetada por B/C. Rotacioná-la é opcional e fica fora deste plano                                                                               |

## 7. Execução do plano (Alternativa 2) — 27/11 e 30/11/2026

Autorizada pelo responsável em 27/11, somente no TESTE/staging. Nenhum valor de segredo
foi lido ou digitado pelo assistente.

| Quando (UTC)  | Passo                    | Resultado                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 27/11 antes   | 0. Retrato               | 32 variáveis no `imperio-sofas` (12 da integração, 20 manuais); deploy ativo = redeploy de `76aee25`                                                                                                                                                                                                                                                                                                                                                                                 |
| 27/11 ~16:56  | 1. Delete connection     | Supabase TESTE → Integrations → Vercel → conexão `imperiosofas → imperio-sofas` apagada; painel: **0 project connections**. Integração continua instalada no time                                                                                                                                                                                                                                                                                                                    |
| 27/11 ~16:57  | 1b. Efeito observado     | **Caso X**, apesar de o diálogo dizer "Existing environment variables will remain unchanged": as **12** variáveis da integração sumiram da Vercel — `SUPABASE_JWT_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_PROJECT_REF`, `POSTGRES_URL`, `POSTGRES_PRISMA_URL`, `POSTGRES_URL_NON_POOLING`, `POSTGRES_PASSWORD`, `POSTGRES_POOLER_HOST`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`. O passo 3 aconteceu sozinho |
| 27/11 → 30/11 | 2. `SUPABASE_SECRET_KEY` | Recriada **manualmente pelo responsável**: Production, Sensitive, valor copiado do Supabase (chave "default", não rotacionada). `SUPABASE_PUBLISHABLE_KEY` **não** recriada                                                                                                                                                                                                                                                                                                          |
| 27/11 → 30/11 | 4. Senha do banco TESTE  | **Resetada pelo responsável** (Database → Reset database password). Nenhuma variável atualizada                                                                                                                                                                                                                                                                                                                                                                                      |
| 30/11 ~16:25  | Conferência pré-deploy   | 21 variáveis; nenhuma `POSTGRES_*` nem legada (o reset **não** ressincronizou); Supabase ainda com 0 project connections                                                                                                                                                                                                                                                                                                                                                             |
| 30/11 ~16:27  | 5. Redeploy              | Redeploy do deploy ativo (código `76aee25`, branch `staging`), Production, **sem** cache de build, código de verificação por e-mail digitado pelo responsável. Deploy **`GyM4qVVCi`**, **Ready** em 1 min 5 s, servindo `imperio-sofas-woad.vercel.app`                                                                                                                                                                                                                              |
| 30/11 ~16:30  | 6. Testes                | ver abaixo                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 30/11         | 7/8. Não recriação       | 16:37, 16:39 e **16:43 UTC (15 min após o Ready)**: as mesmas 21 variáveis, nenhuma legada/`POSTGRES_*`. Eventos que antes poderiam sincronizar (reset de senha, deploy) já ocorreram sem recriação                                                                                                                                                                                                                                                                                  |

**Testes de 30/11 (após o redeploy):**

| Teste                             | Ambiente    | Resultado                                                                                                                                                                          |
| --------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Smoke                             | Staging     | `/`, `/loja`, produto, `/conta`, `/termos`, `/privacidade`, `/api/cart/summary` 200; produto/categoria inexistentes 404; `/carrinho` 307; imagem `/media/catalog` 200 `image/webp` |
| Webhook sem assinatura            | Staging     | 401                                                                                                                                                                                |
| Rota de cron                      | Staging     | 503 (pendência antiga: `CRON_SECRET` curto; a expiração é feita pelo `pg_cron`)                                                                                                    |
| `pg_cron` `expire-pending-orders` | TESTE       | execução de 16:30 UTC **Succeeded** (após o reset da senha)                                                                                                                        |
| E2E QA (9 specs)                  | Local→TESTE | **92 PASS, 0 FAIL** (+7 INFO), sem resíduo: pedidos 2/2, produtos 63/63, inventário igual                                                                                          |
| Fluxos cliente/admin              | Local→TESTE | **47 PASS, 0 FAIL**; estoque e preço restaurados, usuário e pedido de teste apagados                                                                                               |

Observação: a 1ª rodada do E2E QA falhou antes de abrir o navegador (Chromium do Playwright
ausente após a formatação da máquina em 30/11); instalado com `npx playwright install
chromium` e repetido. Nenhum dado de teste ficou no banco.

**Limitação:** a `SUPABASE_SECRET_KEY` **do staging** não foi exercitada por um fluxo
hospedado (webhook assinado ou admin no `woad`); os testes com a chave secreta rodaram
localmente com o `.env.local`. Validar com um pagamento sandbox ou uma ação de admin no
staging.

**Intocados:** `main`, produção (inexistente), landing `www.imperiosofas.com.br`, domínios,
projeto `imperio-sofas-z28b`, integração no nível do time, chaves do Supabase.

**Pendente:** reconferir a lista de variáveis no dia seguinte; opcionalmente, após 1 semana
estável, remover a integração do time (encerra também o acesso ao `z28b`).
