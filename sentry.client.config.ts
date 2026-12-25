import * as Sentry from "@sentry/nextjs";
import { scrubPiiDeep } from "@/lib/privacy";

if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    sendDefaultPii: false,
    tracesSampleRate: 0.05,
    ignoreErrors: ["ResizeObserver loop limit exceeded", "AbortError"],
    beforeSend(event) {
      return scrubPiiDeep(event);
    },
  });
}
