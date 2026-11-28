import { randomUUID } from "node:crypto";
import { env } from "../config/env";
import type { UsersClient } from "../api/UsersClient";
import type { RegisterRequest } from "../models/auth/RegisterRequest";

/** Fixture-scoped ownership boundary for disposable registration accounts. */
export class RegistrationData {
  private readonly marker = randomUUID();
  private readonly emails = new Set<string>();
  private counter = 0;

  constructor(private readonly users: UsersClient) {}

  create(): RegisterRequest {
    const email =
      "registration+" + this.marker + "-" + ++this.counter + "@example.test";
    const password = env.registrationPassword;
    this.rememberEmail(email);
    return {
      email,
      password,
      confirmPassword: password,
      firstName: "Automation",
      lastName: "Registration",
    };
  }

  rememberEmail(email: string | null | undefined): void {
    if (typeof email !== "string") return;
    const normalized = email.trim().toLowerCase();
    // Never enroll shared accounts or arbitrary addresses in cleanup.
    if (!normalized.includes(this.marker))
      throw new Error(
        "Registration cleanup can only track the generated namespace owned by this fixture.",
      );
    this.emails.add(normalized);
  }

  async cleanup(): Promise<void> {
    const failures: Error[] = [];
    for (const email of this.emails) {
      try {
        const response = await this.users.listUsers({
          search: email,
          size: 100,
          visibility: "ALL",
        });
        if (response.status() !== 200)
          throw new Error(
            "Registration cleanup lookup failed: HTTP " + response.status(),
          );
        const page: unknown = await response.json();
        if (
          !page ||
          typeof page !== "object" ||
          !("content" in page) ||
          !Array.isArray(page.content)
        )
          throw new Error(
            "Registration cleanup received an invalid user-list response.",
          );
        for (const entry of page.content as unknown[]) {
          if (
            !entry ||
            typeof entry !== "object" ||
            !("email" in entry) ||
            typeof entry.email !== "string" ||
            entry.email.toLowerCase() !== email
          )
            continue;
          if (!("id" in entry) || typeof entry.id !== "string")
            throw new Error(
              "Registration cleanup received an invalid user ID.",
            );
          if ("archivedAt" in entry && entry.archivedAt) continue;
          const archived = await this.users.archiveUser(entry.id);
          if (archived.status() !== 200)
            throw new Error(
              "Registration account archive failed: HTTP " + archived.status(),
            );
          const body: unknown = await archived.json();
          if (
            !body ||
            typeof body !== "object" ||
            !("archivedAt" in body) ||
            typeof body.archivedAt !== "string" ||
            !Number.isFinite(Date.parse(body.archivedAt))
          )
            throw new Error(
              "Registration cleanup did not confirm the account was archived.",
            );
        }
      } catch (error) {
        failures.push(
          error instanceof Error
            ? error
            : new Error("Registration cleanup failed."),
        );
      }
    }
    if (failures.length)
      throw new AggregateError(
        failures,
        "Could not clean up all registration test accounts.",
      );
  }
}
