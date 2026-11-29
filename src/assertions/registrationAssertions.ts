import type { APIRequestContext, APIResponse } from "@playwright/test";
import { expect } from "@playwright/test";
import { assertErrorResponse } from "./apiAssertions";

export async function assertRegistrationRejected(
  response: APIResponse,
  request: APIRequestContext,
  expected: {
    status: 400 | 409;
    error: "VALIDATION_ERROR" | "BAD_REQUEST" | "EMAIL_ALREADY_EXISTS";
    message?: string;
  },
): Promise<void> {
  expect(response.status(), "Registration rejection status").toBe(
    expected.status,
  );
  const body = await assertErrorResponse(response);
  expect(body.path).toBe("/api/auth/register");
  expect(body.error).toBe(expected.error);
  if (expected.message) expect(body.message).toBe(expected.message);
  const { cookies } = await request.storageState();
  expect(
    cookies.some(
      (cookie) => cookie.path === "/api/auth" && Boolean(cookie.value),
    ),
    "Rejected registration must not establish a new session",
  ).toBe(false);
}
