import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "./lib/monitoring/sentry-options";

// Error monitoring stays off unless SENTRY_DSN is set.
export async function register() {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return;
  if (
    process.env.NEXT_RUNTIME === "nodejs" ||
    process.env.NEXT_RUNTIME === "edge"
  ) {
    Sentry.init(sentryOptions(dsn, process.env.APP_ENV));
  }
}

export const onRequestError = Sentry.captureRequestError;
