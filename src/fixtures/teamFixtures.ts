import type { APIRequestContext } from "@playwright/test";
import { mergeTests } from "@playwright/test";
import { AuthClient } from "../api/AuthClient";
import { TeamsClient } from "../api/TeamsClient";
import {
  assertAuthResponse,
  assertRegisterResponse,
} from "../assertions/apiAssertions";
import { env } from "../config/env";
import { accountForRole } from "../config/testAccounts";
import { RegistrationData } from "../data/RegistrationData";
import { TeamData } from "../data/TeamData";
import type { AuthResponse } from "../models/auth/AuthResponse";
import type { LoginRequest } from "../models/auth/LoginRequest";
import { UserRole } from "../models/auth/UserRole";
import { TeamsPage } from "../pages/TeamsPage";
import { test as loginTest } from "./loginFixtures";
import { test as registrationTest } from "./registrationFixtures";

interface TeamActor {
  request: APIRequestContext;
  client: TeamsClient;
  identity: AuthResponse;
}
interface BrowserAdmin extends TeamActor {
  credentials: LoginRequest;
}
interface TeamWorkers {
  teamActors: Record<UserRole, TeamActor>;
  browserAdmin: BrowserAdmin;
}
interface TeamFixtures {
  teams: TeamsClient;
  teamOwnerId: string;
  teamData: TeamData;
  teamsPage: TeamsPage;
}

async function closeActors(
  actors: ReadonlyArray<{ request: APIRequestContext }>,
): Promise<void> {
  const failures: Error[] = [];
  for (const actor of actors) {
    try {
      const response = await new AuthClient(actor.request).logout();
      if (response.status() !== 204)
        throw new Error("Team actor logout failed: HTTP " + response.status());
    } catch (error) {
      failures.push(
        error instanceof Error ? error : new Error("Actor logout failed."),
      );
    }
    try {
      await actor.request.dispose();
    } catch (error) {
      failures.push(
        error instanceof Error ? error : new Error("Actor disposal failed."),
      );
    }
  }
  if (failures.length)
    throw new AggregateError(failures, "Team actor teardown failed.");
}

const base = mergeTests(registrationTest, loginTest);
export const test = base.extend<TeamFixtures, TeamWorkers>({
  teamActors: [
    async ({ playwright }, use) => {
      const contexts: APIRequestContext[] = [];
      const byRole: Partial<Record<UserRole, TeamActor>> = {};
      try {
        for (const role of Object.values(UserRole)) {
          const request = await playwright.request.newContext({
            baseURL: env.apiBaseUrl,
          });
          contexts.push(request);
          const identity = await assertAuthResponse(
            await new AuthClient(request).login(
              accountForRole(role).credentials,
            ),
          );
          if (identity.user.role !== role)
            throw new Error("Configured team actor has an unexpected role.");
          const actor = {
            request,
            identity,
            client: new TeamsClient(request).withToken(identity.token),
          };
          byRole[role] = actor;
        }
        if (!byRole.ADMIN || !byRole.USER || !byRole.SUPER_ADMIN)
          throw new Error("Missing team actor.");
        await use({
          ADMIN: byRole.ADMIN,
          USER: byRole.USER,
          SUPER_ADMIN: byRole.SUPER_ADMIN,
        });
      } finally {
        await closeActors(contexts.map((request) => ({ request })));
      }
    },
    { scope: "worker" },
  ],
  browserAdmin: [
    async ({ playwright, registrationAdmin }, use) => {
      const data = new RegistrationData(registrationAdmin);
      const request = await playwright.request.newContext({
        baseURL: env.apiBaseUrl,
      });
      let actor: BrowserAdmin | undefined;
      try {
        const payload = data.create();
        const initial = await assertRegisterResponse(
          await new AuthClient(request).register(payload),
        );
        const promotion = await registrationAdmin.updateUserRole(
          initial.user.userId,
          UserRole.ADMIN,
        );
        if (promotion.status() !== 204)
          throw new Error(
            "Disposable team administrator promotion failed: HTTP " +
              promotion.status(),
          );
        const credentials = {
          email: payload.email,
          password: payload.password,
        };
        const auth = new AuthClient(request);
        if ((await auth.logout()).status() !== 204)
          throw new Error("Provisioning session logout failed.");
        const identity = await assertAuthResponse(
          await auth.login(credentials),
        );
        if (identity.user.role !== UserRole.ADMIN)
          throw new Error("Disposable team actor must be an administrator.");
        actor = {
          request,
          identity,
          credentials,
          client: new TeamsClient(request).withToken(identity.token),
        };
        await use(actor);
      } finally {
        try {
          await data.cleanup();
        } finally {
          if (actor) await closeActors([actor]);
          else await request.dispose();
        }
      }
    },
    { scope: "worker" },
  ],
  teams: async ({ teamActors }, use) => {
    await use(teamActors.ADMIN.client);
  },
  teamOwnerId: async ({ teamActors }, use) => {
    await use(teamActors.ADMIN.identity.user.userId);
  },
  teamData: async ({ teams, teamOwnerId }, use) => {
    const data = new TeamData(teams, teamOwnerId);
    try {
      await use(data);
    } finally {
      await data.cleanup();
    }
  },
  teamsPage: async ({ loginPage, testAccount, page, teamData }, use) => {
    // Ensure browser-created records remain enrolled even when UI assertions fail.
    void teamData;
    await loginPage.open();
    await loginPage.login(testAccount.credentials);
    const teams = new TeamsPage(page);
    await teams.heading.waitFor({ state: "visible" });
    await use(teams);
  },
});

export const uiTest = test.extend({
  accountRole: UserRole.ADMIN,
  testAccount: async ({ browserAdmin, accountRole }, use) => {
    await use(
      accountRole === UserRole.ADMIN
        ? { role: UserRole.ADMIN, credentials: browserAdmin.credentials }
        : accountForRole(accountRole),
    );
  },
  teams: async ({ browserAdmin }, use) => {
    await use(browserAdmin.client);
  },
  teamOwnerId: async ({ browserAdmin }, use) => {
    await use(browserAdmin.identity.user.userId);
  },
});
export { expect } from "@playwright/test";
