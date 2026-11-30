# Auditoria de lançamento — Império Sofás (30/11/2026)

Objetivo: listar **tudo** o que falta para abrir a loja em produção, separando o que
**bloqueia** a primeira venda do que pode ficar para depois. Fontes: código atual
(`ffc7089`), `GO_LIVE_CHECKLIST.md`, `PRODUCTION_SETUP_RUNBOOK.md`,
`INDEPENDENT_PRODUCTION_REVIEW.md`, `PRE_LAUNCH_AUDIT.md`, `REMAINING_TASKS.md`,
`BUG_TRACKING.md`, `CATALOG_IMPORT_GUIDE.md`, `checkout/decisoes-do-cliente.md` e a
regressão de hoje (QA 92/0, fluxos 47/0).

> **Correção (30/11, após revisar toda a conversa de 26/10–27/11):** já estão resolvidos e
> **não** devem ser perguntados de novo: dados da empresa e revisão jurídica; Resend
> (domínio `imperiosofas.com.br` verificado, SMTP do Supabase e `RESEND_API_KEY` na Vercel);
> Mercado Pago com credenciais de **teste** da aplicação "Pagamentos Site Império — Checkout
> Pro" já na Vercel e testadas; 12 cidades atendidas; regras de frete (um por fornecedor,
> andar uma vez por endereço, cotação de 24 h, cotação manual respondida pela loja, frete
> grátis fica para depois); prazos Valle/Mundial e retirada no galpão; acesso ao DNS no
> Registro.br autorizado pelo cliente; NF-e no Bling, manual no início; estoque 10
> provisório por decisão sua. O que realmente continua em aberto está na mensagem de
> 30/11 e resume-se a: credenciais **de produção** do MP + collector id, parcelas/juros,
> desconto no Pix, boleto, estoque real, endereço final da loja (subdomínio ou no lugar da
> landing) e quem opera o admin.

## 0. Resposta curta

- **O código está pronto para vender.** Catálogo, carrinho, checkout, Mercado Pago,
  webhook, estoque, retirada, cotação de frete, e-mails, admin, termos e políticas
  existem e passaram nos testes. Nenhum P0/P1 de código aberto.
- **O que impede a venda é externo:** conta Mercado Pago de produção, ambiente de
  produção (Supabase + Vercel pagos), e-mail verificado, estoque real e domínio.
  Nenhum deles se resolve escrevendo código.
- **Dá para abrir amanhã** se os itens da §1 chegarem até amanhã de manhã. O item
  que mais costuma atrasar é o **Mercado Pago de produção** (verificação da conta pelo
  MP). Sem ele, não há como receber.
- **A lista para de crescer aqui:** tudo o que não está na §1 ou na §2 vai para a §5
  (depois do lançamento) e não bloqueia.

## 1. Bloqueia o lançamento — só você ou o cliente podem fazer

| #   | Item                                                                                                                                                                                                   | Quem             | Tempo                                 | Sem isso…                                       |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------- | ------------------------------------- | ----------------------------------------------- |
| 1   | **Mercado Pago de produção**: conta verificada; chave Pix cadastrada na conta; `Access Token` de produção; webhook de produção (evento Pagamentos) e sua assinatura secreta; user id da conta          | Cliente (+ você) | 30 min se a conta já estiver aprovada | não recebe pagamento                            |
| 2   | **Estoque real por SKU** (hoje é 10 provisório em tudo) e confirmação de **quais produtos entram** (53 publicados + 10 rascunhos no TESTE) e dos preços                                                | Cliente          | 1–2 h                                 | vende o que não tem                             |
| 3   | **Parcelamento e boleto/Pix**: até quantas vezes, com ou sem juros; aceitar boleto? (a reserva dura 30 min; o boleto leva 1–3 dias)                                                                    | Cliente          | decisão                               | pagamento tardio vira estorno manual            |
| 4   | **Frete**: quem responde as cotações de entrega, em quanto tempo e em que horário (a entrega é por cotação manual; a retirada é automática)                                                            | Cliente          | decisão                               | pedido de entrega fica parado                   |
| 5   | **Nota fiscal**: quem emite e como, desde o 1º pedido (Bling manual ou contador), incluindo o fluxo quando o fornecedor entrega direto (entrega futura ou conta e ordem). O sistema **não emite NF-e** | Cliente          | decisão                               | venda irregular                                 |
| 6   | **Vercel Pro** no time "Imperio Sofas" (o Hobby não permite uso comercial e a cota de imagens acaba em dias) + alerta de gasto                                                                         | Você             | 10 min                                | loja sem fotos / fora dos termos                |
| 7   | **Supabase de produção** em plano pago (backup, sem pausa) — ver a decisão da §3                                                                                                                       | Você             | 15 min                                | risco de perder pedidos                         |
| 8   | **Resend**: domínio `imperiosofas.com.br` verificado (registros DNS) e chave de produção                                                                                                               | Você (+ DNS)     | 30 min + DNS                          | cliente sem confirmação de pedido e de cadastro |
| 9   | **Domínio**: a loja substitui a landing em `www.imperiosofas.com.br` ou vai para `loja.imperiosofas.com.br`? Horário do corte                                                                          | Você + cliente   | decisão                               | não há endereço                                 |
| 10  | **2FA** nas contas Vercel, GitHub, Supabase, Mercado Pago e Resend                                                                                                                                     | Você + cliente   | 20 min                                | quem invadir uma conta controla a loja          |
| 11  | **Compra real de valor baixo + estorno**, feita pelo cliente depois do deploy                                                                                                                          | Cliente + você   | 20 min                                | lança sem prova de que o dinheiro entra         |

