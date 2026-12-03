import assert from "node:assert/strict";
import test from "node:test";
import {
  groupStatusEmailKind,
  orderStatusEmailKind,
} from "../src/features/email/order-email-triggers.ts";

test("group statuses map to fulfilment e-mails", () => {
  assert.equal(groupStatusEmailKind("ready_for_pickup"), "ready_for_pickup");
  assert.equal(groupStatusEmailKind("out_for_delivery"), "out_for_delivery");
  assert.equal(groupStatusEmailKind("completed"), "delivered");
  for (const s of ["preparing", "awaiting_payment", "cancelled", "x"])
    assert.equal(groupStatusEmailKind(s), null, s);
});

test("order statuses map to cancellation and refund e-mails only", () => {
  assert.equal(orderStatusEmailKind("cancelled"), "cancelled");
  assert.equal(orderStatusEmailKind("refunded"), "refunded");
  // Expiry is done by pg_cron in SQL: no application path, no e-mail.
  for (const s of ["expired", "paid", "pending_payment", "needs_review"])
    assert.equal(orderStatusEmailKind(s), null, s);
});
