# Etapa C — auditoria da chave HS256 antiga (2026-11-27)

Auditoria **somente leitura** do que aconteceria ao **revogar** a chave de assinatura HS256
antiga ("Previous") do Supabase TESTE (`qsafyqsskwbjnailgoev`). **Nada foi revogado nem
alterado**: nenhuma configuração do Supabase, variável da Vercel, banco, migration ou Edge
Function. Nada foi commitado. Nenhum valor de segredo aparece aqui.

> **Atualização 27/11 — Etapa C EXECUTADA** (autorizada): HS256 revogada às **~16:25:35 UTC**.
> ECC (P-256) continua como chave ativa. QA 92/0, fluxos 47/0, cron, CEP, smoke e logs OK.
> **Recuperação não foi necessária.** **Achado:** a integração Supabase ↔ Vercel recriou no
> staging as variáveis legadas e as `POSTGRES_*` logo após as Etapas B e C. Nada foi corrigido,
> por instrução. Detalhes em §7.

Não confundir:

- **Etapa B** (executada em 27/11) **desativou o uso** das chaves `anon`/`service_role` como
  API key (cabeçalho `apikey`).
- **Etapa C** (esta) é **revogar o segredo HS256** que assinou essas chaves. Depois dela, o
  projeto deixa de confiar em **qualquer** JWT assinado por ele.

## Veredito

**RECOMENDO EXECUTAR** a Etapa C no TESTE, com as condições da §6. O risco é baixo e
mensurável, e a revogação fecha o último resíduo real:

- **O resíduo hoje:** segundo o próprio painel, a `service_role` legada "continua válida
  como JWT". Existe uma cópia dela no projeto Vercel `imperio-sofas-z28b`, e outras podem
  existir onde o `SUPABASE_JWT_SECRET` esteve desde 23/09.
- **Por que o risco é baixo:** nenhum usuário, sessão ou integração identificada depende
  da HS256.

A decisão é exclusivamente do responsável.

## 1. Evidências coletadas (27/11, ~16:00 UTC)

| Item                                       | Resultado                                                                                                                                           | Fonte                     |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| Chave atual                                | **ECC (P-256)**, id `ceef17a8-…`, criada há ~2 meses                                                                                                | Settings → JWT Keys       |
| Chave anterior                             | **HS256 (Shared Secret)**, id `e2e4ef9f-…`, criada 23/09/2026 22:32 UTC, "last rotated" 23/09/2026                                                  | idem (tooltip de data)    |
| Texto do painel                            | "still used to **verify** tokens that are yet to expire. Revoke once all tokens have expired."                                                      | idem                      |
| Aba "Legacy JWT Secret"                    | "migrated to new JWT Signing Keys … used to **only verify** JSON Web Tokens"                                                                        | idem                      |
| Validade do access token                   | `JWT_EXP = 3600` s (1 h)                                                                                                                            | Authentication → Sessions |
| Limite de sessão / inatividade             | nunca (0) — configuração exige Pro                                                                                                                  | idem                      |
| Sessões existentes                         | 5; **0 criadas antes de 24/09**; a mais antiga é de 23/10/2026                                                                                      | `auth.sessions` (SELECT)  |
| Usuários                                   | 7; **0** com último login antes de 24/09                                                                                                            | `auth.users` (SELECT)     |
| Tokens de usuário nos logs (24 h)          | 100% **ES256**; 0 HS256 de usuário                                                                                                                  | `edge_logs` (auditoria B) |
| Chaves legadas como API key                | **desativadas** (Etapa B)                                                                                                                           | Settings → API Keys       |
| Uso de HS256 nos logs                      | só o token interno da plataforma `supabase_admin` (`@supabase-infra`, `POST /admin/v1/network-bans/retrieve`), ~12/dia, inclusive depois da Etapa B | `edge_logs`               |
| Vault, Auth Hooks, `pg_net`, gatilhos HTTP | nenhum                                                                                                                                              | auditoria B               |
| Edge Function                              | só o stub `email-password-mfa` (410, 0 invocações) com "Verify JWT with legacy secret" **ligado**                                                   | painel                    |
| `SUPABASE_JWT_SECRET` na Vercel            | **removido** do staging (Etapa A); ausente no `z28b`                                                                                                | lista de nomes            |
| `SUPABASE_SERVICE_ROLE_KEY` (JWT HS256)    | **presente** no projeto Vercel `imperio-sofas-z28b`                                                                                                 | lista de nomes            |
| Integração Vercel                          | instalada ("Updated Sep 23"), 1 projeto conectado                                                                                                   | painéis                   |

