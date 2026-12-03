// Pure builder for the store notification about a new delivery quote request.
// No I/O so it can be unit tested. LGPD: it never carries the customer's
// e-mail, phone or street address; the admin page has them.

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export type QuoteRequestedStoreEmailData = {
  quoteId: string;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  floor: number | null;
  items: { name: string; quantity: number }[];
};

function formatPostalCode(value: string | null) {
  const digits = (value ?? "").replace(/\D/g, "");
  return digits.length === 8
    ? `${digits.slice(0, 5)}-${digits.slice(5)}`
    : null;
}

export function buildQuoteRequestedStoreEmail(
  data: QuoteRequestedStoreEmailData,
  appUrl: string,
) {
  const adminUrl = new URL("/admin/entregas/solicitacoes", appUrl).toString();
  const place = [data.city, data.state].filter(Boolean).join("/");
  const cep = formatPostalCode(data.postalCode);
  const lines: string[] = [`Referência: ${data.quoteId.slice(0, 8)}`];
  if (place) lines.push(`Destino: ${place}`);
  if (cep) lines.push(`CEP: ${cep}`);
  if (data.floor !== null) lines.push(`Andar: ${data.floor}`);
  const itemLines = data.items.map((i) => `${i.quantity}x ${i.name}`);

  const subject = "Nova cotação de frete aguardando resposta";
  const text = [
    "Um cliente solicitou uma cotação de frete.",
    "",
    ...lines,
    ...(itemLines.length
      ? ["", "Itens:", ...itemLines.map((l) => `- ${l}`)]
      : []),
    "",
    "Responda em até 24 horas.",
    `Abrir solicitações: ${adminUrl}`,
  ].join("\n");

  const e = escapeHtml;
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#222">
<p>Um cliente solicitou uma cotação de frete.</p>
<p>${lines.map(e).join("<br>")}</p>
${
  itemLines.length
    ? `<p>Itens:</p><ul>${itemLines.map((l) => `<li>${e(l)}</li>`).join("")}</ul>`
    : ""
}
<p><strong>Responda em até 24 horas.</strong></p>
<p><a href="${e(adminUrl)}">Abrir solicitações de entrega</a></p>
</div>`;

  return { subject, html, text, adminUrl };
}
