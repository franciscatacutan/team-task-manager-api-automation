import type { APIRequestContext, APIResponse } from "@playwright/test";
import { expect } from "@playwright/test";
import { env } from "../config/env";

export async function assertRefreshCookie(
  request: APIRequestContext,
  response?: APIResponse,
): Promise<void> {
  if (response) {
    const header = response
      .headersArray()
      .find(
        (entry) =>
          entry.name.toLowerCase() === "set-cookie" &&
          entry.value.slice(0, entry.value.indexOf("=")).trim() ===
            env.refreshCookieName,
      );
    if (!header)
      throw new Error(
        "Authentication response must explicitly set the configured refresh cookie.",
      );
    const attributes = header.value
      .split(";")
      .slice(1)
      .map((value) => value.trim());
    expect(
      attributes.some((value) => /^HttpOnly$/i.test(value)),
      "Authentication Set-Cookie must declare HttpOnly",
    ).toBe(true);
    expect(
      attributes.some((value) => /^SameSite=(Lax|Strict|None)$/i.test(value)),
      "Authentication Set-Cookie must explicitly declare SameSite",
    ).toBe(true);
  }
  const { cookies } = await request.storageState();
  const cookie = cookies.find((entry) => entry.name === env.refreshCookieName);
  if (!cookie)
    throw new Error(
      "Authentication must issue the configured REFRESH_COOKIE_NAME cookie.",
    );
  expect(Boolean(cookie.value), "Refresh cookie must have a value").toBe(true);
  expect(cookie.httpOnly, "Refresh cookie must be HttpOnly").toBe(true);
  expect(cookie.path, "Refresh cookie must be scoped to authentication").toBe(
    "/api/auth",
  );
  expect(
    cookie.expires,
    "Refresh cookie must have a future expiry",
  ).toBeGreaterThan(Date.now() / 1000);
  // Lax/Strict/None and Secure vary between local and HTTPS app profiles.
  expect(
    ["Lax", "Strict", "None"].includes(cookie.sameSite),
    "Refresh cookie metadata must contain a supported SameSite mode",
  ).toBe(true);
  if (
    new URL(env.appBaseUrl).protocol === "https:" ||
    cookie.sameSite === "None"
  ) {
    expect(
      cookie.secure,
      "HTTPS and SameSite=None refresh cookies must be Secure",
    ).toBe(true);
  }
}
