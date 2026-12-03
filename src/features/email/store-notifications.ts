import "server-only";

import { resolveAppUrl } from "../../lib/env/app-url.mjs";
import { COMPANY } from "../legal/content";
import {
  buildQuoteRequestedStoreEmail,
  type QuoteRequestedStoreEmailData,
} from "./store-notification-content";

const RESEND_URL = "https://api.resend.com/emails";
const DEFAULT_FROM = "Império Sofás <pedidos@imperiosofas.com.br>";

/**
 * Tells the store a customer requested a delivery quote (answer due in 24h).
 * Best effort: never throws. The quote id in the Idempotency-Key makes an
 * idempotent replay of the request deliver at most one message.
 */
export async function sendQuoteRequestedStoreEmail(
  data: QuoteRequestedStoreEmailData,
): Promise<"sent" | "skipped" | "failed"> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.info("store-notification: RESEND_API_KEY not set, skipped", {
      kind: "quote_requested",
    });
    return "skipped";
  }
  try {
    const email = buildQuoteRequestedStoreEmail(
      data,
      resolveAppUrl(process.env).toString(),
    );
    const response = await fetch(RESEND_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `quote-requested-${data.quoteId}`,
      },
      body: JSON.stringify({
        from: process.env.RESEND_FROM_EMAIL || DEFAULT_FROM,
        to: [process.env.STORE_NOTIFY_EMAIL ?? COMPANY.email],
        subject: email.subject,
        html: email.html,
        text: email.text,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      console.error("store-notification: provider rejected", {
        kind: "quote_requested",
        status: response.status,
      });
      return "failed";
    }
    return "sent";
  } catch (error) {
    console.error("store-notification: unexpected failure", {
      kind: "quote_requested",
      message: error instanceof Error ? error.message : "unknown",
    });
    return "failed";
  }
}
