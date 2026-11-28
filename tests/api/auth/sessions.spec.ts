import { test, expect } from "../../../src/fixtures/sessionFixtures";
import {
  assertAuthResponse,
  assertCurrentUserResponse,
} from "../../../src/assertions/apiAssertions";
import { assertRefreshCookie } from "../../../src/assertions/authSessionAssertions";
import {
  assertLogout,
  assertOriginRejected,
  assertSessionError,
  refreshCookie,
  sessionId,
} from "../../../src/assertions/sessionAssertions";

const refreshPath = "/api/auth/refresh";
const logoutPath = "/api/auth/logout";
const profilePath = "/api/users/me";

test.describe("API sessions and logout", () => {
  test.describe("Refresh-family lifecycle", () => {
    test.use({ sessionPersona: "rotation" });
    test("rotates refresh credentials while keeping prior access valid until logout @smoke", async ({
      apiSession,
    }) => {
      const original = await refreshCookie(apiSession.request);
      const response = await apiSession.auth.refreshToken();
      const renewed = await assertAuthResponse(response);
      await assertRefreshCookie(apiSession.request, response);
      expect(response.headers()["cache-control"]).toContain("no-store");
      expect(renewed.user).toEqual(apiSession.identity.user);
      expect(
        renewed.token !== apiSession.identity.token,
        "Refresh must issue a different access token",
      ).toBe(true);
      expect(
        (await refreshCookie(apiSession.request)).value !== original.value,
        "Refresh cookie must rotate",
      ).toBe(true);
      expect(
        sessionId(renewed.token) === sessionId(apiSession.identity.token),
        "Refresh must retain its session family",
      ).toBe(true);
      for (const identity of [apiSession.identity, renewed])
        await assertCurrentUserResponse(
          await apiSession.users.withToken(identity.token).getCurrentUser(),
          identity.user,
        );
      await assertLogout(
        await apiSession.auth.withToken(renewed.token).logout(),
        apiSession.request,
      );
      for (const identity of [apiSession.identity, renewed])
        await assertSessionError(
          await apiSession.users.withToken(identity.token).getCurrentUser(),
          401,
          profilePath,
          "UNAUTHORIZED",
        );
    });

    test("rejects refresh without a cookie", async ({ newSessionContext }) => {
      const context = await newSessionContext();
      await assertSessionError(
        await context.auth.refreshToken(),
        401,
        refreshPath,
        "INVALID_CREDENTIALS",
      );
    });

    test("does not accept an access bearer as a refresh credential", async ({
      apiSession,
      newSessionContext,
    }) => {
      const blank = await newSessionContext();
      await assertSessionError(
        await blank.auth.withToken(apiSession.identity.token).refreshToken(),
        401,
        refreshPath,
        "INVALID_CREDENTIALS",
      );
      await assertCurrentUserResponse(
        await apiSession.users
          .withToken(apiSession.identity.token)
          .getCurrentUser(),
        apiSession.identity.user,
      );
    });

    test("rejects an unknown refresh cookie", async ({ newSessionContext }) => {
      const context = await newSessionContext("not-issued-by-this-server");
      await assertSessionError(
        await context.auth.refreshToken(),
        401,
        refreshPath,
        "UNAUTHORIZED",
      );
    });

    test("rejects missing and untrusted refresh origins without changing the session", async ({
      apiSession,
    }) => {
      const before = await refreshCookie(apiSession.request);
      for (const origin of [null, "https://untrusted.example.test"]) {
        const response = await apiSession.auth.refreshToken(origin);
        await assertOriginRejected(response, refreshPath, origin);
        expect(
          response
            .headersArray()
            .some((header) => header.name.toLowerCase() === "set-cookie"),
        ).toBe(false);
        expect(
          (await refreshCookie(apiSession.request)).value === before.value,
          "Rejected refresh must retain its cookie",
        ).toBe(true);
      }
      await assertAuthResponse(await apiSession.auth.refreshToken());
    });

    test("replayed refresh cookies revoke their family while another login remains valid", async ({
      apiSession,
      siblingSession,
      newSessionContext,
    }) => {
      const original = await refreshCookie(apiSession.request);
      const renewed = await assertAuthResponse(
        await apiSession.auth.refreshToken(),
      );
      const replay = await newSessionContext(original);
      await assertSessionError(
        await replay.auth.refreshToken(),
        401,
        refreshPath,
        "UNAUTHORIZED",
      );
      for (const token of [apiSession.identity.token, renewed.token])
        await assertSessionError(
          await apiSession.users.withToken(token).getCurrentUser(),
          401,
          profilePath,
          "UNAUTHORIZED",
        );
      await assertSessionError(
        await apiSession.auth.refreshToken(),
        401,
        refreshPath,
        "UNAUTHORIZED",
      );
      await assertCurrentUserResponse(
        await siblingSession.users
          .withToken(siblingSession.identity.token)
          .getCurrentUser(),
        siblingSession.identity.user,
      );
      await assertAuthResponse(await siblingSession.auth.refreshToken());
    });

    test("concurrent use of one refresh cookie revokes the winning descendant after replay detection", async ({
      apiSession,
      newSessionContext,
    }) => {
      const original = await refreshCookie(apiSession.request);
      const first = await newSessionContext(original);
      const second = await newSessionContext(original);
      const responses = await Promise.all([
        first.auth.refreshToken(),
        second.auth.refreshToken(),
      ]);
      expect(responses.map((response) => response.status()).sort()).toEqual([
        200, 401,
      ]);
      const accepted = responses.find((response) => response.status() === 200);
      if (!accepted) throw new Error("One refresh must initially succeed.");
      const winner = await assertAuthResponse(accepted);
      await assertSessionError(
        await apiSession.users.withToken(winner.token).getCurrentUser(),
        401,
        profilePath,
        "UNAUTHORIZED",
      );
      await assertSessionError(
        await apiSession.users
          .withToken(apiSession.identity.token)
          .getCurrentUser(),
        401,
        profilePath,
        "UNAUTHORIZED",
      );
    });

    test("logout using a stale cookie revokes its rotated descendant", async ({
      apiSession,
      newSessionContext,
    }) => {
      const original = await refreshCookie(apiSession.request);
      const renewed = await assertAuthResponse(
        await apiSession.auth.refreshToken(),
      );
      const stale = await newSessionContext(original);
      await assertLogout(await stale.auth.logout(), stale.request);
      await assertSessionError(
        await apiSession.users.withToken(renewed.token).getCurrentUser(),
        401,
        profilePath,
        "UNAUTHORIZED",
      );
      await assertSessionError(
        await apiSession.auth.refreshToken(),
        401,
        refreshPath,
        "UNAUTHORIZED",
      );
    });
  });
  test.describe("Logout lifecycle", () => {
    test.use({ sessionPersona: "logout" });
    test("logout clears the cookie and immediately rejects access and refresh @smoke", async ({
      apiSession,
      newSessionContext,
    }) => {
      const cookie = await refreshCookie(apiSession.request);
      await assertLogout(
        await apiSession.auth.withToken(apiSession.identity.token).logout(),
        apiSession.request,
      );
      await assertSessionError(
        await apiSession.users
          .withToken(apiSession.identity.token)
          .getCurrentUser(),
        401,
        profilePath,
        "UNAUTHORIZED",
      );
      const oldCookie = await newSessionContext(cookie);
      await assertSessionError(
        await oldCookie.auth.refreshToken(),
        401,
        refreshPath,
        "UNAUTHORIZED",
      );
    });

    test("cookie-only logout revokes the session", async ({ apiSession }) => {
      await assertLogout(await apiSession.auth.logout(), apiSession.request);
      await assertSessionError(
        await apiSession.users
          .withToken(apiSession.identity.token)
          .getCurrentUser(),
        401,
        profilePath,
        "UNAUTHORIZED",
      );
    });

    test("a bearer can log out with either a missing or an unknown cookie", async ({
      apiSession,
      siblingSession,
      newSessionContext,
    }) => {
      for (const [session, cookie] of [
        [apiSession, undefined],
        [siblingSession, "unknown-cookie"],
      ] as const) {
        const context = await newSessionContext(cookie);
        await assertLogout(
          await context.auth.withToken(session.identity.token).logout(),
          context.request,
        );
        await assertSessionError(
          await session.users
            .withToken(session.identity.token)
            .getCurrentUser(),
          401,
          profilePath,
          "UNAUTHORIZED",
        );
      }
    });

    test("a valid bearer selects its session when the cookie belongs to another login", async ({
      apiSession,
      siblingSession,
      newSessionContext,
    }) => {
      const mixed = await newSessionContext(
        await refreshCookie(siblingSession.request),
      );
      await assertLogout(
        await mixed.auth.withToken(apiSession.identity.token).logout(),
        mixed.request,
      );
      await assertSessionError(
        await apiSession.users
          .withToken(apiSession.identity.token)
          .getCurrentUser(),
        401,
        profilePath,
        "UNAUTHORIZED",
      );
      await assertCurrentUserResponse(
        await siblingSession.users
          .withToken(siblingSession.identity.token)
          .getCurrentUser(),
        siblingSession.identity.user,
      );
    });

    test("an invalid bearer does not block cookie-based logout", async ({
      apiSession,
    }) => {
      await assertLogout(
        await apiSession.auth.withToken("invalid-access-token").logout(),
        apiSession.request,
      );
      await assertSessionError(
        await apiSession.users
          .withToken(apiSession.identity.token)
          .getCurrentUser(),
        401,
        profilePath,
        "UNAUTHORIZED",
      );
    });

    test("logout is idempotent without an authenticated session", async ({
      newSessionContext,
    }) => {
      const context = await newSessionContext();
      await assertLogout(await context.auth.logout(), context.request);
      await assertLogout(
        await context.auth.withToken("invalid-access-token").logout(),
        context.request,
      );
    });

    test("missing and untrusted logout origins do not revoke or clear the session", async ({
      apiSession,
    }) => {
      const original = await refreshCookie(apiSession.request);
      for (const origin of [null, "https://untrusted.example.test"]) {
        const response = await apiSession.auth
          .withToken(apiSession.identity.token)
          .logout(origin);
        await assertOriginRejected(response, logoutPath, origin);
        expect(
          response
            .headersArray()
            .some((header) => header.name.toLowerCase() === "set-cookie"),
        ).toBe(false);
        expect(
          (await refreshCookie(apiSession.request)).value === original.value,
          "Rejected logout must retain the cookie",
        ).toBe(true);
        await assertCurrentUserResponse(
          await apiSession.users
            .withToken(apiSession.identity.token)
            .getCurrentUser(),
          apiSession.identity.user,
        );
      }
    });
  });
});
