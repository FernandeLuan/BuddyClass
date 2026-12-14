import * as Sentry from "@sentry/react";

let initialized = false;

/**
 * Optional production error reporting.
 * Events are scrubbed before leaving the device: no account identity, form
 * values, request bodies, query strings or console breadcrumbs are sent.
 */
export function initializeErrorMonitoring(): void {
  const dsn = import.meta.env.VITE_SENTRY_DSN?.trim();
  if (!dsn || initialized) return;

  Sentry.init({
    dsn,
    environment: import.meta.env.MODE,
    release: "buddy-class@" + (import.meta.env.VITE_APP_VERSION || "0.2.0"),
    sendDefaultPii: false,
    tracesSampleRate: 0,
    sampleRate: 1,
    beforeSend(event) {
      event.user = undefined;
      event.message = "[client-side application error]";
      event.extra = undefined;
      event.breadcrumbs = [];

      if (event.request) {
        const request = { ...event.request };
        if (request.url) {
          try {
            request.url = new URL(request.url).pathname;
          } catch {
            request.url = "/";
          }
        }
        delete request.data;
        delete request.headers;
        delete request.cookies;
        event.request = request;
      }

      if (event.exception?.values) {
        event.exception.values = event.exception.values.map((value) => ({
          ...value,
          value: "[error message redacted]",
        }));
      }

      return event;
    },
  });

  initialized = true;
}

export function reportApplicationError(error: unknown, area: string): void {
  if (!initialized) return;
  Sentry.withScope((scope) => {
    scope.setTag("app.area", area);
    Sentry.captureException(error);
  });
}
