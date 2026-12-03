import assert from "node:assert/strict";
import test from "node:test";
import {
  providerEventId,
  selectRelevantPayment,
  sortPaymentsOldestFirst,
  validateProviderPayment,
} from "../src/features/checkout/mercadopago-map.ts";

const ORDER = "3f0c1f0e-6f3b-4d2a-9d55-0a1b2c3d4e5f";
const payment = (overrides = {}) => ({
  id: 1,
  status: "approved",
  external_reference: ORDER,
  transaction_amount: 1234.5,
  currency_id: "BRL",
  collector_id: 99,
  date_last_updated: "2026-12-01T10:00:00.000-03:00",
  date_created: "2026-12-01T09:00:00.000-03:00",
  ...overrides,
});

test("valid payment maps to order, internal status and cents", () => {
  assert.deepEqual(validateProviderPayment(payment(), "99"), {
    ok: true,
    value: { orderId: ORDER, status: "approved", amountCents: 123450 },
  });
});

test("validation failures are mapped to a reason", () => {
  const reason = (p, collector) => validateProviderPayment(p, collector).reason;
  assert.equal(
    reason(payment({ external_reference: "abc" })),
    "invalid_order_reference",
  );
  assert.equal(
    reason(payment({ external_reference: null })),
    "invalid_order_reference",
  );
  assert.equal(reason(payment({ status: "weird" })), "unknown_status");
  assert.equal(
    reason(payment({ transaction_amount: 10.005 })),
    "invalid_amount",
  );
  assert.equal(reason(payment({ currency_id: "USD" })), "invalid_currency");
  assert.equal(reason(payment(), "100"), "collector_mismatch");
  assert.equal(validateProviderPayment(payment(), null).ok, true);
});

test("event id keeps the payment id so replays are absorbed", () => {
  assert.equal(
    providerEventId(payment()),
    "1:approved:2026-12-01T10:00:00.000-03:00",
  );
  assert.equal(
    providerEventId(payment({ date_last_updated: undefined })),
    "1:approved:",
  );
});

test("payments are applied oldest first, stable for missing dates", () => {
  const list = [
    payment({ id: 3, date_created: "2026-12-03T00:00:00Z" }),
    payment({ id: 1, date_created: "2026-12-01T00:00:00Z" }),
    payment({ id: 2, date_created: "2026-12-02T00:00:00Z" }),
  ];
  assert.deepEqual(
    sortPaymentsOldestFirst(list).map((p) => p.id),
    [1, 2, 3],
  );
  assert.deepEqual(
    sortPaymentsOldestFirst([
      payment({ id: "a", date_created: null }),
      payment({ id: "b", date_created: null }),
    ]).map((p) => p.id),
    ["a", "b"],
  );
});

test("relevant payment prefers approved, else the latest", () => {
  const rejected = payment({
    id: 1,
    status: "rejected",
    date_created: "2026-12-03T00:00:00Z",
  });
  const approved = payment({ id: 2, date_created: "2026-12-01T00:00:00Z" });
  assert.equal(selectRelevantPayment([rejected, approved]).id, 2);
  const pending = payment({
    id: 4,
    status: "pending",
    date_created: "2026-12-05T00:00:00Z",
  });
  assert.equal(selectRelevantPayment([rejected, pending]).id, 4);
  assert.equal(selectRelevantPayment([]), null);
});
