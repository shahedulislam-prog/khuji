import * as Sentry from "@sentry/nextjs";
import { scrubPiiDeep } from "@/lib/privacy";

if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    sendDefaultPii: false,
    tracesSampleRate: 0.1, // Stays cleanly under Sentry Free 5,000 events/month
    beforeSend(event) {
      return scrubPiiDeep(event);
    },
  });
}
