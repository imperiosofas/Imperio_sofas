import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "./lib/monitoring/sentry-options";

// Browser monitoring stays off unless NEXT_PUBLIC_SENTRY_DSN is set. No
// session replay and no default PII.
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
if (dsn) {
  Sentry.init(sentryOptions(dsn, process.env.NEXT_PUBLIC_APP_ENV));
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
