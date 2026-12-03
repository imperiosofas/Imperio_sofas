import type { ErrorEvent } from "@sentry/nextjs";

// Shared, privacy-first Sentry options. Monitoring is only started when a DSN
// is configured (see instrumentation.ts and instrumentation-client.ts).
const SENSITIVE_HEADERS = new Set([
  "cookie",
  "set-cookie",
  "authorization",
  "x-api-key",
  "apikey",
]);

export function scrubEvent(event: ErrorEvent): ErrorEvent {
  const request = event.request;
  if (request) {
    delete request.cookies;
    delete request.data;
    delete request.query_string;
    if (request.headers) {
      for (const name of Object.keys(request.headers)) {
        if (SENSITIVE_HEADERS.has(name.toLowerCase())) {
          delete request.headers[name];
        }
      }
    }
  }
  delete event.user;
  return event;
}

export function sentryOptions(dsn: string, environment: string | undefined) {
  return {
    dsn,
    environment: environment || "development",
    sendDefaultPii: false,
    tracesSampleRate: 0.1,
    beforeSend: scrubEvent,
  };
}
