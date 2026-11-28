import type { APIRequestContext, APIResponse } from "@playwright/test";
import { expect } from "@playwright/test";
import { assertErrorResponse } from "./apiAssertions";

export async function assertLoginRejected(
  response: APIResponse,
  request: APIRequestContext,
  status: 400 | 401,
): Promise<void> {
  expect(response.status(), "Rejected login status").toBe(status);
  const body = await assertErrorResponse(response);
  expect(body.path).toBe("/api/auth/login");
  expect(body.error).toBe(
    status === 401 ? "INVALID_CREDENTIALS" : "VALIDATION_ERROR",
  );
  if (status === 401) expect(body.message).toBe("Invalid Credentials");
  const { cookies } = await request.storageState();
  expect(
    cookies.some(
      (cookie) => cookie.path === "/api/auth" && Boolean(cookie.value),
    ),
    "Rejected login must not establish a session",
  ).toBe(false);
}
