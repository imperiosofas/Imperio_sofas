import { z } from "zod";
import type { MercadoPagoPayment } from "./mercadopago-client";

// Store decision (03/12/2026): cards up to 12 installments.
export const MAX_INSTALLMENTS = 12;
// Store decision (03/12/2026): no boleto or other cash-voucher types; Pix (bank_transfer) and cards stay.
export const EXCLUDED_PAYMENT_TYPES = [{ id: "ticket" }, { id: "atm" }];

export type InternalPaymentStatus =
  "pending" | "in_process" | "approved" | "rejected" | "cancelled" | "refunded";

export function mapMercadoPagoStatus(
  status: string | null | undefined,
): InternalPaymentStatus | null {
  switch (status) {
    case "approved":
      return "approved";
    case "pending":
      return "pending";
    case "authorized":
    case "in_process":
    case "in_mediation":
      return "in_process";
    case "rejected":
      return "rejected";
    case "cancelled":
      return "cancelled";
    case "refunded":
    case "charged_back":
      return "refunded";
    default:
      return null;
  }
}

/** Converts a BRL decimal from the provider to integer cents without drift. */
export function reaisToCents(amount: number): number | null {
  if (!Number.isFinite(amount) || amount < 0) return null;
  const cents = Math.round(amount * 100);
  return Math.abs(amount * 100 - cents) < 0.0001 ? cents : null;
}

export type PreferenceOrder = {
  id: string;
  orderNumber: number;
  email: string | null;
  items: { name: string; quantity: number; unitPriceCents: number }[];
  freightCents: number;
  floorChargeCents: number;
  expiresAt: string;
};

export type PreferenceUrls = {
  notification: string;
  success: string;
  pending: string;
  failure: string;
};

/**
 * Builds the Checkout Pro preference. Freight and the floor charge are extra
 * line items, so the provider total is always the order total.
 */
export function buildPreference(order: PreferenceOrder, urls: PreferenceUrls) {
  const lines = order.items.map((item, index) => ({
    id: `item-${index + 1}`,
    title: item.name.slice(0, 120),
    quantity: item.quantity,
    unit_price: item.unitPriceCents / 100,
    currency_id: "BRL",
  }));
  if (order.freightCents > 0)
    lines.push({
      id: "freight",
      title: "Frete",
      quantity: 1,
      unit_price: order.freightCents / 100,
      currency_id: "BRL",
    });
  if (order.floorChargeCents > 0)
    lines.push({
      id: "floor-charge",
      title: "Adicional por andar",
      quantity: 1,
      unit_price: order.floorChargeCents / 100,
      currency_id: "BRL",
    });

  return {
    items: lines,
    ...(order.email ? { payer: { email: order.email } } : {}),
    external_reference: order.id,
    notification_url: urls.notification,
    back_urls: {
      success: urls.success,
      pending: urls.pending,
      failure: urls.failure,
    },
    auto_return: "approved",
    payment_methods: {
      installments: MAX_INSTALLMENTS,
      excluded_payment_types: EXCLUDED_PAYMENT_TYPES,
    },
    expires: true,
    expiration_date_to: order.expiresAt,
    statement_descriptor: "IMPERIO SOFAS",
    metadata: { order_id: order.id, order_number: order.orderNumber },
  };
}

/**
 * Which hosted-checkout URL to open. Mercado Pago's current test credentials
 * are APP_USR- tokens of a test seller user: preferences created with them are
 * "productive" and fail on sandbox_init_point ("Ops, ocorreu um erro",
 * service_error / is_eligible:false), but work on init_point. Only legacy
 * TEST- tokens still belong on sandbox_init_point.
 */
export function selectCheckoutUrl(
  accessToken: string,
  preference: { init_point: string; sandbox_init_point?: string | null },
): string {
  if (accessToken.startsWith("TEST-") && preference.sandbox_init_point)
    return preference.sandbox_init_point;
  return preference.init_point;
}

const uuid = z.string().uuid();

export type ValidatedPayment = {
  orderId: string;
  status: InternalPaymentStatus;
  amountCents: number;
};

export type PaymentRejection =
  | "invalid_order_reference"
  | "unknown_status"
  | "invalid_amount"
  | "invalid_currency"
  | "collector_mismatch";

/**
 * Pure validation of a provider payment against our expectations. Never trusts
 * the payment before this passes (reference, status, amount, currency, collector).
 */
export function validateProviderPayment(
  payment: MercadoPagoPayment,
  expectedCollectorId?: string | null,
):
  | { ok: true; value: ValidatedPayment }
  | { ok: false; reason: PaymentRejection } {
  const reference = uuid.safeParse(payment.external_reference);
  if (!reference.success)
    return { ok: false, reason: "invalid_order_reference" };
  const status = mapMercadoPagoStatus(payment.status);
  if (!status) return { ok: false, reason: "unknown_status" };
  const amountCents = reaisToCents(payment.transaction_amount);
  if (amountCents === null) return { ok: false, reason: "invalid_amount" };
  if (payment.currency_id !== "BRL")
    return { ok: false, reason: "invalid_currency" };
  if (
    expectedCollectorId &&
    String(payment.collector_id ?? "") !== expectedCollectorId
  )
    return { ok: false, reason: "collector_mismatch" };
  return { ok: true, value: { orderId: reference.data, status, amountCents } };
}

/** Event id sent to the RPC; replays of the same payment state are absorbed. */
export function providerEventId(payment: MercadoPagoPayment): string {
  return `${payment.id}:${payment.status}:${payment.date_last_updated ?? ""}`;
}

function time(value: string | null | undefined): number {
  const parsed = value ? Date.parse(value) : NaN;
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Oldest to newest by creation date, so the last applied state is the latest. */
export function sortPaymentsOldestFirst(
  payments: MercadoPagoPayment[],
): MercadoPagoPayment[] {
  return payments
    .map((payment, index) => ({ payment, index }))
    .sort(
      (a, b) =>
        time(a.payment.date_created) - time(b.payment.date_created) ||
        a.index - b.index,
    )
    .map(({ payment }) => payment);
}

/** The most relevant payment: an approved one if any, else the latest. */
export function selectRelevantPayment(
  payments: MercadoPagoPayment[],
): MercadoPagoPayment | null {
  const sorted = sortPaymentsOldestFirst(payments);
  const latest = sorted[sorted.length - 1] ?? null;
  const approved = sorted.filter((payment) => payment.status === "approved");
  return approved[approved.length - 1] ?? latest;
}
