import { randomUUID } from "node:crypto";
import { test, expect } from "../../../src/fixtures/projectCreationFixtures";
import { ProjectsClient } from "../../../src/api/ProjectsClient";
import {
  assertProject,
  assertProjects,
  assertProjectError,
} from "../../../src/assertions/projectAssertions";
import { assertMembersAdded } from "../../../src/assertions/membershipAssertions";
import type { CreateProjectPayload } from "../../../src/models/projects/Project";
const path = (key: string) => "/api/teams/" + key + "/projects";

test.describe("API project creation", () => {
  test("team owner creates an ACTIVE project with server-owned identity and lifecycle defaults @smoke", async ({
    projectData: data,
    projects,
    teamOwnerId,
  }) => {
    const name = data.name(),
      created = await data.createProject({ name });
    expect(created).toMatchObject({
      name,
      description: null,
      status: "ACTIVE",
      owner: { id: teamOwnerId },
      createdBy: { id: teamOwnerId },
      completedBy: null,
      deletedBy: null,
      plannedStartDate: null,
      plannedDueDate: null,
      plannedStartDay: null,
      plannedDueDay: null,
      actualCompletionDate: null,
      deletedAt: null,
      deleted: false,
      readOnly: false,
    });
    expect(created.actualStartDate).not.toBeNull();
    expect(created.statusChangedAt).not.toBeNull();
    const current = await assertProject(
      await projects.getProject(data.teamKey, created.key),
    );
    expect(current).toMatchObject({
      key: created.key,
      name,
      teamId: created.teamId,
      status: "ACTIVE",
      owner: created.owner,
      createdBy: created.createdBy,
    });
    expect(Date.parse(current.createdAt)).toBe(Date.parse(created.createdAt));
    const stored = await assertProjects(
      await projects.list(data.teamKey, { search: name }),
    );
    expect(stored.totalElements).toBe(1);
    expect(stored.content.map((project) => project.key)).toEqual([created.key]);
  });
  test("accepts the maximum supported name and description lengths", async ({
    projectData: data,
  }) => {
    const name = data.name().padEnd(100, "N"),
      description = "D".repeat(2000),
      created = await data.createProject({ name, description });
    expect(created.name).toBe(name);
    expect(created.description).toBe(description);
  });
  test("the API accepts one- and two-character nonblank names", async ({
    projectData: data,
  }) => {
    for (const name of ["A", "AB"])
      expect((await data.createProject({ name })).name).toBe(name);
  });
  test("trims names, supports Unicode, and preserves the supplied creation description", async ({
    projectData: data,
  }) => {
    const name = data.name("Équipe 日本語"),
      description = "  Initial purpose  ";
    const created = await data.createProject({
      name: "  " + name + "  ",
      description,
    });
    expect(created.name).toBe(name);
    expect(created.description).toBe(description);
  });
  test("optional fields may all be explicitly null", async ({
    projectData: data,
  }) => {
    const created = await data.createProject({
      name: data.name(),
      description: null,
      plannedStartDate: null,
      plannedDueDate: null,
    });
    expect(created).toMatchObject({
      description: null,
      plannedStartDate: null,
      plannedDueDate: null,
      plannedStartDay: null,
      plannedDueDay: null,
    });
  });
  test("accepts an optional calendar due date without requiring a start date", async ({
    projectData: data,
  }) => {
    const created = await data.createProject({
      ...data.payload(),
      plannedDueDate: "2030-06-15",
    });
    expect(created.plannedDueDay).toBe("2030-06-15");
    expect(created.plannedDueDate).not.toBeNull();
    expect(created.plannedStartDate).toBeNull();
  });
  test("accepts ISO start and legacy ISO due timestamps", async ({
    projectData: data,
  }) => {
    const start = "2030-06-10T12:00:00Z",
      due = "2030-06-12T12:00:00Z";
    const created = await data.createProject({
      ...data.payload(),
      plannedStartDate: start,
      plannedDueDate: due,
    });
    expect(Date.parse(created.plannedStartDate || "")).toBe(Date.parse(start));
    expect(Date.parse(created.plannedDueDate || "")).toBe(Date.parse(due));
    expect(created.plannedStartDay).not.toBeNull();
  });
  test("allows start and due dates at the same inclusive boundary", async ({
    projectData: data,
  }) => {
    const timestamp = "2030-06-10T12:00:00Z",
      created = await data.createProject({
        ...data.payload(),
        plannedStartDate: timestamp,
        plannedDueDate: timestamp,
      });
    expect(created.plannedStartDay).toBe(created.plannedDueDay);
    expect(Date.parse(created.plannedStartDate || "")).toBe(
      Date.parse(created.plannedDueDate || ""),
    );
  });
  test("rejects a due day before the planned start without saving a project", async ({
    projectData: data,
    projects,
  }) => {
    await assertProjectError(
      await data.create({
        ...data.payload(),
        plannedStartDate: "2030-06-12T12:00:00Z",
        plannedDueDate: "2030-06-10",
      }),
      409,
      "CONFLICT",
      path(data.teamKey),
    );
    expect(
      (await assertProjects(await projects.list(data.teamKey))).totalElements,
    ).toBe(0);
  });
  for (const due of ["2030-02-30", "2030-06-10T25:00:00Z", ""]) {
    test(
      "rejects invalid due date " + (due || "(empty)"),
      async ({ projectData: data, projects }) => {
        await assertProjectError(
          await data.create({ ...data.payload(), plannedDueDate: due }),
          400,
          "BAD_REQUEST",
          path(data.teamKey),
        );
        expect(
          (await assertProjects(await projects.list(data.teamKey)))
            .totalElements,
        ).toBe(0);
      },
    );
  }
  test("rejects a malformed start timestamp before saving", async ({
    projectData: data,
    projects,
  }) => {
    await assertProjectError(
      await data.create({
        ...data.payload(),
        plannedStartDate: "not-an-instant",
      }),
      400,
      "INVALID_REQUEST",
      path(data.teamKey),
    );
    expect(
      (await assertProjects(await projects.list(data.teamKey))).totalElements,
    ).toBe(0);
  });
  const invalid: Array<{ name: string; payload: CreateProjectPayload }> = [
    { name: "missing name", payload: {} },
    { name: "null name", payload: { name: null } },
    { name: "empty name", payload: { name: "" } },
    { name: "blank name", payload: { name: "   " } },
    { name: "name over 100 characters", payload: { name: "N".repeat(101) } },
    {
      name: "description over 2000 characters",
      payload: { description: "D".repeat(2001) },
    },
  ];
  for (const scenario of invalid)
    test(
      "rejects " + scenario.name + " without saving",
      async ({ projectData: data, projects }) => {
        const payload: CreateProjectPayload = {
          ...data.payload(),
          ...scenario.payload,
        };
        if (scenario.name === "missing name") delete payload.name;
        await assertProjectError(
          await data.create(payload),
          400,
          "VALIDATION_ERROR",
          path(data.teamKey),
        );
        expect(
          (await assertProjects(await projects.list(data.teamKey)))
            .totalElements,
        ).toBe(0);
      },
    );
  for (const variant of ["exact", "case", "spaces"] as const)
    test(
      "rejects a duplicate project name with " + variant + " matching",
      async ({ projectData: data, projects }) => {
        const first = await data.createProject(),
          name =
            variant === "case"
              ? first.name.toUpperCase()
              : variant === "spaces"
                ? "  " + first.name + "  "
                : first.name;
        await assertProjectError(
          await data.create({ name }),
          409,
          "CONFLICT",
          path(data.teamKey),
        );
        expect(
          (await assertProjects(await projects.list(data.teamKey))).content.map(
            (project) => project.key,
          ),
        ).toEqual([first.key]);
      },
    );
  test("allows the same name in different test-owned teams", async ({
    projectData: data,
    teamData,
  }) => {
    const other = await teamData.createTeam(),
      payload = data.payload(),
      first = await data.createProject(payload),
      second = await data.createProject(payload, undefined, other.key);
    expect(first.name).toBe(second.name);
    expect(first.teamId).not.toBe(second.teamId);
    expect(first.key).not.toBe(second.key);
  });
  test("team ADMIN membership permits creation by a global USER and assigns that creator as owner", async ({
    projectData: data,
    members,
    memberActors,
  }) => {
    const actor = memberActors.manager;
    expect(
      (
        await assertMembersAdded(
          await members.add(data.teamKey, {
            members: [{ userId: actor.identity.user.userId, role: "ADMIN" }],
          }),
        )
      ).failed,
    ).toEqual([]);
    const manager = new ProjectsClient(actor.request).withToken(
        actor.identity.token,
      ),
      created = await data.createProject(data.payload(), manager);
    expect(created).toMatchObject({
      status: "ACTIVE",
      owner: { id: actor.identity.user.userId },
      createdBy: { id: actor.identity.user.userId },
    });
  });
  test("team members, nonmembers, and global observers cannot create projects", async ({
    projectData: data,
    members,
    memberActors,
    teamActors,
    projects,
  }) => {
    expect(
      (
        await assertMembersAdded(
          await members.add(data.teamKey, {
            members: [
              {
                userId: memberActors.first.identity.user.userId,
                role: "MEMBER",
              },
            ],
          }),
        )
      ).failed,
    ).toEqual([]);
    for (const actor of [
      memberActors.first,
      memberActors.second,
      teamActors.SUPER_ADMIN,
    ]) {
      const client = new ProjectsClient(actor.request).withToken(
        actor.identity.token,
      );
      await assertProjectError(
        await data.create(data.payload(), client),
        403,
        "FORBIDDEN",
        path(data.teamKey),
      );
    }
    expect(
      (await assertProjects(await projects.list(data.teamKey))).totalElements,
    ).toBe(0);
  });
  test("global ADMIN observation does not grant creation in an unrelated team", async ({
    projectData: data,
    projects,
    teamData,
    teamActors,
  }) => {
    const other = await teamData.createTeam(
      teamData.payload(),
      teamActors.SUPER_ADMIN.client,
    );
    await assertProjectError(
      await data.create(data.payload(), projects, other.key),
      403,
      "FORBIDDEN",
      path(other.key),
    );
    const reader = new ProjectsClient(teamActors.SUPER_ADMIN.request).withToken(
      teamActors.SUPER_ADMIN.identity.token,
    );
    expect(
      (await assertProjects(await reader.list(other.key))).totalElements,
    ).toBe(0);
  });
  test("unknown teams reject creation", async ({ projectData: data }) => {
    const missing = "MISSING" + randomUUID().replaceAll("-", "");
    await assertProjectError(
      await data.create(data.payload(), undefined, missing),
      404,
      "NOT_FOUND",
      path(missing),
    );
  });
  test("archived teams reject creation", async ({
    projectData: data,
    teams,
    projects,
  }) => {
    expect((await teams.archive(data.teamKey)).status()).toBe(204);
    await assertProjectError(
      await data.create(data.payload()),
      404,
      "NOT_FOUND",
      path(data.teamKey),
    );
    expect(
      (
        await assertProjects(
          await projects.list(data.teamKey, { deletedFilter: "ALL" }),
        )
      ).totalElements,
    ).toBe(0);
  });
  test("unauthenticated creation is rejected", async ({
    projectData: data,
    request,
    projects,
  }) => {
    await assertProjectError(
      await data.create(data.payload(), new ProjectsClient(request)),
      401,
      "UNAUTHORIZED",
      path(data.teamKey),
    );
    expect(
      (await assertProjects(await projects.list(data.teamKey))).totalElements,
    ).toBe(0);
  });
});