## 2. Bloqueia o lançamento — eu faço, com o seu acesso e autorização

| #   | Item                                                                                                                                                                                 | Tempo  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| 1   | Preparar o banco de produção conforme a decisão da §3 (migrações, Auth com os mesmos limites de tentativas do TESTE, URLs, bucket privado, admin, logística conferida)               | 1–2 h  |
| 2   | Levar o catálogo para a produção (só no caminho limpo da §3: script de cópia TESTE → produção, com dry-run) e aplicar o estoque real                                                 | 2–4 h  |
| 3   | Cadastrar e conferir as variáveis de produção (`APP_ENV=production`, `INTEGRATION_MODE=live`, `MP_ENV=live`, collector id, Resend, `CRON_SECRET`) e rodar `npm run check:production` | 30 min |
| 4   | Push do `staging` (2 commits de docs), deploy de produção, smoke test na URL de produção                                                                                             | 30 min |
| 5   | Homologar os e-mails de verdade (cadastro, pedido, pagamento) numa caixa real — **nunca foram entregues em ambiente hospedado**                                                      | 30 min |
| 6   | Validar o webhook completo no ambiente hospedado com a compra real (§1.11) e conferir estoque, status e e-mail                                                                       | junto  |
| 7   | Ligar o checkout (`commerce_settings.checkout_enabled = true`) só depois de tudo verde — é também o botão de emergência                                                              | 1 min  |
| 8   | Corte do domínio com a landing preservada (anotar a configuração atual antes; não apagar o projeto da landing)                                                                       | 30 min |
| 9   | Proteção da branch `main` (você é admin do GitHub; eu passo o passo a passo)                                                                                                         | 10 min |
| 10  | Teste em Safari (iPhone) e Chrome (Android) reais, feito por você no celular, no fluxo de compra                                                                                     | 20 min |

## 3. Decisão que define o prazo: qual banco vira produção

| Caminho                                             | Como                                                                                                                                                             | Prós                                                                         | Contras                                                                                                                                                                                                      | Prazo        |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------ |
| **A. Promover o TESTE a produção**                  | Assinar Pro no projeto `qsafyqsskwbjnailgoev`, rotacionar a chave secreta, limpar dados de teste (2 pedidos, contas de QA), parar de usar esse banco para testes | catálogo, fotos, logística, Auth/SMTP e admin **já estão lá**; o mais rápido | região **us-east-1** (mais lento para o Brasil; funções da Vercel ficariam em `iad1`); histórico de testes e de chaves expostas (todas já revogadas ou trocadas); fica sem ambiente de teste até criar outro | **amanhã**   |
| **B. Projeto novo em São Paulo** (o plano original) | Criar projeto Pro, aplicar 42 migrações, configurar Auth/SMTP/URLs, admin, copiar o catálogo com um script novo (dry-run antes), estoque real                    | banco limpo, perto do cliente, TESTE continua para testes                    | precisa do **script de cópia do catálogo, que não existe** (ou recadastrar 63 produtos no admin); mais etapas para dar errado                                                                                | **2–3 dias** |

