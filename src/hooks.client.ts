import type { HandleClientError } from "@sveltejs/kit";

import { version } from "$app/environment";

const CLIENT_ERROR_ENDPOINT = "/embed/client-errors";

// Chrome/Edge, Firefox and Safari word a failed dynamic import differently.
const LOAD_FAILURE =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed/i;

/** Is this error a browser failing to fetch one of the page's modules? */
export function isLoadFailure(error: unknown): boolean {
  return error instanceof Error && LOAD_FAILURE.test(error.message);
}

/** A short reference for matching an on-screen error to its log entry. */
function referenceId(): string {
  return Math.random().toString(16).slice(2, 10).padEnd(8, "0");
}

/**
 * Send an unexpected client-side error to the server log.
 *
 * Returns the reference id, build version and kind so the error page can show them.
 */
export const handleError: HandleClientError = ({
  error,
  event,
  status,
  message,
}) => {
  const id = referenceId();
  const kind = isLoadFailure(error) ? "load" : "unexpected";

  // Without this, a hydration failure replaces the page with a 500 that never reaches the Worker logs.
  const report = {
    id,
    kind,
    status,
    message,
    error:
      error instanceof Error
        ? `${error.name}: ${error.message}`
        : String(error),
    url: event.url.href,
    route: event.route.id,
    referrer: document.referrer,
    version,
  };

  try {
    navigator.sendBeacon(
      CLIENT_ERROR_ENDPOINT,
      new Blob([JSON.stringify(report)], { type: "application/json" }),
    );
  } catch (e) {
    console.warn(e);
  }

  return { message, id, version, kind };
};
