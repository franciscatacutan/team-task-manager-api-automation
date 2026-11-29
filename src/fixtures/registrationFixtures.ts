import type { APIRequestContext } from "@playwright/test";
import { AuthClient } from "../api/AuthClient";
import { UsersClient } from "../api/UsersClient";
import { assertAuthResponse } from "../assertions/apiAssertions";
import { env } from "../config/env";
import { accountForRole } from "../config/testAccounts";
import { RegistrationData } from "../data/RegistrationData";
import { UserRole } from "../models/auth/UserRole";
import { RegistrationPage } from "../pages/RegistrationPage";
import { test as base } from "./apiFixtures";

interface RegistrationWorkerFixtures {
  registrationAdmin: UsersClient;
}
interface RegistrationFixtures {
  registrationData: RegistrationData;
  registrationClient: AuthClient;
  registrationPage: RegistrationPage;
}

async function revokeSession(
  client: AuthClient,
  request: APIRequestContext,
): Promise<void> {
  const { cookies } = await request.storageState();
  if (!cookies.some((cookie) => cookie.path === "/api/auth" && cookie.value))
    return;
  const response = await client.logout();
  if (response.status() !== 204)
    throw new Error(
      "Registration fixture session cleanup failed: HTTP " + response.status(),
    );
}

export const test = base.extend<
  RegistrationFixtures,
  RegistrationWorkerFixtures
>({
  registrationAdmin: [
    async ({ playwright }, use) => {
      const request = await playwright.request.newContext({
        baseURL: env.apiBaseUrl,
      });
      const auth = new AuthClient(request);
      try {
        const policy = await auth.registrationPolicy();
        const policyBody: unknown = await policy.json();
        if (
          policy.status() !== 200 ||
          !policyBody ||
          typeof policyBody !== "object" ||
          !("openRegistration" in policyBody) ||
          policyBody.openRegistration !== true
        ) {
          throw new Error(
            "This registration milestone requires an isolated test environment with open registration enabled.",
          );
        }
        const response = await auth.login(
          accountForRole(UserRole.SUPER_ADMIN).credentials,
        );
        const session = await assertAuthResponse(response);
        if (session.user.role !== UserRole.SUPER_ADMIN)
          throw new Error(
            "Registration cleanup requires the configured dedicated super-admin account.",
          );
        await use(new UsersClient(request).withToken(session.token));
      } finally {
        try {
          await revokeSession(auth, request);
        } finally {
          await request.dispose();
        }
      }
    },
    { scope: "worker" },
  ],
  registrationData: async ({ registrationAdmin }, use) => {
    const data = new RegistrationData(registrationAdmin);
    try {
      await use(data);
    } finally {
      await data.cleanup();
    }
  },
  registrationClient: async ({ request, registrationData }, use) => {
    // Depend on registrationData so its cleanup also runs after unexpected registration success.
    void registrationData;
    const client = new AuthClient(request);
    try {
      await use(client);
    } finally {
      await revokeSession(client, request);
    }
  },
  registrationPage: async ({ page, registrationData }, use) => {
    void registrationData;
    await use(new RegistrationPage(page));
    // The owned account archive revokes browser sessions; the browser context is then disposed.
  },
});

export { expect } from "@playwright/test";