Se o prazo é amanhã, o caminho realista é o **A**, com a migração para São Paulo
planejada para depois. Se puder esperar 2–3 dias, o **B** é mais limpo.

## 4. O que já está pronto (não precisa fazer de novo)

- Loja: home/landing, `/loja`, categorias, produto, busca, favoritos, avaliações,
  carrinho, 404 reais, rodapé legal.
- Conta: cadastro, confirmação por e-mail, login, recuperação e troca de senha (com
  senha atual), pedidos, endereços.
- Checkout: preço, frete e estoque recalculados no servidor, reserva de estoque com
  expiração automática (`pg_cron`, 30 min), idempotência, aceite de termos,
  consentimento de WhatsApp, Mercado Pago Checkout Pro, webhook assinado com
  reprocessamento seguro, pagamento tardio, estorno registrado.
- Logística: fornecedores Valle e Mundial, 12 cidades, retirada no galpão, adicional
  por andar, cotação manual com validade de 24 h, um frete por fornecedor.
- Admin: produtos e fotos, estoque, pedidos, cotações, entregas, avaliações, analytics
  de catálogo, relatório de vendas, exportação XLSX.
- E-mails: pedido recebido, pagamento confirmado, desistência (com cópia para a loja).
- Jurídico: termos, trocas e devoluções, privacidade (revisão jurídica feita).
- Segurança: RLS em todas as tabelas, bucket privado, chaves legadas desativadas,
  HS256 revogada, integração Supabase↔Vercel desligada, dependências sem
  vulnerabilidades, nenhum segredo no Git.
- Testes: 92/0 e 47/0 hoje; pgTAP e CI verdes.
- Documentação: runbook, rollback, modelo de variáveis, checklist.

## 5. Depois do lançamento — NÃO bloqueia (lista congelada)

**Primeira semana (recomendado):**

- Monitoramento de erros (Sentry) e de disponibilidade (ex.: UptimeRobot no `/`,
  `/loja` e webhook). Até lá: olhar Vercel → Logs e `/admin/pedidos` todo dia.
- Reconciliação de pagamentos (botão "consultar pagamento" no admin + rotina diária).
  Até lá: conferir diariamente o painel do Mercado Pago contra `/admin/pedidos`.
- Rate limit no Vercel Firewall para `/api/logistics/cep` e CAPTCHA no cadastro.
- Alinhar os Termos: o prazo conta da confirmação do **pagamento**, não do pedido.
- LGPD: encarregado de dados (ou declaração de dispensa), retenção de logs por 6 meses
  (Marco Civil), operadores (Vercel/Supabase) e iframe do Google Maps na política.
- Bloquear um 2º pedido enquanto o 1º aguarda pagamento (QA-06).
- Preview do staging sem as credenciais do Mercado Pago (I-08).

**Depois:**

- E-mails de status (pronto para retirada, saiu para entrega, cancelado, reembolsado).
- Estorno pela API do Mercado Pago (hoje é no painel do MP + registro no admin).
- Bling/NF-e automática, cotação de frete automática, frete grátis.
- CSP com nonce, cookie de sessão HttpOnly, idade máxima do timestamp do webhook.
- Repositório privado, remoção da integração Supabase do time, projeto `z28b`
  (guarda cópias de segredos — apagar as variáveis ou o projeto).
- Performance (PERF-02/03/04), acessibilidade P3, visual (UX-04/05/11–14).
- Firefox, teste de carga, anonimização de conta, MFA obrigatório no admin.

## 6. Roteiro para amanhã (caminho A)

| Hora  | O quê                                                                                       | Quem          |
| ----- | ------------------------------------------------------------------------------------------- | ------------- |
| hoje  | Cliente: decisões §1.3–1.5 e §1.9; planilha de estoque real; credenciais MP (§1.1)          | Cliente       |
| hoje  | Você: Vercel Pro, Supabase Pro, 2FA, Resend (iniciar a verificação de DNS)                  | Você          |
| manhã | Limpar dados de teste, rotacionar a chave secreta, aplicar estoque real, conferir logística | Eu (com você) |
| manhã | Variáveis de produção, `check:production`, push e deploy, smoke test                        | Eu + você     |
| manhã | E-mails homologados numa caixa real                                                         | Eu + você     |
| tarde | Compra real + estorno; conferir webhook, estoque e e-mail                                   | Cliente + eu  |
| tarde | Ligar o checkout; corte do domínio; smoke no domínio final                                  | Eu + você     |
| noite | Divulgação restrita; acompanhar logs e pedidos                                              | Você          |