Documentação oficial consultada em 27/11:

- `https://supabase.com/docs/guides/auth/signing-keys`
- `https://supabase.com/docs/guides/api/api-keys`
- `https://supabase.com/docs/guides/storage/security/signing-keys`

## 2. Respostas às perguntas

**1. Onde a chave ainda está configurada ou armazenada?**

- No Supabase TESTE, como chave "Previous", com o segredo legado ainda revelável no painel.
- Cópias do **segredo** (`SUPABASE_JWT_SECRET`): ficaram no staging de 23/09 a 27/11, hoje
  removidas. Em outros lugares: **NÃO VERIFICADO**, por exemplo máquinas ou cópias
  manuais. A integração da Vercel pode tê-lo em seu estado interno.
- **Tokens assinados** por ela que ainda existem: `anon` e `service_role` legadas. A
  `service_role` está no `z28b`; as duas aparecem no painel API Keys.

**2. Quem ainda aceita tokens assinados por ela?**

Todos os produtos do projeto aceitam, porque a chave está em "verificar": Data API
(PostgREST/RLS), Auth, Storage e Realtime. A Edge Function com "Verify JWT with legacy
secret" também, por definição.

**3. Algo ainda depende dela?**

- **Sessões e usuários:** não. Todas as sessões são posteriores à troca para ES256, e os
  logs mostram 0 tokens HS256 de usuário.
- **Integrações:** nenhuma identificada.
- **Token interno `supabase_admin` HS256:** é emitido pela própria plataforma.
  **NÃO VERIFICADO** se é assinado com o segredo do projeto e se seria afetado. A
  documentação não cobre serviços internos. Ver risco R1.

**4. A integração Marketplace da Vercel seria afetada?**

- O app **não**: ele usa a `SUPABASE_SECRET_KEY`, que não é JWT nem depende da HS256.
- A integração em si **pode** tentar sincronizar valores legados que ficam sem efeito. A
  documentação não cobre esse caso: **NÃO VERIFICADO**.

**5. Auth, sessões, RLS, Storage, APIs, rotinas administrativas**

Nada disso é afetado, desde que a premissa da §5 se confirme:

| Componente                           | Efeito esperado                                                                                                                                                                                                                     | Base                         |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| Auth / login / sessões               | nenhum: novos tokens são ES256                                                                                                                                                                                                      | logs, sessões, documentação  |
| RLS / Data API                       | nenhum para o app: as chaves `sb_*` não são baseadas na chave JWT de assinatura                                                                                                                                                     | documentação de API keys     |
| Storage / URLs assinadas             | nenhum: a documentação de Storage diz que URLs assinadas usam uma **chave interna separada** e não são afetadas por revogar a chave legada (há uma tabela conflitante na página de Auth; vale a página de Storage, mais específica) | documentação de Storage      |
| Admin, cron, webhook                 | nenhum: chave secreta / SQL puro                                                                                                                                                                                                    | código, `cron.job`           |
| Edge Function stub                   | passaria a recusar tudo, o que é irrelevante (410, sem uso)                                                                                                                                                                         | documentação de signing keys |
| Chaves legadas `anon`/`service_role` | **permanentemente inválidas** enquanto a HS256 estiver revogada, também no cabeçalho `Authorization`                                                                                                                                | documentação                 |

