import type { HandleClientError } from "@sveltejs/kit";

import { version } from "$app/environment";

const CLIENT_ERROR_ENDPOINT = "/embed/client-errors";

/** Send an unexpected client-side error to the server log. */
export const handleError: HandleClientError = ({
  error,
  event,
  status,
  message,
}) => {
  // Without this, a hydration failure replaces the page with a 500 that never reaches the Worker logs.
  const report = {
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

  return { message };
};
