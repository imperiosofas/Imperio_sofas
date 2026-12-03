import assert from "node:assert/strict";
import test from "node:test";
import {
  buildOrderEmail,
  escapeHtml,
} from "../src/features/email/order-email-content.ts";

const seller = {
  legalName: "Império Valle Móveis Ltda.",
  tradeName: "Império Sofás",
  cnpj: "42.046.387/0001-67",
  address:
    "Avenida Cinderela, nº 2011, Jardim Gurilândia, Taubaté/SP, CEP 12071-500",
  phone: "(12) 99218-0333",
  email: "imperiosofas20@gmail.com",
};

const order = {
  id: "11111111-2222-3333-4444-555555555555",
  number: 1042,
  customerName: "Maria <script>alert(1)</script> Silva",
  itemsCents: 79800,
  freightCents: 15000,
  floorCents: 2000,
  totalCents: 96800,
  paymentExpiresAt: "2026-11-18T15:30:00Z",
  paidAt: "2026-11-18T15:10:00Z",
  deliveryAddress: "Rua A, 10 - Centro - Taubaté/SP - CEP 12000-000 - 2º andar",
  termsVersion: "2026-10-30",
  withdrawalRequestedAt: "2026-11-20T10:00:00Z",
  withdrawalReason: null,
  groups: [
    {
      supplierName: "Vale",
      mode: "delivery",
      pickupLabel: null,
      leadMin: 7,
      leadMax: 7,
      items: [
        {
          name: "Poltrona Josy",
          quantity: 2,
          unitCents: 39900,
          lineCents: 79800,
        },
      ],
    },
  ],
};

test("created e-mail carries the contract summary and seller identification", () => {
  const {
    subject,
    html,
    text: raw,
  } = buildOrderEmail("created", order, seller, "https://loja.example/");
  const text = raw.replace(/ /g, " ");
  assert.match(subject, /pedido nº 1042/);
  for (const piece of [
    "Poltrona Josy",
    "R$ 798,00",
    "R$ 150,00",
    "R$ 20,00",
    "R$ 968,00",
    "até 7 dias úteis",
    "CNPJ 42.046.387/0001-67",
    "versão aceita: 2026-10-30",
    "https://loja.example/pedido/" + order.id,
    "Desistir da compra",
  ])
    assert.ok(text.includes(piece), piece);
  assert.ok(html.includes("https://loja.example/termos"));
});

test("customer-provided text is escaped in HTML", () => {
  const { html } = buildOrderEmail(
    "paid",
    order,
    seller,
    "https://loja.example",
  );
  assert.ok(!html.includes("<script>"));
  assert.equal(
    escapeHtml(`<a href="x">'&`),
    "&lt;a href=&quot;x&quot;&gt;&#39;&amp;",
  );
});

test("paid and withdrawal e-mails say what happened", () => {
  assert.match(
    buildOrderEmail("paid", order, seller, "https://x").text,
    /Pagamento confirmado/,
  );
  const w = buildOrderEmail("withdrawal", order, seller, "https://x");
  assert.match(w.subject, /Desistência registrada/);
  assert.match(
    w.text,
    /devolução integral dos valores pagos, inclusive o frete/,
  );
});

const statusKinds = [
  ["ready_for_pickup", /pronto para retirada/],
  ["out_for_delivery", /saiu para entrega/],
  ["delivered", /conclu[ií]d[ao]/],
  ["cancelled", /cancelado/],
  ["refunded", /estorno/i],
];

test("status e-mails have a subject and say what happened", () => {
  for (const [kind, phrase] of statusKinds) {
    const mail = buildOrderEmail(kind, order, seller, "https://loja.example");
    assert.match(mail.subject, /1042/, kind);
    assert.match(mail.subject, /Império Sofás$/, kind);
    assert.match(mail.subject + mail.text, phrase, kind);
    assert.ok(mail.text.includes("https://loja.example/pedido/" + order.id));
    assert.ok(mail.text.includes("CNPJ 42.046.387/0001-67"), kind);
    assert.ok(mail.html.includes("https://loja.example/termos"), kind);
  }
});

test("status e-mails escape customer and product names in HTML", () => {
  const hostile = {
    ...order,
    groups: [
      {
        ...order.groups[0],
        supplierName: "<script>x</script>",
        items: [{ ...order.groups[0].items[0], name: "<script>y</script>" }],
      },
    ],
  };
  for (const [kind] of statusKinds) {
    const { html } = buildOrderEmail(kind, hostile, seller, "https://x");
    assert.ok(!html.includes("<script>"), kind);
    assert.ok(html.includes("&lt;script&gt;y&lt;/script&gt;"), kind);
  }
});

test("pickup e-mail uses the pickup address or says the store will confirm", () => {
  const pickup = (label) => ({
    ...order,
    groups: [{ ...order.groups[0], mode: "pickup", pickupLabel: label }],
  });
  const withAddress = buildOrderEmail(
    "ready_for_pickup",
    pickup("Loja Taubaté <b>"),
    seller,
    "https://x",
  );
  assert.ok(withAddress.text.includes("Retirar em: Loja Taubaté <b>"));
  assert.ok(withAddress.html.includes("Loja Taubaté &lt;b&gt;"));
  const without = buildOrderEmail(
    "ready_for_pickup",
    pickup(null),
    seller,
    "https://x",
  );
  assert.match(without.text, /A loja vai confirmar com você o endereço/);
  assert.ok(!/Retirar em:/.test(without.text));
});

test("delivered e-mail distinguishes pickup from delivery", () => {
  assert.match(
    buildOrderEmail("delivered", order, seller, "https://x").text,
    /A entrega do seu pedido nº 1042 foi concluída/,
  );
  const pickup = {
    ...order,
    groups: [{ ...order.groups[0], mode: "pickup", pickupLabel: null }],
  };
  assert.match(
    buildOrderEmail("delivered", pickup, seller, "https://x").text,
    /A retirada do seu pedido nº 1042 foi concluída/,
  );
});

test("status updates omit totals and lead time; partial orders say so", () => {
  const mail = buildOrderEmail("out_for_delivery", order, seller, "https://x");
  assert.ok(!mail.text.includes("Total:"));
  assert.ok(!mail.text.includes("Prazo:"));
  assert.ok(!mail.text.includes("Os demais itens"));
  const partial = buildOrderEmail(
    "out_for_delivery",
    { ...order, partial: true },
    seller,
    "https://x",
  );
  assert.match(partial.text, /Os demais itens do pedido podem ter andamento/);
  const refunded = buildOrderEmail("refunded", order, seller, "https://x");
  assert.ok(refunded.text.replace(/ /g, " ").includes("R$ 968,00"));
  assert.ok(!refunded.text.includes("Desistir da compra"));
});