**6. A chave antiga assina novos tokens?**

**Não.** Ela só verifica. A chave **atual (ECC P-256)** assina todos os tokens novos, e o
painel diz "used to only verify".

**7. Tokens ainda não expirados depois da revogação**

Os assinados com HS256 deixam de ser aceitos **imediatamente**: a documentação diz que
Auth, Data API, Storage e Realtime não usam cache para revogação. Hoje não há nenhum de
usuário, porque o último HS256 de usuário expirou por volta de 24/09 (validade de 1 h).
Tokens ES256 continuam normais.

**8. Usuários serão desconectados?**

**Não é esperado.** Nenhuma sessão é anterior à rotação. Os refresh tokens não são JWT
assinados com a HS256 e a renovação já emite ES256. Ressalva: a documentação não descreve
explicitamente os refresh tokens; o argumento vem dos dados (5 sessões, todas criadas após
23/10).

**9. Exige rotacionar outras chaves ou mudar variáveis?**

Não exige. As chaves `sb_publishable`/`sb_secret` não mudam e nenhuma variável do app
precisa mudar. Recomendado, mas não obrigatório: apagar `SUPABASE_SERVICE_ROLE_KEY` (e as
demais cópias) do `z28b`.

**10. Recuperação**

- **O que a documentação diz:** "Each action on a key is reversible (except permanent
  deletion)". Uma chave revogada pode ser movida para _standby_ e depois promovida de
  novo, com intervalo de ~5 min entre mudanças de estado.
- **Efeito colateral:** promover a HS256 de volta faria dela a **chave de assinatura
  atual**, um retrocesso. A alternativa, mover para standby e rotacionar de novo para a
  ECC, não foi testada.
- **Não documentado:** se as chaves legadas `anon`/`service_role` desativadas podem ser
  reativadas depois da revogação.
- **Na prática:** como o app não usa nada assinado com a HS256, não há o que recuperar no
  app. Se algo quebrar, a causa estará fora do app (R1/R2) e o caminho é o suporte do
  Supabase ou a reversão documentada.
- **Correção de documento anterior:** o `SECURITY_STAGE1_REPORT.md` chamou a revogação de
  "irreversível". Pela documentação atual ela é **reversível com ressalvas**. A reversão
  não foi testada.

## 3. Comparação de cenários

| Cenário                             | Efeito esperado                                                                                                                                                                         | Risco                                                                                                                                                         | Reversibilidade                                                                                              |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| **Manter HS256 ativa** (hoje)       | tudo funciona; `service_role` legada e qualquer JWT forjado com o segredo antigo continuam aceitos via `Authorization`                                                                  | **Alto no TESTE**: quem tiver o segredo ou a `service_role` (cópia no `z28b`; segredo exposto na Vercel de 23/09 a 27/11) pode ter acesso total ignorando RLS | — (estado atual)                                                                                             |
| **Revogar HS256 antiga** (Etapa C)  | só tokens ES256 aceitos; chaves legadas e o segredo antigo viram lixo; app, sessões, Storage, cron e webhook sem mudança                                                                | **Baixo**: R1 (token interno da plataforma, NÃO VERIFICADO), R2 (integração Vercel), R3 (algo fora dos 24 h de logs)                                          | reversível segundo a documentação (standby → promover), com espera de ~5 min e efeito colateral; não testado |
| **Migrar completamente para ES256** | igual a revogar e, em seguida, nunca mais usar HS256: limpar cópias (`z28b`), desligar "Verify JWT with legacy secret" no stub (ou apagá-lo); produção nasce só com ECC e chaves `sb_*` | Baixo; exige pequenas limpezas autorizadas                                                                                                                    | os passos de limpeza são reversíveis (recriar); o ganho é permanente                                         |

O cenário 3 é o objetivo final; a Etapa C é o passo principal dele.

## 4. Riscos

