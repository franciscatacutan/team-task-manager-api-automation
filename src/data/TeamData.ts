import { randomUUID } from "node:crypto";
import type { APIResponse } from "@playwright/test";
import type { TeamsClient } from "../api/TeamsClient";
import {
  assertArchived,
  assertTeam,
  assertTeamPage,
} from "../assertions/teamAssertions";
import type { Team, TeamPayload } from "../models/teams/Team";

/** Owns only teams returned by its create calls or found in its unique UI namespace. */
export class TeamData {
  readonly marker = randomUUID();
  private counter = 0;
  private readonly created = new Map<string, TeamsClient>();

  constructor(
    private readonly owner: TeamsClient,
    private readonly ownerId: string,
  ) {}

  name(label = "Automation Team"): string {
    return label + " " + this.marker + "-" + ++this.counter;
  }
  payload(): TeamPayload {
    return {
      name: this.name(),
      description: "Disposable automation workspace " + this.marker,
    };
  }
  async create(
    payload = this.payload(),
    client = this.owner,
  ): Promise<APIResponse> {
    const response = await client.create(payload);
    // Capture provenance before scenario assertions, including unexpected creation in a negative case.
    if (response.status() === 201) {
      const body: unknown = await response.json();
      if (
        body &&
        typeof body === "object" &&
        "key" in body &&
        typeof body.key === "string"
      )
        this.created.set(body.key, client);
      else throw new Error("Created team has no cleanup key.");
    }
    return response;
  }
  async createTeam(
    payload = this.payload(),
    client = this.owner,
  ): Promise<Team> {
    return assertTeam(await this.create(payload, client), 201);
  }
  useCleanupClient(key: string, client: TeamsClient): void {
    if (!this.created.has(key))
      throw new Error(
        "Cleanup authority can only change for a team created by this fixture.",
      );
    this.created.set(key, client);
  }
  async cleanup(): Promise<void> {
    const failures: Error[] = [];
    try {
      // Finds UI-created teams even if the scenario failed before capturing the response.
      const page = await assertTeamPage(
        await this.owner.list({
          search: this.marker,
          ownerId: this.ownerId,
          deletedFilter: "ACTIVE",
          size: 100,
        }),
      );
      if (page.totalPages > 1)
        throw new Error("Unexpectedly large owned-team cleanup result.");
      for (const entry of page.content) {
        if (
          !entry.name.toLowerCase().includes(this.marker) ||
          entry.owner.userId !== this.ownerId
        )
          throw new Error(
            "Cleanup refused a team outside its ownership namespace.",
          );
        this.created.set(entry.key, this.owner);
      }
    } catch (error) {
      failures.push(
        error instanceof Error
          ? error
          : new Error("Team cleanup lookup failed."),
      );
    }
    for (const [key, client] of this.created) {
      try {
        const current = await assertTeam(await client.getTeam(key));
        if (!current.isDeleted) await assertArchived(await client.archive(key));
        const archived = await assertTeam(await client.getTeam(key));
        if (!archived.isDeleted || !archived.deletedAt)
          throw new Error("Team cleanup did not confirm archival.");
      } catch (error) {
        failures.push(
          error instanceof Error
            ? error
            : new Error("Team archival cleanup failed."),
        );
      }
    }
    if (failures.length)
      throw new AggregateError(failures, "Owned team cleanup failed.");
  }
}
