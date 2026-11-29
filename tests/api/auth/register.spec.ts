import { test, expect } from "../../../src/fixtures/registrationFixtures";
import {
  assertAuthResponse,
  assertCurrentUserResponse,
  assertRegisterResponse,
} from "../../../src/assertions/apiAssertions";
import { assertRefreshCookie } from "../../../src/assertions/authSessionAssertions";
import { assertRegistrationRejected } from "../../../src/assertions/registrationAssertions";
import type {
  RegisterPayload,
  RegisterRequest,
} from "../../../src/models/auth/RegisterRequest";
import { UserRole } from "../../../src/models/auth/UserRole";

const validationError = { status: 400, error: "VALIDATION_ERROR" } as const;

test.describe("API registration", () => {
  test("advertises open registration without caching the policy", async ({
    registrationClient,
  }) => {
    const response = await registrationClient.registrationPolicy();
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ openRegistration: true });
    expect(response.headers()["cache-control"]).toContain("no-store");
  });

  test("creates a USER account, authenticates it, and stores the supplied password @smoke", async ({
    registrationClient,
    registrationData,
    usersClient,
    request,
  }) => {
    const payload = registrationData.create();
    const response = await registrationClient.register(payload);
    const body = await assertRegisterResponse(response);
    expect(body.user).toMatchObject({
      email: payload.email,
      firstName: payload.firstName,
      lastName: payload.lastName,
      role: UserRole.USER,
    });
    expect(response.headers()["cache-control"]).toContain("no-store");
    await assertRefreshCookie(request, response);
    await assertCurrentUserResponse(
      await usersClient.withToken(body.token).getCurrentUser(),
      body.user,
    );
    expect((await registrationClient.logout()).status()).toBe(204);
    const signedIn = await assertAuthResponse(
      await registrationClient.login({
        email: payload.email,
        password: payload.password,
      }),
    );
    expect(signedIn.user.userId).toBe(body.user.userId);
  });

  test("normalizes email casing and trims names with hyphens and apostrophes", async ({
    registrationClient,
    registrationData,
  }) => {
    const payload = registrationData.create();
    const body = await assertRegisterResponse(
      await registrationClient.register({
        ...payload,
        email: payload.email.toUpperCase(),
        firstName: "  Mary-Jane  ",
        lastName: "  O'Brien  ",
      }),
    );
    expect(body.user).toMatchObject({
      email: payload.email,
      firstName: "Mary-Jane",
      lastName: "O'Brien",
    });
  });

  test("accepts accented names", async ({
    registrationClient,
    registrationData,
  }) => {
    const body = await assertRegisterResponse(
      await registrationClient.register({
        ...registrationData.create(),
        firstName: "Ángel",
        lastName: "García",
      }),
    );
    expect(body.user).toMatchObject({ firstName: "Ángel", lastName: "García" });
  });

  test("accepts names at the 100-character boundary", async ({
    registrationClient,
    registrationData,
  }) => {
    const payload = {
      ...registrationData.create(),
      firstName: "A".repeat(100),
      lastName: "B".repeat(100),
    };
    const body = await assertRegisterResponse(
      await registrationClient.register(payload),
    );
    expect(body.user.firstName).toBe(payload.firstName);
    expect(body.user.lastName).toBe(payload.lastName);
  });

  for (const uppercase of [false, true]) {
    test(
      "rejects a duplicate email" + (uppercase ? " regardless of casing" : ""),
      async ({ registrationClient, registrationData, request }) => {
        const payload = registrationData.create();
        await assertRegisterResponse(
          await registrationClient.register(payload),
        );
        expect((await registrationClient.logout()).status()).toBe(204);
        await assertRegistrationRejected(
          await registrationClient.register({
            ...payload,
            email: uppercase ? payload.email.toUpperCase() : payload.email,
          }),
          request,
          {
            status: 409,
            error: "EMAIL_ALREADY_EXISTS",
            message: "Email is already in use",
          },
        );
      },
    );
  }

  test("rejects mismatched strong passwords", async ({
    registrationClient,
    registrationData,
    request,
  }) => {
    const payload = registrationData.create();
    const confirmation =
      payload.password === "DifferentStrong123!"
        ? "AnotherStrong456!"
        : "DifferentStrong123!";
    await assertRegistrationRejected(
      await registrationClient.register({
        ...payload,
        confirmPassword: confirmation,
      }),
      request,
      { status: 400, error: "BAD_REQUEST", message: "Passwords do not match" },
    );
  });

  test("rejects a well-formed but unavailable invitation", async ({
    registrationClient,
    registrationData,
    request,
  }) => {
    await assertRegistrationRejected(
      await registrationClient.register({
        ...registrationData.create(),
        inviteToken: "A".repeat(43),
      }),
      request,
      {
        status: 400,
        error: "BAD_REQUEST",
        message:
          "Invite is unavailable. Check the invited email or ask your team manager for a new link.",
      },
    );
  });

  const requiredFields = [
    "email",
    "firstName",
    "lastName",
    "password",
    "confirmPassword",
  ] as const;
  for (const field of requiredFields) {
    for (const kind of ["missing", "empty", "null", "whitespace"] as const) {
      test(
        "rejects " + kind + " " + field,
        async ({ registrationClient, registrationData, request }) => {
          const payload: RegisterPayload = registrationData.create();
          if (kind === "missing") delete payload[field];
          else
            payload[field] =
              kind === "null" ? null : kind === "empty" ? "" : "   ";
          await assertRegistrationRejected(
            await registrationClient.register(payload),
            request,
            validationError,
          );
        },
      );
    }
  }

  const invalidValues: Array<{
    name: string;
    change: (data: RegisterRequest) => RegisterPayload;
  }> = [
    {
      name: "email without @",
      change: (data) => ({ ...data, email: data.email.replace("@", "-") }),
    },
    {
      name: "email without a domain suffix",
      change: (data) => ({
        ...data,
        email: data.email.replace("@example.test", "@nodomain"),
      }),
    },
    {
      name: "email longer than 150 characters",
      change: (data) => ({
        ...data,
        email: data.email.replace("@", "a".repeat(110) + "@"),
      }),
    },
    {
      name: "script markup in first name",
      change: (data) => ({ ...data, firstName: "<script>alert(1)</script>" }),
    },
    {
      name: "digits in last name",
      change: (data) => ({ ...data, lastName: "User123" }),
    },
    {
      name: "first name longer than 100 characters",
      change: (data) => ({ ...data, firstName: "A".repeat(101) }),
    },
    {
      name: "last name longer than 100 characters",
      change: (data) => ({ ...data, lastName: "B".repeat(101) }),
    },
    { name: "empty JSON object", change: () => ({}) },
    {
      name: "malformed invitation token",
      change: (data) => ({ ...data, inviteToken: "invalid-invitation" }),
    },
  ];
  for (const { name, change } of invalidValues) {
    test(
      "rejects " + name,
      async ({ registrationClient, registrationData, request }) => {
        const payload = change(registrationData.create());
        if (payload.email) registrationData.rememberEmail(payload.email);
        await assertRegistrationRejected(
          await registrationClient.register(payload),
          request,
          validationError,
        );
      },
    );
  }

  const weakPasswords = [
    { name: "too short", value: "Ab1!" },
    { name: "no uppercase letter", value: "securepass123!" },
    { name: "no lowercase letter", value: "SECUREPASS123!" },
    { name: "no digit", value: "SecurePass!!!" },
    { name: "no special character", value: "SecurePass123" },
  ];
  for (const field of ["password", "confirmPassword"] as const) {
    for (const weak of weakPasswords) {
      test(
        "rejects " + field + " with " + weak.name,
        async ({ registrationClient, registrationData, request }) => {
          const payload = { ...registrationData.create(), [field]: weak.value };
          await assertRegistrationRejected(
            await registrationClient.register(payload),
            request,
            validationError,
          );
        },
      );
    }
  }
});