| ID  | Risco                                                                                                              | Probabilidade                                                     | Mitigação                                                                                  |
| --- | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| R1  | O token interno `supabase_admin` HS256 (`network-bans`) ser assinado com o segredo do projeto e parar de funcionar | baixa (a Supabase orienta revogar e trata isso como fluxo normal) | observar `edge_logs` e o painel por 24 h; abrir chamado na Supabase se houver erro         |
| R2  | A integração Vercel ↔ Supabase reclamar ou ressincronizar valores                                                  | baixa                                                             | o app não lê valores legados; conferir a lista de variáveis depois                         |
| R3  | Chamador raro fora da janela de 24 h usando `anon`/`service_role` como token                                       | baixa (já recusado no `apikey` desde a Etapa B)                   | logs depois da Etapa B sem nenhum 401                                                      |
| R4  | Reversão não testada                                                                                               | —                                                                 | executar no TESTE (dados descartáveis); registrar o resultado antes de repetir em produção |

## 5. Premissa e o que não foi verificado

**Premissa:** o gateway do Supabase, ao receber `sb_publishable`/`sb_secret`, cria um JWT
interno de curta duração ("mints a temporary, short-lived JWT"). A documentação não diz
com qual chave. Pela documentação ("no longer are based on the JWT signing key") e pelo
fato de a Supabase recomendar a revogação como passo normal, o esperado é que não seja a
HS256. **NÃO VERIFICADO na prática.** É exatamente o que o teste pós-revogação confirma
em minutos.

Também **NÃO VERIFICADO**:

- R1;
- o comportamento da integração da Vercel;
- se as chaves legadas podem ser reativadas depois da revogação;
- cópias do segredo fora da Vercel.

## 6. Condições recomendadas para executar (se autorizado)

1. Somente no TESTE (`imperiosofas` / `qsafyqsskwbjnailgoev`), conferido antes.
2. A Etapa B já está ativa há mais de 1 h 15 min. A documentação pede esperar pelo menos a
   validade do token (1 h) mais 15 min.
3. Ação única: Settings → JWT Keys → "Previously used keys" → HS256 → menu "⋮" → **Revoke**.
   **Não** criar standby, **não** rotacionar a ECC, **não** mexer nas chaves `sb_*`.
4. Validar em seguida:
   - E2E QA (92 checks) e QA de fluxos (47) Local→TESTE;
   - smoke do staging, CEP e webhook 401;
   - cron de 5 min `succeeded`;
   - `edge_logs` sem 401/403 inesperados, incluindo as chamadas `supabase_admin`.
5. Critério de parada: qualquer falha → registrar e seguir a recuperação da §2.10 (standby →
   promover), aceitando o efeito colateral, ou acionar o suporte da Supabase.
6. Depois, com autorização separada: apagar as variáveis do `z28b` e o stub
   `email-password-mfa`.

## 7. Execução da Etapa C (27/11/2026)

**Autorização:** do responsável, exclusivamente no Supabase TESTE.

### Antes da alteração (16:25 UTC)

| Conferência           | Resultado                                                                                                                                                                                         |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Projeto               | `imperiosofas` / `qsafyqsskwbjnailgoev` / us-east-1 (Settings → General)                                                                                                                          |
| Chave ativa           | **Current = ECC (P-256)** `ceef17a8-…`                                                                                                                                                            |
| Chave alvo            | Previous = HS256 (Shared Secret) `e2e4ef9f-…` (criada e rotacionada em 23/09/2026)                                                                                                                |
| API Keys              | 1 publicável "default", 1 secreta "default"; legadas `anon`/`service_role` desativadas (Etapa B)                                                                                                  |
| Auth                  | `JWT_EXP` 3600 s; 5 sessões (mais antiga 23/10)                                                                                                                                                   |
| Recuperação preparada | menu da chave mostra "Move to standby key" e "Revoke key"; após revogar: linha da chave revogada → "Move to standby key" (e, só se indispensável, promovê-la — volta a ser a chave de assinatura) |

### Ação

