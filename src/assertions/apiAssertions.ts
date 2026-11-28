import type { APIResponse } from "@playwright/test";
import { expect } from "@playwright/test";
import type { AuthResponse } from "../models/auth/AuthResponse";
import { UserRole } from "../models/auth/UserRole";
import type { ErrorResponse } from "../models/common/ErrorResponse";
import { redact } from "../utils/httpLogging";

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

async function readJson(response: APIResponse): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new Error(
      "Expected a JSON API response; raw content omitted to protect credentials.",
    );
  }
}

function isAuthResponse(value: unknown): value is AuthResponse {
  if (!isRecord(value) || !isRecord(value.user)) return false;
  const user = value.user;
  return (
    typeof value.token === "string" &&
    value.token.trim().length > 0 &&
    Number.isSafeInteger(value.expiresInSeconds) &&
    Number(value.expiresInSeconds) > 0 &&
    typeof user.userId === "string" &&
    user.userId.length > 0 &&
    typeof user.firstName === "string" &&
    typeof user.lastName === "string" &&
    typeof user.email === "string" &&
    Object.values(UserRole).some((role) => role === user.role)
  );
}

export async function assertAuthResponse(
  response: APIResponse,
  status = 200,
): Promise<AuthResponse> {
  expect(response.status(), "Authentication response status").toBe(status);
  expect(
    response.headers()["content-type"],
    "Authentication response content type",
  ).toContain("application/json");
  const body = await readJson(response);
  if (!isAuthResponse(body)) {
    throw new Error(
      "Authentication JSON must contain a nonempty token, positive integer expiresInSeconds, and userId/name/email/role fields. Raw values omitted.",
    );
  }
  for (const record of [body, body.user]) {
    for (const field of [
      "password",
      "passwordHash",
      "confirmPassword",
      "refreshToken",
    ]) {
      expect(
        Object.hasOwn(record, field),
        "Authentication JSON must not expose " + field,
      ).toBe(false);
    }
  }
  return body;
}

export async function assertErrorResponse(
  response: APIResponse,
): Promise<ErrorResponse> {
  expect(
    response.headers()["content-type"],
    "Error response content type",
  ).toContain("application/json");
  const body = await readJson(response);
  if (
    !isRecord(body) ||
    !Number.isSafeInteger(body.status) ||
    typeof body.error !== "string" ||
    typeof body.message !== "string" ||
    !body.message.trim() ||
    typeof body.path !== "string" ||
    typeof body.timestamp !== "string" ||
    !Number.isFinite(Date.parse(body.timestamp))
  ) {
    throw new Error(
      "Error JSON must contain status, error, a nonempty message, path, and a timestamp. Raw values omitted.",
    );
  }
  expect(body.status, "Error JSON status must match HTTP status").toBe(
    response.status(),
  );
  return {
    status: Number(body.status),
    error: body.error,
    message: body.message,
    path: body.path,
    timestamp: body.timestamp,
  };
}

export async function assertRegisterResponse(
  response: APIResponse,
): Promise<AuthResponse> {
  return assertAuthResponse(response, 201);
}

export async function assertCurrentUserResponse(
  response: APIResponse,
  expected: AuthResponse["user"],
): Promise<void> {
  expect(
    response.status(),
    "Access token must authorize the current-user endpoint",
  ).toBe(200);
  const body = await readJson(response);
  // A failed comparison must not expose unexpected credential fields in the response.
  expect(redact(body)).toMatchObject({
    id: expected.userId,
    firstName: expected.firstName,
    lastName: expected.lastName,
    email: expected.email,
    role: expected.role,
  });
}
