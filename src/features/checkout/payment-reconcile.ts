import "server-only";

import { after } from "next/server";
import { createSupabaseServiceClient } from "../../lib/supabase/service";
import { sendOrderEmail } from "../email/order-emails";
import type { MercadoPagoPayment } from "./mercadopago-client";
import {
  providerEventId,
  validateProviderPayment,
  type PaymentRejection,
} from "./mercadopago-map";

export type ApplyPaymentSource = "webhook" | "admin";

export type ApplyPaymentResult =
  | { kind: "applied"; outcome: string | null; orderId: string }
  | { kind: "ignored"; reason: PaymentRejection }
  | { kind: "unavailable" }
  | { kind: "error" };

/**
 * Shared by the webhook and the admin "consult payment" action. The payment
 * must already have been fetched from the provider API with our credentials.
 * Validates it, applies it through the service-only RPC (idempotent per
 * provider + event id) and schedules the e-mail for the resulting transition.
 */
export async function applyProviderPayment(
  payment: MercadoPagoPayment,
  options: {
    source: ApplyPaymentSource;
    expectedCollectorId?: string | null;
  },
): Promise<ApplyPaymentResult> {
  const validated = validateProviderPayment(
    payment,
    options.expectedCollectorId,
  );
  if (!validated.ok) return { kind: "ignored", reason: validated.reason };
  const { orderId, status, amountCents } = validated.value;

  const service = createSupabaseServiceClient();
  if (!service) return { kind: "unavailable" };
  const { data, error } = await service.rpc("order_apply_payment_event", {
    p_provider: "mercadopago",
    p_event_id: providerEventId(payment),
    p_order_id: orderId,
    p_provider_payment_id: String(payment.id),
    p_status: status,
    p_amount_cents: amountCents,
  });
  if (error) {
    // No payload or token is logged.
    console.error("payment reconcile: rpc failed", { source: options.source });
    return { kind: "error" };
  }
  const outcome = (data as { outcome?: string } | null)?.outcome ?? null;
  // Only the transition to paid sends the e-mail (duplicates are "already_paid").
  // A late payment that still found stock ("paid_late") is a paid order too.
  // The Resend Idempotency-Key keeps it to one e-mail per order.
  if (outcome === "paid" || outcome === "paid_late")
    after(() => sendOrderEmail(orderId, "paid"));
  // Refund made at the provider: the e-mail sender re-checks that the order
  // is really "refunded" (the RPC reports "refunded" for the payment itself).
  if (outcome === "refunded") after(() => sendOrderEmail(orderId, "refunded"));
  return { kind: "applied", outcome, orderId };
}
