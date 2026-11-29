import { env } from "../../../src/config/env";
import { test, expect } from "../../../src/fixtures/sessionFixtures";
import { LoginPage } from "../../../src/pages/LoginPage";
import {
  assertSessionError,
  refreshCookie,
} from "../../../src/assertions/sessionAssertions";

const loginUrl = /\/login\/?$/;
const teamsUrl = /\/teams\/?$/;

test.describe("UI sessions and logout", () => {
  test("reload restores the user through real refresh without persisting tokens @smoke", async ({
    workspace,
    page,
    context,
  }) => {
    await expect(workspace.heading).toBeVisible();
    const original = await refreshCookie(context.request);
    const refreshed = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/auth/refresh" &&
        response.request().method() === "POST" &&
        response.status() === 200,
    );
    await page.reload();
    await refreshed;
    await expect(page).toHaveURL(teamsUrl);
    await expect(workspace.heading).toBeVisible();
    const rotated = await refreshCookie(context.request);
    expect(
      rotated.value !== original.value,
      "Browser reload must rotate its refresh cookie",
    ).toBe(true);
    const state = await page.evaluate(() =>
      JSON.stringify({
        local: { ...localStorage },
        session: { ...sessionStorage },
      }),
    );
    expect(
      state.includes(rotated.value),
      "Refresh tokens must not be stored in Web Storage",
    ).toBe(false);
    expect(
      /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/.test(state),
      "Access tokens must not be stored in Web Storage",
    ).toBe(false);
    expect(
      await page.evaluate(
        (name) => document.cookie.includes(name + "="),
        env.refreshCookieName,
      ),
      "Refresh cookie must be inaccessible to page scripts",
    ).toBe(false);
  });

  test("UI logout revokes the saved cookie and blocks protected navigation and history @smoke", async ({
    workspace,
    page,
    context,
    newSessionContext,
  }) => {
    const cookie = await refreshCookie(context.request);
    await workspace.logout();
    const login = new LoginPage(page);
    await expect(page).toHaveURL(loginUrl);
    await expect(login.form).toBeVisible();
    expect(
      (await context.cookies()).some(
        (cookie) => cookie.name === env.refreshCookieName && cookie.value,
      ),
      "Logout must remove the browser refresh cookie",
    ).toBe(false);
    const old = await newSessionContext(cookie);
    await assertSessionError(
      await old.auth.refreshToken(),
      401,
      "/api/auth/refresh",
      "UNAUTHORIZED",
    );
    await page.goto("/teams");
    await expect(page).toHaveURL(loginUrl);
    await page.goBack();
    await expect(login.form).toBeVisible();
    await page.reload();
    await expect(login.form).toBeVisible();
  });

  test("logout in one tab signs out another tab sharing the session", async ({
    workspace,
    page,
    context,
  }) => {
    const second = await context.newPage();
    try {
      await second.goto(env.appBaseUrl + "/teams");
      await expect(
        second.getByRole("heading", { name: "Choose a team", exact: true }),
      ).toBeVisible();
      await workspace.logout();
      await expect(page).toHaveURL(loginUrl);
      await expect(second).toHaveURL(loginUrl);
      await expect(new LoginPage(second).form).toBeVisible();
      await second.reload();
      await expect(new LoginPage(second).form).toBeVisible();
    } finally {
      await second.close();
    }
  });

  test("reload rejects a session revoked outside the browser", async ({
    workspace,
    page,
    context,
    newSessionContext,
  }) => {
    await expect(workspace.heading).toBeVisible();
    const cookie = await refreshCookie(context.request);
    const outside = await newSessionContext(cookie);
    expect((await outside.auth.logout()).status()).toBe(204);
    // The external context clears its own cookie; the browser still presents its now-revoked cookie.
    const rejected = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/auth/refresh" &&
        response.status() === 401,
    );
    await page.reload();
    await rejected;
    await expect(page).toHaveURL(loginUrl);
    await expect(new LoginPage(page).form).toBeVisible();
  });

  test("a simulated protected-request 401 causes real refresh and a successful retry", async ({
    workspace,
    page,
  }) => {
    await expect(workspace.heading).toBeVisible();
    let injected = false;
    let attempts = 0;
    let refreshedAfter401 = false;
    page.on("response", (response) => {
      if (
        injected &&
        new URL(response.url()).pathname === "/api/auth/refresh" &&
        response.status() === 200
      )
        refreshedAfter401 = true;
    });
    await page.route(
      (url) => url.pathname === "/api/teams",
      async (route) => {
        if (route.request().method() !== "GET") {
          await route.continue();
          return;
        }
        attempts++;
        if (!injected) {
          injected = true;
          await route.fulfill({
            status: 401,
            json: {
              status: 401,
              error: "UNAUTHORIZED",
              message: "Simulated expired access response",
              path: "/api/teams",
              timestamp: new Date().toISOString(),
            },
          });
        } else await route.continue();
      },
    );
    await page.reload();
    await expect(workspace.heading).toBeVisible();
    await expect.poll(() => attempts).toBeGreaterThanOrEqual(2);
    await expect.poll(() => refreshedAfter401).toBe(true);
    await expect(page).toHaveURL(teamsUrl);
  });

  test("failed logout preserves the session and lets the user retry", async ({
    workspace,
    page,
  }) => {
    await expect(workspace.heading).toBeVisible();
    let failed = false;
    await page.route(
      (url) => url.pathname === "/api/auth/logout",
      async (route) => {
        if (!failed) {
          failed = true;
          await route.fulfill({
            status: 503,
            json: { message: "Simulated temporary logout failure" },
          });
        } else await route.continue();
      },
    );
    await workspace.logout();
    const alert = page
      .getByRole("alert")
      .filter({ hasText: "Could not confirm sign out." });
    await expect(alert).toBeVisible();
    await expect(workspace.heading).toBeVisible();
    await expect(page).toHaveURL(teamsUrl);
    await alert
      .getByRole("button", { name: "Retry sign out", exact: true })
      .click();
    await expect(page).toHaveURL(loginUrl);
    await expect(new LoginPage(page).form).toBeVisible();
  });
});
