import { randomUUID } from "node:crypto";
import { test, expect } from "../../../src/fixtures/projectViewFixtures";
import { ProjectsClient } from "../../../src/api/ProjectsClient";
import {
  assertProject,
  assertProjects,
  assertProjectError,
} from "../../../src/assertions/projectAssertions";
import { assertMembersAdded } from "../../../src/assertions/membershipAssertions";

const path = (teamKey: string, projectKey?: string) =>
  "/api/teams/" + teamKey + "/projects" + (projectKey ? "/" + projectKey : "");

test.describe("API project viewing", () => {
  test("an empty team returns complete default page metadata", async ({
    projects,
    projectData: data,
  }) => {
    const result = await assertProjects(await projects.list(data.teamKey));
    expect(result).toEqual({
      content: [],
      page: 0,
      size: 20,
      totalElements: 0,
      totalPages: 0,
      first: true,
      last: true,
    });
  });

  test("owner reads persisted project details without changing them @smoke", async ({
    projects,
    projectData: data,
  }) => {
    const created = await data.createProject({
      ...data.payload(),
      plannedStartDate: "2030-06-10T12:00:00Z",
      plannedDueDate: "2030-06-15",
    });
    const detail = await assertProject(
      await projects.getProject(data.teamKey, created.key),
    );
    expect(detail).toMatchObject({
      key: created.key,
      name: created.name,
      description: created.description,
      teamId: created.teamId,
      owner: created.owner,
      createdBy: created.createdBy,
      status: "ACTIVE",
      plannedDueDay: "2030-06-15",
      deleted: false,
      readOnly: false,
    });
    expect(Date.parse(detail.plannedStartDate ?? "")).toBe(
      Date.parse("2030-06-10T12:00:00Z"),
    );
    const reread = await assertProject(
      await projects.getProject(data.teamKey, created.key),
    );
    expect(reread).toEqual(detail);
    const listed = await assertProjects(await projects.list(data.teamKey));
    expect(listed.content).toEqual([detail]);
  });

  test("lists only projects from the requested team and scopes detail keys to that team", async ({
    projects,
    projectData: data,
    teamData,
  }) => {
    const local = await data.createProject();
    const other = await teamData.createTeam();
    const foreign = await data.createProject(
      { name: local.name },
      undefined,
      other.key,
    );
    expect(
      (await assertProjects(await projects.list(data.teamKey))).content.map(
        (p) => p.key,
      ),
    ).toEqual([local.key]);
    expect(
      (await assertProjects(await projects.list(other.key))).content.map(
        (p) => p.key,
      ),
    ).toEqual([foreign.key]);
    await assertProjectError(
      await projects.getProject(data.teamKey, foreign.key),
      404,
      "NOT_FOUND",
      path(data.teamKey, foreign.key),
    );
  });

  for (const field of ["name", "description"] as const) {
    test(
      "search matches " +
        field +
        " case insensitively without returning unrelated projects",
      async ({ projects, projectData: data, viewCatalog }) => {
        const target = field === "name" ? viewCatalog[0]! : viewCatalog[1]!;
        const search = field === "name" ? target.name.toUpperCase() : "NEBULA";
        const result = await assertProjects(
          await projects.list(data.teamKey, { search }),
        );
        expect(result.totalElements).toBe(1);
        expect(result.content.map((p) => p.key)).toEqual([target.key]);
      },
    );
  }

  test("unmatched searches return a valid empty page", async ({
    projects,
    projectData: data,
    viewCatalog,
  }) => {
    expect(viewCatalog).toHaveLength(3);
    expect(
      (
        await assertProjects(
          await projects.list(data.teamKey, { search: randomUUID() }),
        )
      ).totalElements,
    ).toBe(0);
  });

  test("empty and whitespace searches preserve the unfiltered catalog", async ({
    projects,
    projectData: data,
    viewCatalog,
  }) => {
    for (const search of ["", "   "]) {
      const result = await assertProjects(
        await projects.list(data.teamKey, { search, sort: "name,asc" }),
      );
      expect(result.content.map((p) => p.key)).toEqual(
        viewCatalog.map((p) => p.key),
      );
    }
  });

  test("pagination is ordered, complete and free of overlaps", async ({
    projects,
    projectData: data,
    viewCatalog,
  }) => {
    const query = { sort: "name,asc", size: 2 };
    const first = await assertProjects(
      await projects.list(data.teamKey, { ...query, page: 0 }),
    );
    const second = await assertProjects(
      await projects.list(data.teamKey, { ...query, page: 1 }),
    );
    expect(first).toMatchObject({
      page: 0,
      size: 2,
      totalElements: 3,
      totalPages: 2,
      first: true,
      last: false,
    });
    expect(second).toMatchObject({
      page: 1,
      size: 2,
      totalElements: 3,
      totalPages: 2,
      first: false,
      last: true,
    });
    expect([...first.content, ...second.content].map((p) => p.key)).toEqual(
      viewCatalog.map((p) => p.key),
    );
  });

  test("name sorting supports ascending and descending order", async ({
    projects,
    projectData: data,
    viewCatalog,
  }) => {
    for (const order of ["asc", "desc"]) {
      const result = await assertProjects(
        await projects.list(data.teamKey, { sort: "name," + order }),
      );
      const expected = viewCatalog.map((p) => p.key);
      expect(result.content.map((p) => p.key)).toEqual(
        order === "asc" ? expected : expected.reverse(),
      );
    }
  });

  test("a page beyond the catalog retains totals with no records", async ({
    projects,
    projectData: data,
    viewCatalog,
  }) => {
    expect(viewCatalog).toHaveLength(3);
    expect(
      await assertProjects(
        await projects.list(data.teamKey, { page: 4, size: 2 }),
      ),
    ).toMatchObject({
      content: [],
      page: 4,
      size: 2,
      totalElements: 3,
      totalPages: 2,
      first: false,
      last: true,
    });
  });

  test("all=true returns the complete filtered catalog despite the requested page size", async ({
    projects,
    projectData: data,
    viewCatalog,
  }) => {
    const result = await assertProjects(
      await projects.list(data.teamKey, {
        all: true,
        page: 1,
        size: 1,
        search: data.marker,
      }),
    );
    expect(result).toMatchObject({
      page: 0,
      size: 3,
      totalElements: 3,
      totalPages: 1,
      first: true,
      last: true,
    });
    expect(result.content.map((p) => p.key).sort()).toEqual(
      viewCatalog.map((p) => p.key).sort(),
    );
  });

  test("rejects unsupported sort fields with the explicit error contract", async ({
    projects,
    projectData: data,
  }) => {
    await assertProjectError(
      await projects.list(data.teamKey, { sort: "unsupportedField,asc" }),
      400,
      "BAD_REQUEST",
      path(data.teamKey),
    );
  });

  test("status filters support matching, nonmatching and multiple values", async ({
    projects,
    projectData: data,
    viewCatalog,
  }) => {
    for (const status of [["ACTIVE"], ["ACTIVE", "COMPLETED"]] as const) {
      const result = await assertProjects(
        await projects.list(data.teamKey, {
          status: [...status],
          sort: "name,asc",
        }),
      );
      expect(result.content.map((p) => p.key)).toEqual(
        viewCatalog.map((p) => p.key),
      );
    }
    expect(
      (
        await assertProjects(
          await projects.list(data.teamKey, {
            status: ["ON_HOLD", "COMPLETED"],
          }),
        )
      ).totalElements,
    ).toBe(0);
  });

  test("creator filters and creator-name searches select the right projects and combine with search/status", async ({
    projects,
    projectData: data,
    members,
    memberActors,
    teamOwnerId,
  }) => {
    const own = await data.createProject({ name: data.name("Owner catalog") });
    const manager = memberActors.manager;
    const added = await assertMembersAdded(
      await members.add(data.teamKey, {
        members: [{ userId: manager.identity.user.userId, role: "ADMIN" }],
      }),
    );
    expect(added.failed).toEqual([]);
    const managerClient = new ProjectsClient(manager.request).withToken(
      manager.identity.token,
    );
    const delegated = await data.createProject(
      { name: data.name("Delegated catalog") },
      managerClient,
    );
    for (const [createdBy, key] of [
      [teamOwnerId, own.key],
      [manager.identity.user.userId, delegated.key],
    ]) {
      const result = await assertProjects(
        await projects.list(data.teamKey, { createdBy }),
      );
      expect(result.content.map((p) => p.key)).toEqual([key]);
    }
    expect(
      (
        await assertProjects(
          await projects.list(data.teamKey, {
            search: manager.identity.user.firstName,
          }),
        )
      ).content.map((p) => p.key),
    ).toEqual([delegated.key]);
    const lastName = manager.identity.user.lastName.toLowerCase();
    expect(
      (
        await assertProjects(
          await managerClient.list(data.teamKey, { search: lastName }),
        )
      ).content
        .map((p) => p.key)
        .sort(),
    ).toEqual(
      [own, delegated]
        .filter(
          (p) =>
            p.createdBy.firstName.toLowerCase().includes(lastName) ||
            p.createdBy.lastName.toLowerCase().includes(lastName),
        )
        .map((p) => p.key)
        .sort(),
    );
    expect(
      (
        await assertProjects(
          await projects.list(data.teamKey, {
            createdBy: manager.identity.user.userId,
            search: own.name,
            status: ["ACTIVE"],
          }),
        )
      ).totalElements,
    ).toBe(0);
    expect(
      (
        await assertProjects(
          await projects.list(data.teamKey, { createdBy: randomUUID() }),
        )
      ).totalElements,
    ).toBe(0);
  });

  test("regular team members can list and read active project details", async ({
    projectData: data,
    members,
    memberActors,
  }) => {
    const project = await data.createProject();
    const actor = memberActors.first;
    expect(
      (
        await assertMembersAdded(
          await members.add(data.teamKey, {
            members: [{ userId: actor.identity.user.userId, role: "MEMBER" }],
          }),
        )
      ).failed,
    ).toEqual([]);
    const client = new ProjectsClient(actor.request).withToken(
      actor.identity.token,
    );
    expect(
      (await assertProjects(await client.list(data.teamKey))).content.map(
        (p) => p.key,
      ),
    ).toEqual([project.key]);
    expect(
      (await assertProject(await client.getProject(data.teamKey, project.key)))
        .key,
    ).toBe(project.key);
  });

  test("nonmembers receive not-found responses for list and detail", async ({
    projectData: data,
    memberActors,
  }) => {
    const project = await data.createProject();
    const client = new ProjectsClient(memberActors.second.request).withToken(
      memberActors.second.identity.token,
    );
    await assertProjectError(
      await client.list(data.teamKey),
      404,
      "NOT_FOUND",
      path(data.teamKey),
    );
    await assertProjectError(
      await client.getProject(data.teamKey, project.key),
      404,
      "NOT_FOUND",
      path(data.teamKey, project.key),
    );
  });

  test("global ADMIN and SUPER_ADMIN can observe another owner's projects without membership", async ({
    foreignProject: { team: other, project },
    teamActors,
  }) => {
    for (const actor of [teamActors.ADMIN, teamActors.SUPER_ADMIN]) {
      const client = new ProjectsClient(actor.request).withToken(
        actor.identity.token,
      );
      expect(
        (await assertProjects(await client.list(other.key))).content.map(
          (p) => p.key,
        ),
      ).toEqual([project.key]);
      expect(
        (await assertProject(await client.getProject(other.key, project.key)))
          .key,
      ).toBe(project.key);
    }
  });

  test("owner visibility filters distinguish active and archived records", async ({
    projects,
    projectData: data,
  }) => {
    const active = await data.createProject();
    const archived = await data.createProject();
    // Archive is fixture preparation for visibility reads, not archival workflow coverage.
    expect((await projects.archive(data.teamKey, archived.key)).status()).toBe(
      204,
    );
    for (const [deletedFilter, expected] of [
      ["ACTIVE", [active.key]],
      ["DELETED", [archived.key]],
      ["ALL", [active.key, archived.key]],
    ] as const) {
      const result = await assertProjects(
        await projects.list(data.teamKey, { deletedFilter }),
      );
      expect(result.content.map((p) => p.key).sort()).toEqual(
        [...expected].sort(),
      );
    }
    expect(
      (
        await assertProject(
          await projects.getProject(data.teamKey, archived.key),
        )
      ).readOnly,
    ).toBe(true);
  });

  test("a regular member cannot reveal archived records through visibility filters or direct URLs", async ({
    projects,
    projectData: data,
    members,
    memberActors,
  }) => {
    const active = await data.createProject(),
      archived = await data.createProject();
    expect((await projects.archive(data.teamKey, archived.key)).status()).toBe(
      204,
    );
    const actor = memberActors.first;
    expect(
      (
        await assertMembersAdded(
          await members.add(data.teamKey, {
            members: [{ userId: actor.identity.user.userId, role: "MEMBER" }],
          }),
        )
      ).failed,
    ).toEqual([]);
    const client = new ProjectsClient(actor.request).withToken(
      actor.identity.token,
    );
    // The backend forces ACTIVE visibility for members, even when DELETED is requested.
    for (const deletedFilter of ["ACTIVE", "DELETED", "ALL"] as const)
      expect(
        (
          await assertProjects(
            await client.list(data.teamKey, { deletedFilter }),
          )
        ).content.map((p) => p.key),
      ).toEqual([active.key]);
    await assertProjectError(
      await client.getProject(data.teamKey, archived.key),
      404,
      "NOT_FOUND",
      path(data.teamKey, archived.key),
    );
  });

  test("archived parent teams remain readable by their owner and hidden from regular members", async ({
    projects,
    projectData: data,
    teams,
    members,
    memberActors,
  }) => {
    const project = await data.createProject();
    const actor = memberActors.first;
    expect(
      (
        await assertMembersAdded(
          await members.add(data.teamKey, {
            members: [{ userId: actor.identity.user.userId, role: "MEMBER" }],
          }),
        )
      ).failed,
    ).toEqual([]);
    expect((await teams.archive(data.teamKey)).status()).toBe(204);
    expect(
      (await assertProjects(await projects.list(data.teamKey))).totalElements,
    ).toBe(0);
    expect(
      (
        await assertProjects(
          await projects.list(data.teamKey, { deletedFilter: "ALL" }),
        )
      ).content.map((p) => p.key),
    ).toEqual([project.key]);
    expect(
      (
        await assertProject(
          await projects.getProject(data.teamKey, project.key),
        )
      ).readOnly,
    ).toBe(true);
    const client = new ProjectsClient(actor.request).withToken(
      actor.identity.token,
    );
    await assertProjectError(
      await client.list(data.teamKey),
      404,
      "NOT_FOUND",
      path(data.teamKey),
    );
    await assertProjectError(
      await client.getProject(data.teamKey, project.key),
      404,
      "NOT_FOUND",
      path(data.teamKey, project.key),
    );
  });

  test("unknown project and team keys return not found", async ({
    projects,
    projectData: data,
  }) => {
    const project = await data.createProject(),
      missing = "MISSING" + randomUUID().replaceAll("-", "");
    await assertProjectError(
      await projects.getProject(data.teamKey, missing),
      404,
      "NOT_FOUND",
      path(data.teamKey, missing),
    );
    await assertProjectError(
      await projects.list(missing),
      404,
      "NOT_FOUND",
      path(missing),
    );
    await assertProjectError(
      await projects.getProject(missing, project.key),
      404,
      "NOT_FOUND",
      path(missing, project.key),
    );
  });

  test("unauthenticated callers cannot list or read details", async ({
    request,
    projectData: data,
  }) => {
    const project = await data.createProject(),
      client = new ProjectsClient(request);
    await assertProjectError(
      await client.list(data.teamKey),
      401,
      "UNAUTHORIZED",
      path(data.teamKey),
    );
    await assertProjectError(
      await client.getProject(data.teamKey, project.key),
      401,
      "UNAUTHORIZED",
      path(data.teamKey, project.key),
    );
  });
});
