import { NextResponse, type NextRequest } from "next/server";
import { fetchPayment } from "../../../../features/checkout/mercadopago-client";
import { verifyMercadoPagoSignature } from "../../../../features/checkout/mercadopago-signature";
import { getPaymentConfig } from "../../../../features/checkout/payment-service";
import { applyProviderPayment } from "../../../../features/checkout/payment-reconcile";

export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 16_384;

function respond(status: number, body: Record<string, unknown> = {}) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

/**
 * Mercado Pago notification. The signed id is only a pointer: the payment is
 * fetched from the provider API with our credentials, so a forged body cannot
 * change an order. Replays are absorbed by the database (provider + event id).
 */
export async function POST(request: NextRequest) {
  const config = getPaymentConfig();
  if (config.status !== "ready" || config.provider !== "mercadopago")
    return respond(503);

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return respond(413);
  let body: { type?: unknown; data?: { id?: unknown } } = {};
  try {
    body = raw ? JSON.parse(raw) : {};
  } catch {
    return respond(400);
  }

  const dataId =
    request.nextUrl.searchParams.get("data.id") ??
    (body.data?.id !== undefined ? String(body.data.id) : null);
  const valid = verifyMercadoPagoSignature({
    secret: config.webhookSecret,
    signatureHeader: request.headers.get("x-signature"),
    requestId: request.headers.get("x-request-id"),
    dataId,
  });
  if (!valid) {
    // No signature or body content is logged, only what is needed to debug.
    console.warn("mercadopago webhook: invalid signature", {
      hasSignature: Boolean(request.headers.get("x-signature")),
      hasRequestId: Boolean(request.headers.get("x-request-id")),
      hasDataId: Boolean(dataId),
    });
    return respond(401);
  }

  const type = request.nextUrl.searchParams.get("type") ?? body.type;
  if (type !== "payment" || !dataId) return respond(200, { ignored: true });

  const payment = await fetchPayment(config, dataId);
  if (!payment) return respond(502);

  const result = await applyProviderPayment(payment, {
    source: "webhook",
    expectedCollectorId: config.expectedCollectorId,
  });
  if (result.kind === "ignored") return respond(200, { ignored: true });
  if (result.kind === "unavailable") return respond(503);
  // A failure here must be retried by the provider.
  if (result.kind === "error") return respond(500);
  const outcome = result.outcome;
  return respond(200, { outcome });
}
