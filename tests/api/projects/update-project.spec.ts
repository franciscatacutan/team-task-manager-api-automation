import { randomUUID } from "node:crypto";
import { test, expect } from "../../../src/fixtures/projectUpdateFixtures";
import { ProjectsClient } from "../../../src/api/ProjectsClient";
import {
  assertProject,
  assertProjects,
  assertProjectError,
} from "../../../src/assertions/projectAssertions";
import { assertMembersAdded } from "../../../src/assertions/membershipAssertions";
import type {
  Project,
  UpdateProjectPayload,
  ChangeProjectStatusPayload,
} from "../../../src/models/projects/Project";

const path = (team: string, key: string, status = false) =>
  "/api/teams/" + team + "/projects/" + key + (status ? "/status" : "");
function expectIdentity(actual: Project, before: Project): void {
  expect(actual).toMatchObject({
    key: before.key,
    teamId: before.teamId,
    owner: before.owner,
    createdBy: before.createdBy,
  });
  expect(Date.parse(actual.createdAt)).toBe(Date.parse(before.createdAt));
  expect(Date.parse(actual.actualStartDate ?? "")).toBe(
    Date.parse(before.actualStartDate ?? ""),
  );
}

test.describe("API project updates", () => {
  test("owner updates trimmed name/description and persists changes without changing identity @smoke", async ({
    projects,
    projectData: data,
    editableProject: before,
  }) => {
    const name = data.name("Updated Équipe 日本語");
    const result = await assertProject(
      await projects.update(data.teamKey, before.key, {
        name: "  " + name + "  ",
        description: "  Updated purpose  ",
      }),
    );
    expect(result).toMatchObject({
      name,
      description: "Updated purpose",
      status: before.status,
    });
    expectIdentity(result, before);
    const stored = await assertProject(
      await projects.getProject(data.teamKey, before.key),
    );
    expect(stored).toMatchObject({ name, description: "Updated purpose" });
    expectIdentity(stored, before);
    expect(Date.parse(stored.updatedAt)).toBeGreaterThanOrEqual(
      Date.parse(before.updatedAt),
    );
  });

  test("supports maximum name/description lengths and short nonblank API names", async ({
    projects,
    projectData: data,
    editableProject: before,
  }) => {
    const name = data.name().padEnd(100, "N"),
      description = "D".repeat(2000);
    expect(
      await assertProject(
        await projects.update(data.teamKey, before.key, { name, description }),
      ),
    ).toMatchObject({ name, description });
    for (const short of ["A", "AB"])
      expect(
        (
          await assertProject(
            await projects.update(data.teamKey, before.key, { name: short }),
          )
        ).name,
      ).toBe(short);
  });

  test("omitted fields and null name/description/start preserve existing values", async ({
    projects,
    projectData: data,
  }) => {
    const seeded = await data.createProject({
      ...data.payload(),
      plannedStartDate: "2030-06-10T12:00:00Z",
      plannedDueDate: "2030-06-15",
    });
    const before = await assertProject(
      await projects.getProject(data.teamKey, seeded.key),
    );
    for (const payload of [
      {},
      { name: null, description: null, plannedStartDate: null },
    ]) {
      await assertProject(
        await projects.update(data.teamKey, before.key, payload),
      );
      expect(
        await assertProject(
          await projects.getProject(data.teamKey, before.key),
        ),
      ).toEqual(before);
    }
  });

  test("empty and whitespace descriptions clear the description", async ({
    projects,
    projectData: data,
    editableProject: before,
  }) => {
    for (const description of ["", "   "])
      expect(
        (
          await assertProject(
            await projects.update(data.teamKey, before.key, { description }),
          )
        ).description,
      ).toBe("");
  });

  test("allows case-only renaming of the same project", async ({
    projects,
    projectData: data,
    editableProject: before,
  }) => {
    expect(
      (
        await assertProject(
          await projects.update(data.teamKey, before.key, {
            name: before.name.toUpperCase(),
          }),
        )
      ).name,
    ).toBe(before.name.toUpperCase());
  });

  test("duplicate rename rolls back every supplied field", async ({
    projects,
    projectData: data,
    editableProject: before,
  }) => {
    const other = await data.createProject();
    await assertProjectError(
      await projects.update(data.teamKey, before.key, {
        name: "  " + other.name.toUpperCase() + "  ",
        description: "Must roll back",
        plannedDueDate: "2030-06-15",
      }),
      409,
      "CONFLICT",
      path(data.teamKey, before.key),
    );
    expect(
      await assertProject(await projects.getProject(data.teamKey, before.key)),
    ).toEqual(before);
  });

  const invalidDetails: Array<{
    label: string;
    payload: UpdateProjectPayload;
    error: string;
  }> = [
    { label: "empty name", payload: { name: "" }, error: "BAD_REQUEST" },
    { label: "blank name", payload: { name: "   " }, error: "BAD_REQUEST" },
    {
      label: "oversized name",
      payload: { name: "N".repeat(101) },
      error: "VALIDATION_ERROR",
    },
    {
      label: "oversized description",
      payload: { description: "D".repeat(2001) },
      error: "VALIDATION_ERROR",
    },
    {
      label: "malformed start timestamp",
      payload: { plannedStartDate: "not-an-instant" },
      error: "INVALID_REQUEST",
    },
    {
      label: "invalid calendar due date",
      payload: { plannedDueDate: "2030-02-30" },
      error: "BAD_REQUEST",
    },
    {
      label: "invalid due timestamp",
      payload: { plannedDueDate: "2030-06-15T25:00:00Z" },
      error: "BAD_REQUEST",
    },
    {
      label: "empty due date",
      payload: { plannedDueDate: "" },
      error: "BAD_REQUEST",
    },
  ];
  for (const scenario of invalidDetails)
    test(
      "rejects " + scenario.label + " without saving",
      async ({ projects, projectData: data, editableProject: before }) => {
        await assertProjectError(
          await projects.update(data.teamKey, before.key, scenario.payload),
          400,
          scenario.error,
          path(data.teamKey, before.key),
        );
        expect(
          await assertProject(
            await projects.getProject(data.teamKey, before.key),
          ),
        ).toEqual(before);
      },
    );

  test("updates ISO start and calendar due dates, preserving due when omitted", async ({
    projects,
    projectData: data,
    editableProject: before,
  }) => {
    const start = "2030-06-10T12:00:00Z";
    let result = await assertProject(
      await projects.update(data.teamKey, before.key, {
        plannedStartDate: start,
        plannedDueDate: "2030-06-15",
      }),
    );
    expect(Date.parse(result.plannedStartDate ?? "")).toBe(Date.parse(start));
    expect(result.plannedDueDay).toBe("2030-06-15");
    const due = result.plannedDueDate;
    result = await assertProject(
      await projects.update(data.teamKey, before.key, {
        plannedStartDate: "2030-06-11T12:00:00Z",
      }),
    );
    expect(result.plannedDueDate).toBe(due);
    expectIdentity(result, before);
  });

  test("accepts legacy ISO due instants and explicitly clears due while retaining start", async ({
    projects,
    projectData: data,
    editableProject: before,
  }) => {
    const start = "2030-06-10T12:00:00Z",
      due = "2030-06-15T12:00:00Z";
    const result = await assertProject(
      await projects.update(data.teamKey, before.key, {
        plannedStartDate: start,
        plannedDueDate: due,
      }),
    );
    expect(Date.parse(result.plannedDueDate ?? "")).toBe(Date.parse(due));
    const cleared = await assertProject(
      await projects.update(data.teamKey, before.key, { plannedDueDate: null }),
    );
    expect(cleared).toMatchObject({
      plannedDueDate: null,
      plannedDueDay: null,
    });
    expect(Date.parse(cleared.plannedStartDate ?? "")).toBe(Date.parse(start));
    expect(
      await assertProject(await projects.getProject(data.teamKey, before.key)),
    ).toMatchObject({ plannedDueDate: null, plannedDueDay: null });
  });

  test("permits the same start/due planning day", async ({
    projects,
    projectData: data,
    editableProject: before,
  }) => {
    const timestamp = "2030-06-10T12:00:00Z";
    const result = await assertProject(
      await projects.update(data.teamKey, before.key, {
        plannedStartDate: timestamp,
        plannedDueDate: timestamp,
      }),
    );
    expect(result.plannedStartDay).toBe(result.plannedDueDay);
  });

  for (const field of ["due", "start"] as const)
    test(
      "rejects a " +
        field +
        " change that reverses existing planning days and rolls back other fields",
      async ({ projects, projectData: data }) => {
        const created = await data.createProject({
          ...data.payload(),
          plannedStartDate: "2030-06-10T12:00:00Z",
          plannedDueDate: "2030-06-15",
        });
        const before = await assertProject(
          await projects.getProject(data.teamKey, created.key),
        );
        await assertProjectError(
          await projects.update(data.teamKey, before.key, {
            name: data.name("Must not persist"),
            ...(field === "due"
              ? { plannedDueDate: "2030-06-08" }
              : { plannedStartDate: "2030-06-17T12:00:00Z" }),
          }),
          409,
          "CONFLICT",
          path(data.teamKey, before.key),
        );
        expect(
          await assertProject(
            await projects.getProject(data.teamKey, before.key),
          ),
        ).toEqual(before);
      },
    );

  const statuses = ["ACTIVE", "ON_HOLD", "COMPLETED"] as const;
  for (const from of statuses)
    for (const to of statuses)
      if (from !== to)
        test(
          "status transition " +
            from +
            " to " +
            to +
            " persists correct lifecycle metadata",
          async ({
            projects,
            projectData: data,
            editableProject: initial,
            teamOwnerId,
          }) => {
            if (from !== "ACTIVE")
              await assertProject(
                await projects.changeStatus(data.teamKey, initial.key, {
                  status: from,
                }),
              );
            const before = await assertProject(
              await projects.getProject(data.teamKey, initial.key),
            );
            const result = await assertProject(
              await projects.changeStatus(data.teamKey, initial.key, {
                status: to,
              }),
            );
            expect(result.status).toBe(to);
            expectIdentity(result, before);
            expect(
              Date.parse(result.statusChangedAt ?? ""),
            ).toBeGreaterThanOrEqual(Date.parse(before.statusChangedAt ?? ""));
            if (to === "COMPLETED") {
              expect(result.actualCompletionDate).not.toBeNull();
              expect(result.completedBy?.id).toBe(teamOwnerId);
            } else
              expect(result).toMatchObject({
                actualCompletionDate: null,
                completedBy: null,
              });
            const stored = await assertProject(
              await projects.getProject(data.teamKey, initial.key),
            );
            expect(stored).toMatchObject({
              status: to,
              completedBy: result.completedBy,
            });
            expect(Date.parse(stored.actualCompletionDate ?? "") || null).toBe(
              Date.parse(result.actualCompletionDate ?? "") || null,
            );
            expect(
              (
                await assertProjects(
                  await projects.list(data.teamKey, { status: [to] }),
                )
              ).content.map((p) => p.key),
            ).toEqual([initial.key]);
          },
        );

  test("populated status filters return the correct union and preserve creator/search scoping", async ({
    projects,
    projectData: data,
    viewCatalog,
    teamOwnerId,
  }) => {
    const active = viewCatalog[0]!,
      held = viewCatalog[1]!,
      completed = viewCatalog[2]!;
    await assertProject(
      await projects.changeStatus(data.teamKey, held.key, {
        status: "ON_HOLD",
      }),
    );
    await assertProject(
      await projects.changeStatus(data.teamKey, completed.key, {
        status: "COMPLETED",
      }),
    );
    for (const [status, key] of [
      ["ACTIVE", active.key],
      ["ON_HOLD", held.key],
      ["COMPLETED", completed.key],
    ] as const)
      expect(
        (
          await assertProjects(
            await projects.list(data.teamKey, { status: [status] }),
          )
        ).content.map((p) => p.key),
      ).toEqual([key]);
    const combined = await assertProjects(
      await projects.list(data.teamKey, {
        status: ["ON_HOLD", "COMPLETED"],
        createdBy: teamOwnerId,
        search: data.marker,
        sort: "name,asc",
      }),
    );
    expect(combined.content.map((p) => p.key)).toEqual([
      held.key,
      completed.key,
    ]);
  });

  for (const status of statuses)
    test(
      "rejects a repeated " + status + " status without changing metadata",
      async ({ projects, projectData: data, editableProject: initial }) => {
        if (status !== "ACTIVE")
          await assertProject(
            await projects.changeStatus(data.teamKey, initial.key, { status }),
          );
        const before = await assertProject(
          await projects.getProject(data.teamKey, initial.key),
        );
        await assertProjectError(
          await projects.changeStatus(data.teamKey, initial.key, { status }),
          409,
          "CONFLICT",
          path(data.teamKey, initial.key, true),
        );
        expect(
          await assertProject(
            await projects.getProject(data.teamKey, initial.key),
          ),
        ).toEqual(before);
      },
    );

  const invalidStatuses: Array<{
    label: string;
    payload: ChangeProjectStatusPayload;
    error: string;
  }> = [
    { label: "missing status", payload: {}, error: "BAD_REQUEST" },
    { label: "null status", payload: { status: null }, error: "BAD_REQUEST" },
    {
      label: "unknown status",
      payload: { status: "UNKNOWN" },
      error: "INVALID_REQUEST",
    },
    {
      label: "DELETED status",
      payload: { status: "DELETED" },
      error: "BAD_REQUEST",
    },
    {
      label: "zero confirmation count",
      payload: { status: "COMPLETED", confirmedOpenTaskCount: 0 },
      error: "VALIDATION_ERROR",
    },
    {
      label: "negative confirmation count",
      payload: { status: "COMPLETED", confirmedOpenTaskCount: -1 },
      error: "VALIDATION_ERROR",
    },
  ];
  for (const scenario of invalidStatuses)
    test(
      "rejects " + scenario.label + " without changing status",
      async ({ projects, projectData: data, editableProject: before }) => {
        await assertProjectError(
          await projects.changeStatus(
            data.teamKey,
            before.key,
            scenario.payload,
          ),
          400,
          scenario.error,
          path(data.teamKey, before.key, true),
        );
        expect(
          await assertProject(
            await projects.getProject(data.teamKey, before.key),
          ),
        ).toEqual(before);
      },
    );

  test("team ADMIN members can edit details and complete projects without taking ownership", async ({
    projects,
    projectData: data,
    editableProject: before,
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
    const client = new ProjectsClient(actor.request).withToken(
      actor.identity.token,
    );
    const edited = await assertProject(
      await client.update(data.teamKey, before.key, {
        name: data.name("Manager edit"),
      }),
    );
    expectIdentity(edited, before);
    const completed = await assertProject(
      await client.changeStatus(data.teamKey, before.key, {
        status: "COMPLETED",
      }),
    );
    expect(completed.completedBy?.id).toBe(actor.identity.user.userId);
    expectIdentity(completed, before);
    expect(
      (await assertProject(await projects.getProject(data.teamKey, before.key)))
        .status,
    ).toBe("COMPLETED");
  });

  for (const persona of [
    "member",
    "nonmember",
    "super-admin observer",
  ] as const)
    test(
      persona + " cannot update details or status",
      async ({
        projects,
        projectData: data,
        editableProject: before,
        members,
        memberActors,
        teamActors,
      }) => {
        const actor =
          persona === "super-admin observer"
            ? teamActors.SUPER_ADMIN
            : persona === "member"
              ? memberActors.first
              : memberActors.second;
        if (persona === "member")
          expect(
            (
              await assertMembersAdded(
                await members.add(data.teamKey, {
                  members: [
                    { userId: actor.identity.user.userId, role: "MEMBER" },
                  ],
                }),
              )
            ).failed,
          ).toEqual([]);
        const client = new ProjectsClient(actor.request).withToken(
          actor.identity.token,
        );
        await assertProjectError(
          await client.update(data.teamKey, before.key, {
            name: data.name("Denied"),
          }),
          403,
          "FORBIDDEN",
          path(data.teamKey, before.key),
        );
        await assertProjectError(
          await client.changeStatus(data.teamKey, before.key, {
            status: "COMPLETED",
          }),
          403,
          "FORBIDDEN",
          path(data.teamKey, before.key, true),
        );
        expect(
          await assertProject(
            await projects.getProject(data.teamKey, before.key),
          ),
        ).toEqual(before);
      },
    );

  test("global ADMIN observers cannot write to a foreign team", async ({
    projects,
    foreignProject: { team, project },
  }) => {
    const before = await assertProject(
      await projects.getProject(team.key, project.key),
    );
    await assertProjectError(
      await projects.update(team.key, project.key, {
        name: "Denied observer edit",
      }),
      403,
      "FORBIDDEN",
      path(team.key, project.key),
    );
    await assertProjectError(
      await projects.changeStatus(team.key, project.key, {
        status: "COMPLETED",
      }),
      403,
      "FORBIDDEN",
      path(team.key, project.key, true),
    );
    expect(
      await assertProject(await projects.getProject(team.key, project.key)),
    ).toEqual(before);
  });

  test("wrong-team and unknown project/team keys cannot update either endpoint", async ({
    projects,
    projectData: data,
    editableProject: before,
    teamData,
  }) => {
    const other = await teamData.createTeam(),
      missing = "MISSING" + randomUUID().replaceAll("-", "");
    for (const [team, key] of [
      [other.key, before.key],
      [data.teamKey, missing],
      [missing, before.key],
    ] as const) {
      await assertProjectError(
        await projects.update(team, key, { name: data.name("Wrong target") }),
        404,
        "NOT_FOUND",
        path(team, key),
      );
      await assertProjectError(
        await projects.changeStatus(team, key, { status: "ON_HOLD" }),
        404,
        "NOT_FOUND",
        path(team, key, true),
      );
    }
    expect(
      await assertProject(await projects.getProject(data.teamKey, before.key)),
    ).toEqual(before);
  });

  for (const archived of ["project", "parent team"] as const)
    test(
      "an archived " + archived + " blocks detail and status updates",
      async ({
        projects,
        projectData: data,
        editableProject: initial,
        teams,
      }) => {
        expect(
          (
            await (archived === "project"
              ? projects.archive(data.teamKey, initial.key)
              : teams.archive(data.teamKey))
          ).status(),
        ).toBe(204);
        const before = await assertProject(
          await projects.getProject(data.teamKey, initial.key),
        );
        await assertProjectError(
          await projects.update(data.teamKey, initial.key, {
            name: data.name("Archived edit"),
          }),
          404,
          "NOT_FOUND",
          path(data.teamKey, initial.key),
        );
        await assertProjectError(
          await projects.changeStatus(data.teamKey, initial.key, {
            status: "COMPLETED",
          }),
          404,
          "NOT_FOUND",
          path(data.teamKey, initial.key, true),
        );
        expect(
          await assertProject(
            await projects.getProject(data.teamKey, initial.key),
          ),
        ).toEqual(before);
      },
    );

  test("unauthenticated callers cannot update details or status", async ({
    request,
    projects,
    projectData: data,
    editableProject: before,
  }) => {
    const client = new ProjectsClient(request);
    await assertProjectError(
      await client.update(data.teamKey, before.key, {
        name: data.name("Unauthenticated"),
      }),
      401,
      "UNAUTHORIZED",
      path(data.teamKey, before.key),
    );
    await assertProjectError(
      await client.changeStatus(data.teamKey, before.key, {
        status: "COMPLETED",
      }),
      401,
      "UNAUTHORIZED",
      path(data.teamKey, before.key, true),
    );
    expect(
      await assertProject(await projects.getProject(data.teamKey, before.key)),
    ).toEqual(before);
  });
});
