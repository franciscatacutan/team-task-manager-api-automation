import { randomUUID } from "node:crypto";
import type { ProjectsClient } from "../api/ProjectsClient";
import type { CreateProjectPayload } from "../models/projects/Project";
import { assertProject, assertProjects } from "../assertions/projectAssertions";
/** Owns returned creation keys and UI records within one test-owned team's unique namespace. */
export class ProjectData {
  readonly marker = randomUUID();
  private counter = 0;
  private readonly created = new Map<
    string,
    { teamKey: string; key: string }
  >();
  constructor(
    readonly teamKey: string,
    private readonly owner: ProjectsClient,
  ) {}
  name(label = "Automation Project"): string {
    return label + " " + this.marker + "-" + ++this.counter;
  }
  payload() {
    return {
      name: this.name(),
      description: "Disposable creation scenario " + this.marker,
    };
  }

  async create(
    payload: CreateProjectPayload = this.payload(),
    client = this.owner,
    teamKey = this.teamKey,
  ) {
    const response = await client.create(teamKey, payload);
    // Capture provenance before scenario assertions, including unexpected success in a negative case.
    if (response.status() === 201) {
      const body: unknown = await response.json();
      if (
        !body ||
        typeof body !== "object" ||
        !("key" in body) ||
        typeof body.key !== "string"
      )
        throw new Error("Created project has no cleanup key.");
      this.created.set(teamKey + "." + body.key, { teamKey, key: body.key });
    }
    return response;
  }

  async createProject(
    payload: CreateProjectPayload = this.payload(),
    client = this.owner,
    teamKey = this.teamKey,
  ) {
    return assertProject(await this.create(payload, client, teamKey), 201);
  }

  async cleanup(): Promise<void> {
    const failures: Error[] = [];
    try {
      const first = await assertProjects(
        await this.owner.list(this.teamKey, {
          search: this.marker,
          deletedFilter: "ALL",
          size: 100,
        }),
      );
      const entries = [...first.content];
      for (let page = 1; page < first.totalPages; page++)
        entries.push(
          ...(
            await assertProjects(
              await this.owner.list(this.teamKey, {
                search: this.marker,
                deletedFilter: "ALL",
                size: 100,
                page,
              }),
            )
          ).content,
        );
      for (const entry of entries) {
        if (
          !this.created.has(this.teamKey + "." + entry.key) &&
          !entry.name.toLowerCase().includes(this.marker)
        )
          throw new Error(
            "Project cleanup refused a record outside its namespace.",
          );
        this.created.set(this.teamKey + "." + entry.key, {
          teamKey: this.teamKey,
          key: entry.key,
        });
      }
    } catch (error) {
      failures.push(
        error instanceof Error
          ? error
          : new Error("Project cleanup lookup failed."),
      );
    }
    for (const { teamKey, key } of this.created.values()) {
      try {
        const current = await assertProject(
          await this.owner.getProject(teamKey, key),
        );
        if (!current.deleted) {
          const response = await this.owner.archive(teamKey, key);
          if (response.status() !== 204)
            throw new Error(
              "Project teardown archive failed: HTTP " + response.status(),
            );
        }
        if (
          !(await assertProject(await this.owner.getProject(teamKey, key)))
            .deleted
        )
          throw new Error("Project teardown did not confirm archival.");
      } catch (error) {
        failures.push(
          error instanceof Error ? error : new Error("Project cleanup failed."),
        );
      }
    }
    if (failures.length)
      throw new AggregateError(failures, "Owned project cleanup failed.");
  }
}
