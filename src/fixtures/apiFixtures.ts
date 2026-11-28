import { test as base } from "@playwright/test";
import { AuthClient } from "../api/AuthClient";
import { UsersClient } from "../api/UsersClient";

type ApiFixtures = {
  authClient: AuthClient;
  usersClient: UsersClient;
};

export const test = base.extend<ApiFixtures>({
  authClient: async ({ request }, use) => {
    await use(new AuthClient(request));
  },
  usersClient: async ({ request }, use) => {
    await use(new UsersClient(request));
  },
});

export { expect } from "@playwright/test";
