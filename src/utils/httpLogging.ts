import type { RequestOptions } from "../api/BaseApiClient";

const sensitiveKey =
  /password|token|authorization|cookie|secret|api[-_]?key|credential/i;

/** Redact JSON payloads and headers without mutating the request. */
export function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [
        key,
        sensitiveKey.test(key) ? "[REDACTED]" : redact(entry),
      ]),
    );
  }
  return value;
}

export function logRequest(
  method: string,
  url: string,
  options: RequestOptions,
): void {
  const safeUrl = new URL(url);
  safeUrl.username = "";
  safeUrl.password = "";
  safeUrl.hash = "";
  for (const key of safeUrl.searchParams.keys()) {
    if (sensitiveKey.test(key)) safeUrl.searchParams.set(key, "[REDACTED]");
  }
  console.info(
    "[api]",
    JSON.stringify({
      method,
      url: safeUrl.toString(),
      headers: redact(options.headers),
      params: redact(options.params),
      data:
        typeof options.data === "string"
          ? "[REDACTED RAW BODY]"
          : redact(options.data),
    }),
  );
}