JWT Keys → HS256 "Previous" → "⋮" → **Revoke key**. O diálogo avisou: "This key will no
longer be trusted". A confirmação foi feita digitando o ID da chave (`e2e4ef9f-…`), conferido
como o da HS256 e não o da ECC → "Yes, revoke this signing key".

**Horário da revogação: 27/11/2026 ~16:25:35 UTC (13:25 BRT).**

**Depois, painel recarregado:**

- Current = **ECC (P-256)** `ceef17a8-…`, inalterada.
- "Previously used keys": nenhuma.
- "Revoked keys": HS256 `e2e4ef9f-…`, "no longer used to verify or sign JWTs".

**Não alterado:**

- chave ECC;
- chaves `sb_publishable`/`sb_secret` (continuam 1 + 1, mesmos prefixos);
- nenhuma chave nova criada, nenhuma rotação;
- banco, migrations e Edge Functions;
- projeto `imperio-sofas-z28b`;
- Vercel (nenhuma ação minha);
- código e branches.

Nada foi commitado nem publicado.

### Testes após a revogação

| Área pedida                   | Teste                                                                                                                                                  | Ambiente              | Resultado                                                                                        |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------- | ------------------------------------------------------------------------------------------------ |
| Suíte QA completa             | E2E QA, 9 specs                                                                                                                                        | Local→TESTE           | **92 PASS / 0 FAIL** (5,8 min); limpeza sem resíduo (pedidos 2/2, produtos 63/63, estoque igual) |
| Fluxos cliente e admin        | QA de fluxos, 2 specs                                                                                                                                  | Local→TESTE           | **47 PASS / 0 FAIL** (1,6 min); estoque e preço restaurados                                      |
| Login, sessões, permissões    | login, senha errada, login antes de confirmar e-mail bloqueado, sessão expirada, cliente barrado no admin (403)                                        | Local→TESTE           | OK                                                                                               |
| Catálogo, imagens, upload     | staging: páginas e produtos 200, 12 produtos em `/loja`, 4 imagens 200 `image/webp`, rota de mídia sem cache 200; QA upload OK e imagem falsa recusada | Staging + Local→TESTE | OK                                                                                               |
| Favoritos e carrinho          | QA (favoritar, adicionar, quantidade, duplo clique); staging `/api/cart/summary` 200                                                                   | Local→TESTE + Staging | OK                                                                                               |
| Checkout e pedidos            | QA (retirada, pendente, pagamento simulado, histórico, admin de pedidos, reembolso)                                                                    | Local→TESTE           | OK                                                                                               |
| Cron de expiração             | `cron.job_run_details` 16:30:00 UTC (primeira após a revogação)                                                                                        | TESTE                 | **succeeded**                                                                                    |
| CEP                           | `/api/logistics/cep?cep=01310100`                                                                                                                      | Staging               | encontrado                                                                                       |
| Smoke do staging              | 15 rotas: públicas 200, protegidas 307 → login, inexistentes 404; webhook sem assinatura 401                                                           | Staging               | OK                                                                                               |
| Logs do Supabase              | `edge_logs` desde 16:25:35, filtrando não-2xx e HS256                                                                                                  | TESTE                 | nenhum erro de assinatura, autenticação ou autorização inesperado (ver abaixo)                   |
| Integração Marketplace Vercel | painéis Vercel e Supabase                                                                                                                              | Vercel/Supabase       | instalada e conectada, **mas ressincronizou variáveis** (ver abaixo)                             |

**Logs:**

- As únicas respostas não-2xx são os casos negativos esperados das suítes: 3 × senha
  errada, 1 × e-mail não confirmado, 2 × 403 de cliente no admin, 1 × upload de imagem
  falsa.
- Nenhum `InvalidJWT`, nenhum 401.
- Os tokens de usuário continuam **ES256**.
- **Risco R1 resolvido:** as chamadas internas `supabase_admin` (HS256,
  `/admin/v1/network-bans`) continuaram com **200** depois da revogação. A plataforma usa
  um segredo interno próprio, não a chave do projeto.

