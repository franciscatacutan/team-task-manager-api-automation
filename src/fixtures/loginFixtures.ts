import type { APIRequestContext } from "@playwright/test";
import { AuthClient } from "../api/AuthClient";
import { env } from "../config/env";
import { accountForRole } from "../config/testAccounts";
import type { TestAccount } from "../config/testAccounts";
import { UserRole } from "../models/auth/UserRole";
import { LoginPage } from "../pages/LoginPage";
import { test as base } from "./apiFixtures";

type LoginFixtures = {
  accountRole: UserRole;
  testAccount: TestAccount;
  loginClient: AuthClient;
  loginPage: LoginPage;
};

async function endCreatedSession(
  client: AuthClient,
  request: APIRequestContext,
): Promise<void> {
  const { cookies } = await request.storageState();
  if (
    !cookies.some(
      (cookie) => cookie.path === "/api/auth" && Boolean(cookie.value),
    )
  )
    return;
  const response = await client.logout();
  try {
    if (response.status() !== 204) {
      throw new Error(
        "Login session cleanup failed (HTTP " +
          response.status() +
          "). Check that APP_BASE_URL matches the backend trusted frontend origin.",
      );
    }
  } finally {
    await response.dispose();
  }
}

export const test = base.extend<LoginFixtures>({
  accountRole: [UserRole.USER, { option: true }],
  testAccount: async ({ accountRole }, use) => {
    await use(accountForRole(accountRole));
  },
  loginClient: async ({ request }, use) => {
    const client = new AuthClient(request);
    try {
      await use(client);
    } finally {
      await endCreatedSession(client, request);
    }
  },
  loginPage: async ({ page, context }, use) => {
    try {
      await use(new LoginPage(page));
    } finally {
      // The app's own /api proxy shares the browser cookie origin, even when the direct API origin differs.
      await endCreatedSession(
        new AuthClient(context.request, env.appBaseUrl),
        context.request,
      );
    }
  },
});

export { expect } from "@playwright/test";
