import type { APIRequestContext } from "@playwright/test";
import { mergeTests } from "@playwright/test";
import { AuthClient } from "../api/AuthClient";
import { UsersClient } from "../api/UsersClient";
import {
  assertAuthResponse,
  assertRegisterResponse,
} from "../assertions/apiAssertions";
import { env } from "../config/env";
import type { AuthResponse } from "../models/auth/AuthResponse";
import type { LoginRequest } from "../models/auth/LoginRequest";
import { UserRole } from "../models/auth/UserRole";
import { WorkspacePage } from "../pages/WorkspacePage";
import { RegistrationData } from "../data/RegistrationData";
import { test as registrationTest } from "./registrationFixtures";
import { test as loginTest } from "./loginFixtures";

const base = mergeTests(registrationTest, loginTest);

export type RefreshCookie = Awaited<
  ReturnType<APIRequestContext["storageState"]>
>["cookies"][number];
export interface SessionContext {
  request: APIRequestContext;
  auth: AuthClient;
  users: UsersClient;
}
interface SignedInSession extends SessionContext {
  identity: AuthResponse;
  credentials: LoginRequest;
}
type NewSessionContext = (
  cookie?: RefreshCookie | string,
) => Promise<SessionContext>;
type SessionPersona = "rotation" | "logout";
interface SessionWorkers {
  sessionAccounts: Record<SessionPersona, LoginRequest>;
  browserSessionAccount: LoginRequest;
}

interface SessionFixtures {
  sessionPersona: SessionPersona;
  newSessionContext: NewSessionContext;
  apiSession: SignedInSession;
  siblingSession: SignedInSession;
  workspace: WorkspacePage;
}

async function provisionSessionAccount(
  auth: AuthClient,
  data: RegistrationData,
): Promise<LoginRequest> {
  const payload = data.create();
  await assertRegisterResponse(await auth.register(payload));
  if ((await auth.logout()).status() !== 204)
    throw new Error("Could not revoke a session-account provisioning login.");
  return { email: payload.email, password: payload.password };
}

async function disposeSessionContexts(
  contexts: SessionContext[],
): Promise<void> {
  const failures: Error[] = [];
  for (const context of contexts) {
    try {
      const { cookies } = await context.request.storageState();
      if (
        cookies.some((cookie) => cookie.path === "/api/auth" && cookie.value)
      ) {
        const response = await context.auth.logout();
        if (response.status() !== 204)
          throw new Error(
            "Session-context teardown failed: HTTP " + response.status(),
          );
      }
    } catch (error) {
      failures.push(
        error instanceof Error ? error : new Error("Session teardown failed."),
      );
    } finally {
      try {
        await context.request.dispose();
      } catch (error) {
        failures.push(
          error instanceof Error
            ? error
            : new Error("Session-context disposal failed."),
        );
      }
    }
  }
  if (failures.length)
    throw new AggregateError(failures, "Session-context teardown failed.");
}

export const test = base.extend<SessionFixtures, SessionWorkers>({
  sessionPersona: ["rotation", { option: true }],
  sessionAccounts: [
    async ({ playwright, registrationAdmin }, use) => {
      const data = new RegistrationData(registrationAdmin);
      const request = await playwright.request.newContext({
        baseURL: env.apiBaseUrl,
      });
      const auth = new AuthClient(request);
      const accounts: Partial<Record<SessionPersona, LoginRequest>> = {};
      try {
        for (const persona of ["rotation", "logout"] as const) {
          accounts[persona] = await provisionSessionAccount(auth, data);
        }
        if (!accounts.rotation || !accounts.logout)
          throw new Error("Session account provisioning was incomplete.");
        await use({ rotation: accounts.rotation, logout: accounts.logout });
      } finally {
        try {
          await data.cleanup();
        } finally {
          await request.dispose();
        }
      }
    },
    { scope: "worker" },
  ],
  browserSessionAccount: [
    async ({ playwright, registrationAdmin }, use) => {
      const data = new RegistrationData(registrationAdmin);
      const request = await playwright.request.newContext({
        baseURL: env.apiBaseUrl,
      });
      try {
        await use(await provisionSessionAccount(new AuthClient(request), data));
      } finally {
        try {
          await data.cleanup();
        } finally {
          await request.dispose();
        }
      }
    },
    { scope: "worker" },
  ],
  testAccount: async ({ browserSessionAccount }, use) => {
    await use({ role: UserRole.USER, credentials: browserSessionAccount });
  },
  newSessionContext: async ({ playwright }, use) => {
    const contexts: SessionContext[] = [];
    const create: NewSessionContext = async (cookie) => {
      const origin = new URL(env.apiBaseUrl);
      const cookies: RefreshCookie[] =
        typeof cookie === "string"
          ? [
              {
                name: env.refreshCookieName,
                value: cookie,
                domain: origin.hostname,
                path: "/api/auth",
                expires: Date.now() / 1000 + 3600,
                httpOnly: true,
                secure: origin.protocol === "https:",
                sameSite: "Lax",
              },
            ]
          : cookie
            ? [cookie]
            : [];
      const request = await playwright.request.newContext({
        baseURL: env.apiBaseUrl,
        storageState: { cookies, origins: [] },
      });
      const context = {
        request,
        auth: new AuthClient(request),
        users: new UsersClient(request),
      };
      contexts.push(context);
      return context;
    };
    try {
      await use(create);
    } finally {
      await disposeSessionContexts(contexts);
    }
  },
  apiSession: async (
    { newSessionContext, sessionAccounts, sessionPersona },
    use,
  ) => {
    const context = await newSessionContext();
    const credentials = sessionAccounts[sessionPersona];
    const identity = await assertAuthResponse(
      await context.auth.login(credentials),
    );
    await use({ ...context, identity, credentials });
  },
  siblingSession: async ({ apiSession, newSessionContext }, use) => {
    const context = await newSessionContext();
    const identity = await assertAuthResponse(
      await context.auth.login(apiSession.credentials),
    );
    await use({ ...context, identity, credentials: apiSession.credentials });
  },
  workspace: async ({ loginPage, testAccount, page }, use) => {
    await loginPage.open();
    await loginPage.login(testAccount.credentials);
    const workspace = new WorkspacePage(page);
    await workspace.heading.waitFor({ state: "visible" });
    await use(workspace);
    // Login fixtures revoke only this isolated browser session at teardown.
  },
});

export { expect } from "@playwright/test";
