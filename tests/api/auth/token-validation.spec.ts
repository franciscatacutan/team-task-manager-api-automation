import { test } from "../../../src/fixtures/sessionFixtures";
import { assertCurrentUserResponse } from "../../../src/assertions/apiAssertions";
import { assertSessionError } from "../../../src/assertions/sessionAssertions";

const cases: Array<{ name: string; authorization?: string }> = [
  { name: "no Authorization header" },
  { name: "an empty Bearer header", authorization: "Bearer " },
  {
    name: "an unsupported authentication scheme",
    authorization: "Basic not-a-bearer",
  },
  { name: "a random non-JWT bearer", authorization: "Bearer not-a-token" },
  {
    name: "a JWT without a signature",
    authorization: "Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ",
  },
];

test.describe("API access-token validation", () => {
  for (const scenario of cases) {
    test("rejects " + scenario.name, async ({ newSessionContext }) => {
      const context = await newSessionContext();
      const headers: Record<string, string> =
        scenario.authorization === undefined
          ? {}
          : { Authorization: scenario.authorization };
      await assertSessionError(
        await context.users.getCurrentUser(headers),
        401,
        "/api/users/me",
        "UNAUTHORIZED",
      );
    });
  }

  test("accepts a real token and rejects modified signature, role, and lifetime claims", async ({
    apiSession,
  }) => {
    await assertCurrentUserResponse(
      await apiSession.users
        .withToken(apiSession.identity.token)
        .getCurrentUser(),
      apiSession.identity.user,
    );
    const [header, payload, signature] = apiSession.identity.token.split(".");
    if (!header || !payload || !signature)
      throw new Error("Expected a server-issued signed JWT.");
    const claims: unknown = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    );
    if (!claims || typeof claims !== "object")
      throw new Error("Expected object JWT claims.");
    const changedRole = Buffer.from(
      JSON.stringify({ ...claims, role: "SUPER_ADMIN" }),
    ).toString("base64url");
    const changedExpiry = Buffer.from(
      JSON.stringify({ ...claims, exp: Math.floor(Date.now() / 1000) + 86400 }),
    ).toString("base64url");
    const changedSignature =
      (signature.startsWith("A") ? "B" : "A") + signature.slice(1);
    for (const token of [
      header + "." + payload + "." + changedSignature,
      header + "." + changedRole + "." + signature,
      header + "." + changedExpiry + "." + signature,
    ]) {
      await assertSessionError(
        await apiSession.users.withToken(token).getCurrentUser(),
        401,
        "/api/users/me",
        "UNAUTHORIZED",
      );
    }
    await assertCurrentUserResponse(
      await apiSession.users
        .withToken(apiSession.identity.token)
        .getCurrentUser(),
      apiSession.identity.user,
    );
  });
});
