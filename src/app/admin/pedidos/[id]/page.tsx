import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { requireCatalogAdmin } from "../../../../lib/supabase/admin-access";
import { formatBrlFromCents } from "../../../../lib/money";
import {
  groupStatusLabel,
  groupStatusSchema,
  leadTimeText,
  orderStatusLabel,
  orderStatusSchema,
} from "../../../../features/checkout/types";
import { searchPaymentsByOrder } from "../../../../features/checkout/mercadopago-client";
import { applyProviderPayment } from "../../../../features/checkout/payment-reconcile";
import { sortPaymentsOldestFirst } from "../../../../features/checkout/mercadopago-map";
import { getPaymentConfig } from "../../../../features/checkout/payment-service";
import { sendOrderEmail } from "../../../../features/email/order-emails";
import { groupStatusEmailKind } from "../../../../features/email/order-email-triggers";
import styles from "../orders.module.css";

export const metadata: Metadata = {
  title: "Pedido | Administração",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const itemSchema = z.object({
  id: z.string().uuid(),
  product_id: z.string().uuid(),
  product_name: z.string(),
  quantity: z.number(),
  unit_price_cents: z.number(),
  line_total_cents: z.number(),
});
const orderSchema = z.object({
  id: z.string().uuid(),
  order_number: z.number(),
  status: orderStatusSchema,
  items_subtotal_cents: z.number(),
  freight_cents: z.number(),
  floor_charge_cents: z.number(),
  total_cents: z.number(),
  customer_name: z.string().nullable(),
  customer_email: z.string().nullable(),
  customer_phone: z.string().nullable(),
  delivery_postal_code: z.string().nullable(),
  delivery_street: z.string().nullable(),
  delivery_number: z.string().nullable(),
  delivery_complement: z.string().nullable(),
  delivery_neighborhood: z.string().nullable(),
  delivery_city: z.string().nullable(),
  delivery_state: z.string().nullable(),
  delivery_floor: z.number().nullable(),
  payment_expires_at: z.string(),
  paid_at: z.string().nullable(),
  terms_accepted_at: z.string().nullable().optional(),
  terms_version: z.string().nullable().optional(),
  withdrawal_requested_at: z.string().nullable().optional(),
  withdrawal_reason: z.string().nullable().optional(),
  payment_alert_at: z.string().nullable().optional(),
  created_at: z.string(),
  cancel_reason: z.string().nullable(),
  groups: z.array(
    z.object({
      id: z.string().uuid(),
      supplier_code: z.string(),
      supplier_name: z.string(),
      fulfillment_mode: z.enum(["delivery", "pickup"]),
      pickup_label: z.string().nullable(),
      base_freight_cents: z.number(),
      lead_min_business_days: z.number().nullable(),
      lead_max_business_days: z.number().nullable(),
      status: groupStatusSchema,
      items: z.array(itemSchema),
    }),
  ),
  payments: z.array(
    z.object({
      provider: z.string(),
      status: z.string(),
      amount_cents: z.number(),
      created_at: z.string(),
      approved_at: z.string().nullable(),
    }),
  ),
  events: z.array(
    z.object({
      event_type: z.string(),
      actor_type: z.string(),
      occurred_at: z.string(),
    }),
  ),
});

const eventLabels: Record<string, string> = {
  order_created: "Pedido criado",
  order_cancelled: "Pedido cancelado",
  order_expired: "Prazo de pagamento terminou",
  payment_started: "Pagamento iniciado",
  payment_approved: "Pagamento aprovado",
  payment_pending: "Pagamento pendente",
  payment_in_process: "Pagamento em análise no provedor",
  payment_rejected: "Pagamento recusado",
  payment_cancelled: "Pagamento cancelado",
  payment_refunded: "Pagamento reembolsado",
  payment_amount_mismatch: "Valor pago diferente do pedido (conferir)",
  late_payment_recovered: "Pagamento tardio aceito",
  late_payment_no_stock: "Pagamento tardio sem estoque (conferir)",
  group_ready_for_pickup: "Pronto para retirada",
  group_out_for_delivery: "Saiu para entrega",
  group_completed: "Concluído",
  terms_accepted: "Termos aceitos pelo cliente",
  marketing_whatsapp_consent: "Aceitou ofertas pelo WhatsApp",
  withdrawal_requested: "Cliente pediu desistência",
  order_refund_registered: "Estorno registrado",
  order_review_closed: "Pedido em análise encerrado",
  payment_duplicate_approved: "Pagamento aprovado em duplicidade (conferir)",
  duplicate_payment_received: "Pagamento em duplicidade recebido (conferir)",
  payment_amount_changed_after_approval:
    "Valor do pagamento mudou após aprovação (conferir)",
  expire_failed_inventory_drift:
    "Falha ao expirar: estoque reservado divergente",
};

const paymentStatusLabels: Record<string, string> = {
  pending: "aguardando",
  in_process: "em análise",
  approved: "aprovado",
  rejected: "recusado",
  cancelled: "cancelado",
  refunded: "reembolsado",
};

const dateFormat = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

async function advanceGroup(formData: FormData) {
  "use server";
  const client = await requireCatalogAdmin("/admin/pedidos");
  const groupId = z.string().uuid().safeParse(formData.get("groupId"));
  const orderId = z.string().uuid().safeParse(formData.get("orderId"));
  const next = groupStatusSchema.safeParse(formData.get("next"));
  if (!groupId.success || !orderId.success || !next.success) return;
  const { error } = await client.rpc("admin_set_order_group_status", {
    p_group_id: groupId.data,
    p_status: next.data,
  });
  if (error) throw new Error("Não foi possível atualizar o andamento.");
  // The RPC only succeeds for a valid transition, so the group really moved.
  // One e-mail per group (supplier) and status.
  const kind = groupStatusEmailKind(next.data);
  if (kind)
    after(() => sendOrderEmail(orderId.data, kind, { groupId: groupId.data }));
  revalidatePath(`/admin/pedidos/${orderId.data}`);
  revalidatePath("/admin/pedidos");
}

async function registerRefund(formData: FormData) {
  "use server";
  const client = await requireCatalogAdmin("/admin/pedidos");
  const orderId = z.string().uuid().safeParse(formData.get("orderId"));
  const reason = z
    .string()
    .trim()
    .min(3)
    .max(500)
    .safeParse(formData.get("reason"));
  if (!orderId.success || !reason.success) return;
  const { data: registered, error } = await client.rpc(
    "admin_register_order_refund",
    {
      p_order_id: orderId.data,
      p_reason: reason.data,
      p_restock: formData.get("restock") === "on",
    },
  );
  if (error) throw new Error("Não foi possível registrar o estorno.");
  // The RPC returns false when nothing changed (already refunded, not paid).
  if (registered === true)
    after(() => sendOrderEmail(orderId.data, "refunded"));
  revalidatePath(`/admin/pedidos/${orderId.data}`);
  revalidatePath("/admin/pedidos");
}

async function closeReview(formData: FormData) {
  "use server";
  const client = await requireCatalogAdmin("/admin/pedidos");
  const orderId = z.string().uuid().safeParse(formData.get("orderId"));
  if (!orderId.success) return;
  const reasonValue = formData.get("reason");
  const { data: closed, error } = await client.rpc(
    "admin_close_needs_review_order",
    {
      p_order_id: orderId.data,
      p_confirm_refunded: formData.get("confirmRefunded") === "on",
      p_reason:
        typeof reasonValue === "string"
          ? reasonValue.trim().slice(0, 500)
          : null,
    },
  );
  if (error)
    throw new Error(
      "Não foi possível encerrar. Se houver pagamento aprovado, estorne no provedor e use “Registrar estorno”.",
    );
  // Closing a needs_review order cancels it (status "cancelled"); false = no-op.
  if (closed === true) after(() => sendOrderEmail(orderId.data, "cancelled"));
  revalidatePath(`/admin/pedidos/${orderId.data}`);
  revalidatePath("/admin/pedidos");
}

const PAYMENT_CHECK_STATUSES: ReadonlySet<string> = new Set([
  "pending_payment",
  "expired",
  "cancelled",
  "needs_review",
]);

const checkMessages: Record<string, { text: string; alert: boolean }> = {
  ok: {
    text: "Consulta feita no Mercado Pago. O pedido foi atualizado com o que o provedor informou.",
    alert: false,
  },
  nenhum: {
    text: "Nenhum pagamento deste pedido foi encontrado no Mercado Pago.",
    alert: false,
  },
  indisponivel: {
    text: "O Mercado Pago não está configurado neste ambiente, então a consulta não foi feita.",
    alert: true,
  },
  erro: {
    text: "Não foi possível consultar o Mercado Pago agora. Tente novamente em instantes.",
    alert: true,
  },
};

/**
 * Re-checks the order at the provider when the webhook was missed. Every
 * payment found goes through the same validation and idempotent RPC as the
 * webhook, oldest first, so the final state is the provider's latest one and
 * a duplicate payment is flagged by the database rather than hidden.
 */
async function checkPayment(formData: FormData) {
  "use server";
  await requireCatalogAdmin("/admin/pedidos");
  const orderId = z.string().uuid().safeParse(formData.get("orderId"));
  if (!orderId.success) return;
  const config = getPaymentConfig();
  let result: "ok" | "nenhum" | "indisponivel" | "erro";
  if (config.status !== "ready" || config.provider !== "mercadopago") {
    result = "indisponivel";
  } else {
    const payments = await searchPaymentsByOrder(config, orderId.data);
    if (!payments) result = "erro";
    else if (!payments.length) result = "nenhum";
    else {
      result = "ok";
      let applied = 0;
      for (const payment of sortPaymentsOldestFirst(payments)) {
        if (payment.external_reference !== orderId.data) continue;
        const outcome = await applyProviderPayment(payment, {
          source: "admin",
          expectedCollectorId: config.expectedCollectorId,
        });
        if (outcome.kind === "applied") applied += 1;
        else if (outcome.kind !== "ignored") result = "erro";
      }
      if (result === "ok" && applied === 0) result = "nenhum";
    }
  }
  revalidatePath(`/admin/pedidos/${orderId.data}`);
  revalidatePath("/admin/pedidos");
  redirect(`/admin/pedidos/${orderId.data}?consulta=${result}`);
}

function nextStep(
  status: z.infer<typeof groupStatusSchema>,
  mode: "delivery" | "pickup",
): { next: z.infer<typeof groupStatusSchema>; label: string } | null {
  if (status === "preparing")
    return mode === "pickup"
      ? { next: "ready_for_pickup", label: "Marcar como pronto para retirada" }
      : { next: "out_for_delivery", label: "Marcar como saiu para entrega" };
  if (status === "ready_for_pickup")
    return { next: "completed", label: "Confirmar retirada concluída" };
  if (status === "out_for_delivery")
    return { next: "completed", label: "Confirmar entrega concluída" };
  return null;
}

function whatsappLink(phone: string, orderNumber: number) {
  const text = `Olá! Aqui é da Império Sofás sobre o seu pedido nº ${orderNumber}.`;
  return `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}

export default async function AdminOrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const { consulta } = await searchParams;
  const feedback =
    typeof consulta === "string" ? checkMessages[consulta] : undefined;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const client = await requireCatalogAdmin(`/admin/pedidos/${id}`);
  const { data, error } = await client.rpc("admin_get_order", {
    p_order_id: id,
  });
  if (error) throw new Error("Não foi possível carregar o pedido.");
  if (!data) notFound();
  const order = orderSchema.parse(data);

  return (
    <section className={styles.page}>
      <div className={styles.head}>
        <Link href="/admin/pedidos" className={styles.back}>
          ← Pedidos
        </Link>
        <p className={styles.eyebrow}>Pedido nº {order.order_number}</p>
        <h1>{orderStatusLabel[order.status]}</h1>
        <p className={styles.lead}>
          Criado em {dateFormat.format(new Date(order.created_at))}
          {order.paid_at
            ? ` · pago em ${dateFormat.format(new Date(order.paid_at))}`
            : ""}
          {order.cancel_reason ? ` · motivo: ${order.cancel_reason}` : ""}
        </p>
        <p className={styles.lead}>
          {order.terms_accepted_at
            ? `Termos aceitos em ${dateFormat.format(new Date(order.terms_accepted_at))}${order.terms_version ? ` (versão ${order.terms_version})` : ""}`
            : "Aceite dos termos não registrado"}
        </p>
      </div>

      {feedback && (
        <p
          className={styles.section}
          role={feedback.alert ? "alert" : "status"}
        >
          {feedback.text}
        </p>
      )}

      {order.payment_alert_at && (
        <p className={styles.section} role="alert">
          Atenção ao pagamento deste pedido (desde{" "}
          {dateFormat.format(new Date(order.payment_alert_at))}): o provedor
          avisou um pagamento em duplicidade ou um valor diferente do total.
          Confira no painel do Mercado Pago e estorne o que não for devido.
        </p>
      )}

      {order.withdrawal_requested_at && (
        <p className={styles.section} role="alert">
          O cliente pediu para desistir da compra (direito de arrependimento) em{" "}
          {dateFormat.format(new Date(order.withdrawal_requested_at))}
          {order.withdrawal_reason
            ? `. Motivo: ${order.withdrawal_reason}`
            : ""}
          . Combine o recolhimento, estorne o valor total (inclusive o frete) no
          provedor de pagamento e depois registre o estorno abaixo.
        </p>
      )}

      {order.status === "needs_review" && (
        <section className={styles.section} role="alert">
          <p>
            Este pedido precisa de conferência: o valor recebido não bateu com o
            total ou o pagamento chegou depois de o estoque ser liberado.
            Confira no painel do provedor antes de qualquer envio.
          </p>
          <form action={closeReview} className={styles.actions}>
            <input type="hidden" name="orderId" value={order.id} />
            <input
              name="reason"
              maxLength={500}
              placeholder="Motivo (opcional)"
              aria-label="Motivo do encerramento"
            />
            <label>
              <input type="checkbox" name="confirmRefunded" /> Se entrou
              dinheiro, já estornei no provedor
            </label>
            <button type="submit">Encerrar e liberar o estoque</button>
          </form>
        </section>
      )}

      {(order.status === "paid" || order.status === "refunded") &&
        !order.events.some(
          (event) => event.event_type === "order_refund_registered",
        ) && (
          <section className={styles.section}>
            <h2>Cancelamento ou desistência</h2>
            <p className={styles.lead}>
              Use depois de estornar o pagamento no painel do Mercado Pago. O
              pedido passa para “Estornado” e as entregas pendentes são
              canceladas.
            </p>
            <form action={registerRefund} className={styles.actions}>
              <input type="hidden" name="orderId" value={order.id} />
              <input
                name="reason"
                required
                minLength={3}
                maxLength={500}
                placeholder="Motivo (obrigatório)"
                aria-label="Motivo do estorno"
              />
              <label>
                <input type="checkbox" name="restock" /> Devolver os itens ao
                estoque
              </label>
              <button type="submit">Registrar estorno</button>
            </form>
          </section>
        )}

      <div className={styles.grid}>
        <div className={styles.stack}>
          {order.groups.map((group) => {
            const step =
              order.status === "paid"
                ? nextStep(group.status, group.fulfillment_mode)
                : null;
            return (
              <section className={styles.section} key={group.id}>
                <div className={styles.cardTop}>
                  <h2>
                    {group.supplier_name} ·{" "}
                    {group.fulfillment_mode === "pickup"
                      ? "Retirada"
                      : "Entrega"}
                  </h2>
                  <span
                    className={`${styles.pill} ${group.status === "completed" ? styles.pillOk : ""}`}
                  >
                    {groupStatusLabel[group.status]}
                  </span>
                </div>
                <ul className={styles.items}>
                  {group.items.map((item) => (
                    <li key={item.id}>
                      <span>
                        {item.product_name}
                        <small>
                          {item.quantity} ×{" "}
                          {formatBrlFromCents(item.unit_price_cents)}
                        </small>
                      </span>
                      <strong>
                        {formatBrlFromCents(item.line_total_cents)}
                      </strong>
                    </li>
                  ))}
                </ul>
                <dl className={styles.facts} style={{ marginTop: 12 }}>
                  {group.fulfillment_mode === "pickup" &&
                    group.pickup_label && (
                      <div>
                        <dt>Retirada em</dt>
                        <dd>{group.pickup_label}</dd>
                      </div>
                    )}
                  {group.fulfillment_mode === "delivery" && (
                    <div>
                      <dt>Frete combinado</dt>
                      <dd>{formatBrlFromCents(group.base_freight_cents)}</dd>
                    </div>
                  )}
                  <div>
                    <dt>Prazo informado</dt>
                    <dd>
                      {leadTimeText(
                        group.lead_min_business_days,
                        group.lead_max_business_days,
                      ) ?? "—"}
                    </dd>
                  </div>
                </dl>
                {step && (
                  <div className={styles.actions}>
                    <form action={advanceGroup}>
                      <input type="hidden" name="groupId" value={group.id} />
                      <input type="hidden" name="orderId" value={order.id} />
                      <input type="hidden" name="next" value={step.next} />
                      <button type="submit" className={styles.primary}>
                        {step.label}
                      </button>
                    </form>
                  </div>
                )}
              </section>
            );
          })}
        </div>

        <div className={styles.stack}>
          <section className={styles.section}>
            <h2>Valores</h2>
            <dl className={styles.facts}>
              <div>
                <dt>Produtos</dt>
                <dd>{formatBrlFromCents(order.items_subtotal_cents)}</dd>
              </div>
              <div>
                <dt>Frete</dt>
                <dd>{formatBrlFromCents(order.freight_cents)}</dd>
              </div>
              {order.floor_charge_cents > 0 && (
                <div>
                  <dt>Adicional por andar</dt>
                  <dd>{formatBrlFromCents(order.floor_charge_cents)}</dd>
                </div>
              )}
              <div className={styles.total}>
                <dt>Total</dt>
                <dd>{formatBrlFromCents(order.total_cents)}</dd>
              </div>
            </dl>
          </section>

          <section className={styles.section}>
            <h2>Cliente</h2>
            <dl className={styles.facts}>
              <div>
                <dt>Nome</dt>
                <dd>{order.customer_name ?? "—"}</dd>
              </div>
              <div>
                <dt>E-mail</dt>
                <dd>{order.customer_email ?? "—"}</dd>
              </div>
              <div>
                <dt>Telefone</dt>
                <dd>{order.customer_phone ?? "—"}</dd>
              </div>
            </dl>
            <div className={styles.actions}>
              {order.customer_email && (
                <a href={`mailto:${order.customer_email}`}>Enviar e-mail</a>
              )}
              {order.customer_phone && (
                <a
                  href={whatsappLink(order.customer_phone, order.order_number)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  WhatsApp
                </a>
              )}
            </div>
            {order.delivery_street && (
              <p className={styles.lead} style={{ marginTop: 14 }}>
                Entrega: {order.delivery_street}, {order.delivery_number}
                {order.delivery_complement
                  ? ` - ${order.delivery_complement}`
                  : ""}{" "}
                - {order.delivery_neighborhood}, {order.delivery_city}/
                {order.delivery_state}, CEP {order.delivery_postal_code}
                {order.delivery_floor !== null
                  ? `, ${order.delivery_floor}º andar`
                  : ""}
              </p>
            )}
          </section>

          <section className={styles.section}>
            <h2>Pagamentos</h2>
            {PAYMENT_CHECK_STATUSES.has(order.status) && (
              <form action={checkPayment} className={styles.actions}>
                <input type="hidden" name="orderId" value={order.id} />
                <button type="submit">
                  Consultar pagamento no Mercado Pago
                </button>
              </form>
            )}
            {order.payments.length ? (
              <ul className={styles.timeline}>
                {order.payments.map((payment, index) => (
                  <li key={index}>
                    <span>
                      {payment.provider === "mock"
                        ? "Pagamento simulado"
                        : "Mercado Pago"}{" "}
                      · {paymentStatusLabels[payment.status] ?? payment.status}{" "}
                      · {formatBrlFromCents(payment.amount_cents)}
                    </span>
                    <time dateTime={payment.created_at}>
                      {dateFormat.format(new Date(payment.created_at))}
                    </time>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.empty}>
                Nenhuma tentativa de pagamento ainda.
              </p>
            )}
          </section>

          <section className={styles.section}>
            <h2>Histórico</h2>
            <ul className={styles.timeline}>
              {order.events.map((event, index) => (
                <li key={index}>
                  <span>
                    {eventLabels[event.event_type] ?? event.event_type}
                  </span>
                  <time dateTime={event.occurred_at}>
                    {dateFormat.format(new Date(event.occurred_at))}
                  </time>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </section>
  );
}
