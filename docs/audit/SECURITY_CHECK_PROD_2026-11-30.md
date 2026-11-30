# Verificação de segurança da produção — 30/11/2026

Alvo: `https://imperio-sofas-prod.vercel.app` + Supabase `lylzxzyzsfxqnslqhamz`, checkout
desligado. Testes de ataque sem credenciais contra a produção; testes entre contas no TESTE
(mesmas 42 migrações). Nenhum dado da produção foi alterado.

## Resultado

**Nenhuma falha crítica, alta ou média encontrada.**

| Área                                       | Teste                                                                                                    | Resultado                                                                                                                       |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| 21 páginas `/admin/*` sem login            | inclusive com UUID inventado                                                                             | todas 307 → `/conta?next=…`                                                                                                     |
| APIs de relatório do admin                 | `analytics.xlsx`, `sales.xlsx`                                                                           | 401                                                                                                                             |
| Conta, carrinho, checkout, `/pedido/[id]`  | UUID inventado, `1`, injeção SQL na URL                                                                  | 307 → login                                                                                                                     |
| Webhook / cron                             | sem assinatura / token falso                                                                             | 503 (pagamento e cron não configurados na produção)                                                                             |
| CEP                                        | `abc`, `<script>`                                                                                        | 400                                                                                                                             |
| Rota de fotos                              | `../`, `%2e%2e`, outro prefixo, arquivo inexistente                                                      | 403/404                                                                                                                         |
| Redirecionamento aberto                    | `next=https://evil.com`, `//evil.com`                                                                    | não redireciona; valor não refletido; coberto por `tests/auth-return-to.test.mjs`                                               |
| Arquivos sensíveis                         | `.env`, `.git/config`, `package.json`, `supabase/config.toml`, `.vercel/…`                               | 404/403                                                                                                                         |
| Segredos no JavaScript público             | 11 arquivos de `/_next/static`                                                                           | só a chave publicável; `sb_secret_` aparece apenas no código da biblioteca que a recusa                                         |
| API do banco com a chave pública           | leitura das 27 tabelas `public`                                                                          | todas 401 `42501`; controle (RPC pública) 200                                                                                   |
| Escrita anônima                            | ligar checkout, virar admin, editar produto/variação/estoque, apagar pedidos, upload no bucket           | todas negadas                                                                                                                   |
| Esquema                                    | OpenAPI do PostgREST com a chave pública                                                                 | sem tabelas nem funções listadas                                                                                                |
| Funções executáveis por anônimo            | `has_function_privilege('anon', …)`                                                                      | só 7 leituras públicas do catálogo                                                                                              |
| Funções `admin_*` (29)                     | corpo da função                                                                                          | todas checam `catalog_admins` (direta ou indiretamente)                                                                         |
| Bucket `catalog-images`                    | listar/baixar com a chave pública                                                                        | só fotos de produtos **publicados** (53 pastas = 53 publicados); rascunhos invisíveis                                           |
| Entre contas (`probe-db-authz.cjs`, TESTE) | 208 verificações: ler/alterar/apagar dados de outro cliente, se promover a admin, funções só do servidor | **0** acessos indevidos; dados do outro cliente intactos; limpeza total                                                         |
| Página de pedido de outro cliente          | `scripts/audit/qa/logged-flow.spec.cjs` §F                                                               | não visível (fluxos 47/0 em 30/11)                                                                                              |
| Cabeçalhos                                 | `/`, `/loja`, `/conta`, API                                                                              | HSTS, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `nosniff`, Referrer/Permissions-Policy, `no-store`, sem `X-Powered-By` |
| Robôs                                      | rajada de requisições automatizadas                                                                      | a Vercel passou a exigir o "Security Checkpoint"                                                                                |
| Supabase Security Advisor                  | produção                                                                                                 | 0 erros; 56 avisos de `SECURITY DEFINER` (intencionais, verificados acima); 1 de senhas vazadas (só no Pro)                     |

## Riscos baixos e recomendações (não bloqueiam)

1. CSP sem `script-src` (já registrado, P3).
2. Cookie de sessão do Supabase legível por JavaScript (padrão do `@supabase/ssr`, P3).
3. "Leaked password protection" desligada — ligar ao assinar o Supabase Pro.
4. `SUPABASE_SECRET_KEY` e `RESEND_API_KEY` sem a marca Sensitive na Vercel — recriar na
   próxima rotação.
5. Sem proteção da branch `main` (push publica a produção) e contas sem 2FA.
6. `robots.txt` da URL `*.vercel.app` de produção permite indexação antes da abertura —
   avaliar `noindex` até o domínio final.
7. Sem CAPTCHA no cadastro e sem regra de rate limit no Vercel Firewall para `/api/logistics/cep`
   (o Supabase já limita login/cadastro: 30 por 5 min por IP).
