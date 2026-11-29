import { assertRefreshCookie } from "../../../src/assertions/authSessionAssertions";
import { randomUUID } from "node:crypto";
import { test, expect } from "../../../src/fixtures/loginFixtures";
import { env } from "../../../src/config/env";
import { UserRole } from "../../../src/models/auth/UserRole";
import type { LoginPayload } from "../../../src/models/auth/LoginRequest";
import {
  assertAuthResponse,
  assertCurrentUserResponse,
} from "../../../src/assertions/apiAssertions";
import { assertLoginRejected } from "../../../src/assertions/loginAssertions";

test.describe("API login", () => {
  for (const role of [UserRole.USER, UserRole.ADMIN, UserRole.SUPER_ADMIN]) {
    test.describe(role, () => {
      test.use({ accountRole: role });
      test("logs in and authorizes the expected user @smoke", async ({
        loginClient,
        usersClient,
        testAccount,
        request,
      }) => {
        const response = await loginClient.login(testAccount.credentials);
        const body = await assertAuthResponse(response);
        expect(body.user.email).toBe(
          testAccount.credentials.email.trim().toLowerCase(),
        );
        expect(body.user.role).toBe(testAccount.role);
        expect(
          body.token.length,
          "Access token minimum length",
        ).toBeGreaterThanOrEqual(env.minTokenLength);
        expect(response.headers()["cache-control"]).toContain("no-store");
        await assertRefreshCookie(request, response);
        const profile = await usersClient
          .withToken(body.token)
          .getCurrentUser();
        await assertCurrentUserResponse(profile, body.user);
      });
    });
  }

  test("accepts the registered email with different casing", async ({
    loginClient,
    testAccount,
  }) => {
    const response = await loginClient.login({
      ...testAccount.credentials,
      email: testAccount.credentials.email.toUpperCase(),
    });
    const body = await assertAuthResponse(response);
    expect(body.user.email).toBe(
      testAccount.credentials.email.trim().toLowerCase(),
    );
    expect(body.user.role).toBe(testAccount.role);
  });

  test("rejects a correct email with the wrong password, without applying registration password rules", async ({
    loginClient,
    testAccount,
    request,
  }) => {
    const password =
      testAccount.credentials.password === "wrong" ? "different" : "wrong";
    const response = await loginClient.login({
      email: testAccount.credentials.email,
      password,
    });
    await assertLoginRejected(response, request, 401);
  });

  test("rejects an unregistered email with the same generic credential error", async ({
    loginClient,
    request,
  }) => {
    const response = await loginClient.login({
      email: "unknown-" + randomUUID() + "@example.test",
      password: "NotARealAccount123!",
    });
    await assertLoginRejected(response, request, 401);
  });

  const validEmail = "validation@example.test";
  const password = "ValidationOnly123!";
  const invalidInputs: Array<{ name: string; payload: LoginPayload }> = [
    { name: "empty email", payload: { email: "", password } },
    { name: "empty password", payload: { email: validEmail, password: "" } },
    { name: "both fields empty", payload: { email: "", password: "" } },
    { name: "missing email", payload: { password } },
    { name: "missing password", payload: { email: validEmail } },
    { name: "empty JSON object", payload: {} },
    { name: "whitespace email", payload: { email: "   ", password } },
    {
      name: "whitespace password",
      payload: { email: validEmail, password: "   " },
    },
    { name: "null email", payload: { email: null, password } },
    { name: "null password", payload: { email: validEmail, password: null } },
    { name: "email without @", payload: { email: "invalid-email", password } },
    {
      name: "email without domain suffix",
      payload: { email: "user@nodomain", password },
    },
    {
      name: "email longer than 150 characters",
      payload: { email: "a".repeat(140) + "@example.test", password },
    },
    {
      name: "SQL-like malformed email",
      payload: { email: "' OR 1=1; --", password },
    },
    {
      name: "HTML-like malformed email",
      payload: { email: "<script>alert(1)</script>", password },
    },
  ];
  for (const { name, payload } of invalidInputs) {
    test(
      "rejects " + name + " with a validation error",
      async ({ loginClient, request }) => {
        await assertLoginRejected(
          await loginClient.login(payload),
          request,
          400,
        );
      },
    );
  }
});