**Falhas:** nenhuma em serviço. **Recuperação: não foi necessária.**

### Achado: a integração Supabase ↔ Vercel recriou variáveis no staging

Lista de variáveis do projeto `imperio-sofas` (staging), lida às ~16:28 UTC, só nomes:

| Variável (Production)                                                                                          | Rótulo na Vercel | Quando (≈ UTC)                         | Situação do valor                                                                                            |
| -------------------------------------------------------------------------------------------------------------- | ---------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`                              | "Added 42m ago"  | ~15:46–15:47 (logo após a **Etapa B**) | chaves JWT HS256 → **sem efeito** desde a Etapa C                                                            |
| `SUPABASE_JWT_SECRET`                                                                                          | "Updated 2m ago" | ~16:26 (logo após a **Etapa C**)       | segredo HS256 **revogado** → sem efeito                                                                      |
| `POSTGRES_URL`, `POSTGRES_PRISMA_URL`, `POSTGRES_URL_NON_POOLING`, `POSTGRES_PASSWORD`, `POSTGRES_POOLER_HOST` | "Updated 2m ago" | ~16:26                                 | **credenciais do banco TESTE válidas** — exposição volta a existir                                           |
| `SUPABASE_PROJECT_REF`                                                                                         | "Updated 2m ago" | ~16:26                                 | identificador, não secreto                                                                                   |
| `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`                                                              | "Updated 2m ago" | ~16:26                                 | reescritas; o Supabase continua com 1 chave de cada, mesmos prefixos → mesmo valor esperado (valor não lido) |

O painel do Supabase diz que ele "keeps environment variables up to date in each connected
Vercel project". As mudanças de chave das Etapas B e C dispararam a sincronização. As
variáveis apagadas nas etapas anteriores (A e `POSTGRES_*` de 26/11) **foram recriadas**.

**Impacto agora:**

- O deployment ativo (`76aee25`, "Redeploy of 9eNkvNnKE") usa as variáveis do momento do
  build. A Vercel aplica mudanças só no próximo deploy, por isso o site está igual e os
  testes passaram.
- O código não lê nenhuma das variáveis recriadas, exceto `SUPABASE_SECRET_KEY` (mesma chave).
- **Risco real reaberto:** `POSTGRES_PASSWORD`/`POSTGRES_URL*` voltam a expor a senha do
  banco TESTE a quem acessa o time da Vercel.
- As chaves HS256 recriadas não têm mais poder.
- `imperio-sofas-z28b`: **não conferido** (instrução de não tocar). A integração diz ter 1
  projeto conectado (`imperio-sofas`), então não deve ter sido afetado.

**Por instrução, nada foi corrigido nesta etapa.** Recomendações para decisão:

1. Desligar a sincronização para o staging, desconectando a "project connection"
   `imperio-sofas` no Supabase (Settings → Integrations → Vercel), e manter as variáveis à
   mão.
2. Só então apagar de novo as variáveis legadas e as `POSTGRES_*`.
3. Trocar a senha do banco TESTE.

### Riscos residuais após a Etapa C

| Risco                                                                    | Situação                                                 |
| ------------------------------------------------------------------------ | -------------------------------------------------------- |
| JWT forjado com o segredo HS256 / `service_role` legada                  | **eliminado** (chave revogada)                           |
| Credenciais do banco TESTE na Vercel staging (recriadas pela integração) | **aberto** — ver recomendações acima                     |
| Integração reescreve variáveis a cada mudança de chave                   | **aberto** — decidir manter ou desconectar               |
| Cópias de segredos no `imperio-sofas-z28b` (MP, Bling, Resend etc.)      | aberto; a `service_role` de lá perdeu o efeito           |
| Edge Function stub com "Verify JWT with legacy secret"                   | agora recusaria tudo; sem uso — apagar quando autorizado |
| Reversão da revogação                                                    | não testada (não foi necessária)                         |
