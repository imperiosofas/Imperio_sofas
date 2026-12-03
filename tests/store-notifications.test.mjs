import assert from "node:assert/strict";
import test from "node:test";
import { buildQuoteRequestedStoreEmail } from "../src/features/email/store-notification-content.ts";

const data = {
  quoteId: "11111111-2222-3333-4444-555555555555",
  city: "Taubaté",
  state: "SP",
  postalCode: "12071500",
  floor: 3,
  items: [{ name: "Sofá <script>alert(1)</script>", quantity: 2 }],
};

test("quote store e-mail has subject, 24h reminder, location and admin link", () => {
  const mail = buildQuoteRequestedStoreEmail(data, "https://loja.example.com");
  assert.equal(mail.subject, "Nova cotação de frete aguardando resposta");
  for (const body of [mail.html, mail.text]) {
    assert.match(body, /Responda em até 24 horas/);
    assert.match(body, /Taubaté\/SP/);
    assert.match(body, /12071-500/);
    assert.match(body, /Andar: 3/);
    assert.match(
      body,
      /https:\/\/loja\.example\.com\/admin\/entregas\/solicitacoes/,
    );
  }
});

test("quote store e-mail escapes HTML in item names", () => {
  const mail = buildQuoteRequestedStoreEmail(data, "https://loja.example.com");
  assert.ok(!mail.html.includes("<script>"));
  assert.match(mail.html, /&lt;script&gt;/);
});

test("quote store e-mail carries no customer contact data", () => {
  const mail = buildQuoteRequestedStoreEmail(data, "https://loja.example.com");
  assert.ok(!/@/.test(mail.text));
  assert.ok(!/@/.test(mail.html));
});
