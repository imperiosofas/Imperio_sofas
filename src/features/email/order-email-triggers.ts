// Pure mapping from an order/group status reached through application code to
// the customer e-mail that announces it. Statuses without an entry (for
// example "preparing" or "expired", the latter set by pg_cron in SQL) send
// nothing. No I/O so it can be unit tested.

import type { OrderEmailKind } from "./order-email-content";

const GROUP_STATUS_EMAIL: Record<string, OrderEmailKind> = {
  ready_for_pickup: "ready_for_pickup",
  out_for_delivery: "out_for_delivery",
  completed: "delivered",
};

const ORDER_STATUS_EMAIL: Record<string, OrderEmailKind> = {
  cancelled: "cancelled",
  refunded: "refunded",
};

export function groupStatusEmailKind(status: string): OrderEmailKind | null {
  return GROUP_STATUS_EMAIL[status] ?? null;
}

export function orderStatusEmailKind(status: string): OrderEmailKind | null {
  return ORDER_STATUS_EMAIL[status] ?? null;
}
