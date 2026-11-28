import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { config } from "dotenv";

// Existing process variables take precedence over the local file.
config({ path: resolve(__dirname, "../../.env"), quiet: true });

function requiredEnv(key: string): string {
  const value = process.env[key];
  if (!value?.trim()) {
    throw new Error(
      "[env] Set " +
        key +
        " in .env or the execution environment. See .env.example.",
    );
  }
  // Password whitespace can be significant.
  return key.endsWith("_PASSWORD") ? value : value.trim();
}

function originEnv(key: string, fallback: string): string {
  const value = process.env[key]?.trim() || fallback;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("[env] " + key + " must be an absolute HTTP(S) origin.");
  }
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/"
  ) {
    throw new Error(
      "[env] " +
        key +
        " must be an HTTP(S) origin without credentials, /api, or other path/query components.",
    );
  }
  return url.origin;
}

function booleanEnv(key: string, fallback = false): boolean {
  const value = process.env[key]?.trim().toLowerCase();
  if (!value) return fallback;
  if (value === "true" || value === "1") return true;
  if (value === "false" || value === "0") return false;
  throw new Error("[env] " + key + " must be true, false, 1, or 0.");
}

function positiveIntegerEnv(key: string, fallback: number): number {
  const value = process.env[key]?.trim();
  if (!value) return fallback;
  const parsed = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(parsed) || parsed < 1) {
    throw new Error("[env] " + key + " must be a positive integer.");
  }
  return parsed;
}

// Generate once in the runner; workers inherit it and the reporter can redact it.
if (!process.env.REGISTRATION_TEST_PASSWORD?.trim()) {
  process.env.REGISTRATION_TEST_PASSWORD =
    "Test" + randomBytes(16).toString("hex") + "Aa1!";
}

export const env = {
  get registrationPassword() {
    return requiredEnv("REGISTRATION_TEST_PASSWORD");
  },
  apiBaseUrl: originEnv("API_BASE_URL", "http://localhost:8080"),
  appBaseUrl: originEnv("APP_BASE_URL", "http://localhost:5173"),
  debugRequests: booleanEnv("DEBUG_REQUESTS"),
  ci: booleanEnv("CI"),
  minTokenLength: positiveIntegerEnv("MIN_TOKEN_LENGTH", 100),
  refreshCookieName: process.env.REFRESH_COOKIE_NAME?.trim() || "refresh_token",
  // Credentials and token fixtures are required only when their scenarios use them.
  get superAdminEmail() {
    return requiredEnv("SUPER_ADMIN_EMAIL");
  },
  get superAdminPassword() {
    return requiredEnv("SUPER_ADMIN_PASSWORD");
  },
  get adminEmail() {
    return requiredEnv("ADMIN_EMAIL");
  },
  get adminPassword() {
    return requiredEnv("ADMIN_PASSWORD");
  },
  get userEmail() {
    return requiredEnv("USER_EMAIL");
  },
  get userPassword() {
    return requiredEnv("USER_PASSWORD");
  },
  get expiredToken() {
    return requiredEnv("EXPIRED_TOKEN");
  },
} as const;