**Critério para abrir:** §1 e §2 completas, compra real aprovada e estornada com
e-mail entregue, checkout desligável pelo botão de emergência.

## 7. Conferência com as exigências de mercado (pesquisa de 30/11)

Pesquisa em fontes oficiais e de referência, comparada item a item com o projeto.
Resultado: **a pesquisa não criou bloqueador novo de código**; acrescentou dois detalhes à
§1 (Pix e NF-e) e um à §2 (Auth).

| Exigência                                                                                                                                                                            | Fonte                                  | No projeto                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nome empresarial, CNPJ, endereço físico e eletrônico visíveis no site                                                                                                                | Decreto 7.962/2013, art. 2º            | **OK**: rodapé com CNPJ e endereço; e-mail e WhatsApp                                                                                                           |
| Resumo do contrato antes da compra, confirmação imediata do pedido, arrependimento com confirmação                                                                                   | Decreto 7.962/2013, art. 4º            | **OK**: termos aceitos no checkout, e-mail de pedido com resumo, desistência com e-mail                                                                         |
| Arrependimento em 7 dias                                                                                                                                                             | CDC, art. 49                           | **OK**: termos e fluxo de desistência                                                                                                                           |
| Canal de contato do titular de dados (encarregado dispensável para pequeno porte)                                                                                                    | LGPD art. 41; Resolução CD/ANPD 2/2022 | **OK** (e-mail de dados pessoais); formalizar encarregado ou dispensa — §5                                                                                      |
| HTTPS obrigatório em produção; credenciais de produção ativadas no painel do MP                                                                                                      | Mercado Pago, "Subir em produção"      | HTTPS pela Vercel; ativação das credenciais é **§1.1**                                                                                                          |
| **Pix só aparece se a conta tiver chave Pix cadastrada**                                                                                                                             | Mercado Pago                           | **acrescentado à §1.1**: cadastrar a chave Pix na conta da empresa                                                                                              |
| Não confiar em retorno não autenticado; conferir o pagamento na API; recalcular total no servidor                                                                                    | OWASP, Payment Gateway Cheat Sheet     | **OK**: webhook assinado, pagamento buscado na API, conferência de valor/moeda/recebedor, preço recalculado no servidor                                         |
| Defesa contra roubo de conta (limite de tentativas no login, CAPTCHA, MFA)                                                                                                           | OWASP / guias 2026                     | limites nativos do Supabase Auth (configurados no TESTE) — **repetir na produção, §2.1**; CAPTCHA e MFA no admin — §5                                           |
| NF-e: quando o fornecedor entrega direto ao cliente, a operação costuma ser "entrega futura" ou "remessa por conta e ordem", com CFOPs próprios; DIFAL só em venda para outro estado | consultas SEFAZ-SP/RJ                  | **acrescentado à §1.5**: o contador define o fluxo da Valle e da Mundial. As 12 cidades atendidas são de SP, então DIFAL não deve se aplicar hoje               |
| Qualidade da integração do MP (campos recomendados)                                                                                                                                  | Mercado Pago                           | já envia `external_reference`, `notification_url`, `statement_descriptor`, e-mail do comprador, expiração; descrição/categoria dos itens são boas práticas — §5 |

Fontes: [Decreto 7.962/2013](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2013/decreto/d7962.htm) ·
[Mercado Pago — Subir em produção](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro-orders/go-to-production) ·
[Resolução CD/ANPD 2/2022](https://www.normasbrasil.com.br/norma/resolucao-2-2022_426801.html) ·
[OWASP — Third Party Payment Gateway Integration](https://cheatsheetseries.owasp.org/cheatsheets/Third_Party_Payment_Gateway_Integration_Cheat_Sheet.html) ·
[SEFAZ-SP — Resposta à Consulta 34072/2026](https://legislacao.fazenda.sp.gov.br/Paginas/RC34072_2026.aspx)
