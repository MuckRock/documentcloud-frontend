// Lives under /embed/ so `reroute` leaves the path alone on both www and the embed host.
import type { RequestEvent } from "./$types";

const MAX_FIELD_LENGTH = 1000;
const FIELDS = [
  "id",
  "kind",
  "status",
  "message",
  "error",
  "url",
  "route",
  "referrer",
  "version",
] as const;

/** Log a client-side error report; always responds 204 so a bad report never retries. */
export async function POST({ request }: RequestEvent) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return new Response(null, { status: 204 });
  }

  if (!body || typeof body !== "object") {
    return new Response(null, { status: 204 });
  }

  // The endpoint is public, so only known fields, truncated, reach the logs.
  const row: Record<string, string> = {
    type: "client-error",
    timestamp: new Date().toJSON(),
    userAgent: request.headers.get("user-agent") ?? "",
  };
  for (const field of FIELDS) {
    if (body[field] != null) {
      row[field] = String(body[field]).slice(0, MAX_FIELD_LENGTH);
    }
  }

  console.error(JSON.stringify(row));

  return new Response(null, { status: 204 });
}
