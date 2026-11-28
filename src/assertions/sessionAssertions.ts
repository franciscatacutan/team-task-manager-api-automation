import type { APIRequestContext, APIResponse } from "@playwright/test";
import { expect } from "@playwright/test";
import { env } from "../config/env";
import { assertErrorResponse } from "./apiAssertions";

export async function refreshCookie(request: APIRequestContext) {
  const { cookies } = await request.storageState();
  const cookie = cookies.find(
    (cookie) => cookie.name === env.refreshCookieName && cookie.value,
  );
  if (!cookie)
    throw new Error(
      "Expected an active refresh cookie; its raw value is omitted.",
    );
  return cookie;
}

export async function assertSessionError(
  response: APIResponse,
  status: 401 | 403,
  path: string,
  error: "UNAUTHORIZED" | "INVALID_CREDENTIALS" | "FORBIDDEN",
): Promise<void> {
  expect(response.status(), "Session HTTP status").toBe(status);
  const body = await assertErrorResponse(response);
  expect(body.path).toBe(path);
  expect(body.error).toBe(error);
  const raw = JSON.stringify(body).toLowerCase();
  for (const detail of [
    "hs256",
    "stacktrace",
    "stack_trace",
    "signing key",
    "secret",
  ]) {
    expect(
      raw.includes(detail),
      "Authentication error must not expose " + detail,
    ).toBe(false);
  }
}

export async function assertLogout(
  response: APIResponse,
  request: APIRequestContext,
): Promise<void> {
  expect(response.status(), "Logout must acknowledge session revocation").toBe(
    204,
  );
  expect((await response.body()).length, "Logout response must be empty").toBe(
    0,
  );
  const header = response
    .headersArray()
    .find(
      (entry) =>
        entry.name.toLowerCase() === "set-cookie" &&
        entry.value.startsWith(env.refreshCookieName + "="),
    );
  if (!header)
    throw new Error("Logout must explicitly clear the refresh cookie.");
  expect(
    header.value.split(";").some((part) => part.trim() === "Max-Age=0"),
    "Clearing cookie must expire immediately",
  ).toBe(true);
  const { cookies } = await request.storageState();
  expect(
    cookies.some(
      (cookie) =>
        cookie.name === env.refreshCookieName && Boolean(cookie.value),
    ),
    "Logout cookie must be removed from the request context",
  ).toBe(false);
}

export function sessionId(token: string): string {
  const payload = token.split(".")[1];
  if (!payload) throw new Error("Expected a server-issued JWT.");
  const claims: unknown = JSON.parse(
    Buffer.from(payload, "base64url").toString("utf8"),
  );
  if (
    !claims ||
    typeof claims !== "object" ||
    !("sid" in claims) ||
    typeof claims.sid !== "string"
  )
    throw new Error("Server-issued JWT must contain a session identity.");
  return claims.sid;
}

export async function assertOriginRejected(
  response: APIResponse,
  path: string,
  origin: string | null,
): Promise<void> {
  if (origin === null) {
    await assertSessionError(response, 403, path, "FORBIDDEN");
  } else {
    // The configured CORS filter rejects a foreign origin before the JSON controller handler.
    expect(response.status(), "CORS must reject a foreign origin").toBe(403);
    expect(
      response.headers()["access-control-allow-origin"],
      "CORS must not allow the rejected origin",
    ).toBeUndefined();
  }
}
