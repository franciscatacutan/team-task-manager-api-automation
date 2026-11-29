import { randomUUID } from "node:crypto";
import { test, expect } from "../../../src/fixtures/projectArchiveFixtures";
import { ProjectsClient } from "../../../src/api/ProjectsClient";
import {
  assertProject,
  assertProjects,
  assertProjectError,
  assertProjectArchived,
} from "../../../src/assertions/projectAssertions";
import { assertMembersAdded } from "../../../src/assertions/membershipAssertions";

const path = (team: string, key: string) =>
  "/api/teams/" + team + "/projects/" + key;

test.describe("API project archival", () => {
  test("owner archives a project with retained history, exact visibility and blocked writes while siblings/team stay active @smoke", async ({
    projects,
    projectData: data,
    editableProject: initial,
    teams,
    teamOwnerId,
  }) => {
    const sibling = await data.createProject();
    await assertProject(
      await projects.update(data.teamKey, initial.key, {
        plannedStartDate: "2030-06-10T12:00:00Z",
        plannedDueDate: "2030-06-15",
      }),
    );
    const before = await assertProject(
      await projects.getProject(data.teamKey, initial.key),
    );
    const parentBefore = await teams.getTeam(data.teamKey);
    expect(parentBefore.status()).toBe(200);
    const parent: unknown = await parentBefore.json();
    await assertProjectArchived(
      await projects.archive(data.teamKey, initial.key),
    );
    const archived = await assertProject(
      await projects.getProject(data.teamKey, initial.key),
    );
    expect(archived).toMatchObject({
      key: before.key,
      name: before.name,
      description: before.description,
      teamId: before.teamId,
      owner: before.owner,
      createdBy: before.createdBy,
      status: "ACTIVE",
      plannedStartDate: before.plannedStartDate,
      plannedDueDate: before.plannedDueDate,
      plannedStartDay: before.plannedStartDay,
      plannedDueDay: before.plannedDueDay,
      actualStartDate: before.actualStartDate,
      actualCompletionDate: before.actualCompletionDate,
      completedBy: before.completedBy,
      statusChangedAt: before.statusChangedAt,
      deleted: true,
      readOnly: true,
      deletedBy: { id: teamOwnerId },
    });
    expect(archived.deletedAt).not.toBeNull();
    expect(archived.createdAt).toBe(before.createdAt);
    expect(Date.parse(archived.updatedAt)).toBeGreaterThanOrEqual(
      Date.parse(before.updatedAt),
    );
    for (const [deletedFilter, keys] of [
      ["ACTIVE", [sibling.key]],
      ["DELETED", [initial.key]],
      ["ALL", [initial.key, sibling.key]],
    ] as const)
      expect(
        (
          await assertProjects(
            await projects.list(data.teamKey, { deletedFilter }),
          )
        ).content
          .map((p) => p.key)
          .sort(),
      ).toEqual([...keys].sort());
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
      path(data.teamKey, initial.key) + "/status",
    );
    expect(
      await assertProject(await projects.getProject(data.teamKey, initial.key)),
    ).toEqual(archived);
    expect(
      await assertProject(await projects.getProject(data.teamKey, sibling.key)),
    ).toMatchObject({ deleted: false, readOnly: false });
    const parentAfter = await teams.getTeam(data.teamKey);
    expect(parentAfter.status()).toBe(200);
    expect(await parentAfter.json()).toMatchObject({
      key: data.teamKey,
      deletedAt: null,
      isDeleted: false,
    });
    expect(parent).toMatchObject({
      key: data.teamKey,
      deletedAt: null,
      isDeleted: false,
    });
  });

  for (const status of ["ON_HOLD", "COMPLETED"] as const)
    test(
      "archiving " +
        status +
        " preserves business status and completion metadata",
      async ({ projects, projectData: data, editableProject: initial }) => {
        await assertProject(
          await projects.changeStatus(data.teamKey, initial.key, { status }),
        );
        const before = await assertProject(
          await projects.getProject(data.teamKey, initial.key),
        );
        await assertProjectArchived(
          await projects.archive(data.teamKey, initial.key),
        );
        const after = await assertProject(
          await projects.getProject(data.teamKey, initial.key),
        );
        expect(after).toMatchObject({
          status,
          statusChangedAt: before.statusChangedAt,
          actualStartDate: before.actualStartDate,
          actualCompletionDate: before.actualCompletionDate,
          completedBy: before.completedBy,
          deleted: true,
          readOnly: true,
        });
        expect(
          (
            await assertProjects(
              await projects.list(data.teamKey, {
                deletedFilter: "DELETED",
                status: [status],
              }),
            )
          ).content.map((p) => p.key),
        ).toEqual([initial.key]);
        expect(
          (
            await assertProjects(
              await projects.list(data.teamKey, {
                deletedFilter: "DELETED",
                status: ["ACTIVE"],
              }),
            )
          ).content,
        ).toEqual([]);
      },
    );

  test("repeated archival returns not found without replacing archival attribution", async ({
    projects,
    projectData: data,
    editableProject: initial,
  }) => {
    await assertProjectArchived(
      await projects.archive(data.teamKey, initial.key),
    );
    const before = await assertProject(
      await projects.getProject(data.teamKey, initial.key),
    );
    await assertProjectError(
      await projects.archive(data.teamKey, initial.key),
      404,
      "NOT_FOUND",
      path(data.teamKey, initial.key),
    );
    expect(
      await assertProject(await projects.getProject(data.teamKey, initial.key)),
    ).toEqual(before);
  });

  test("an archived name can be reused without replacing its historical project", async ({
    projects,
    projectData: data,
    editableProject: before,
  }) => {
    await assertProjectArchived(
      await projects.archive(data.teamKey, before.key),
    );
    const archived = await assertProject(
      await projects.getProject(data.teamKey, before.key),
    );
    const replacement = await data.createProject({
      name: before.name,
      description: "Replacement after archival",
    });
    expect(replacement.key).not.toBe(before.key);
    expect(replacement).toMatchObject({
      name: before.name,
      deleted: false,
      readOnly: false,
    });
    expect(
      (
        await assertProjects(
          await projects.list(data.teamKey, { search: before.name }),
        )
      ).content.map((p) => p.key),
    ).toEqual([replacement.key]);
    expect(
      (
        await assertProjects(
          await projects.list(data.teamKey, {
            search: before.name,
            deletedFilter: "DELETED",
          }),
        )
      ).content.map((p) => p.key),
    ).toEqual([before.key]);
    expect(
      await assertProject(await projects.getProject(data.teamKey, before.key)),
    ).toEqual(archived);
  });

  test("a global USER with team ADMIN membership can archive and read retained history", async ({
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
    await assertProjectArchived(await client.archive(data.teamKey, before.key));
    const archived = await assertProject(
      await client.getProject(data.teamKey, before.key),
    );
    expect(archived).toMatchObject({
      owner: before.owner,
      createdBy: before.createdBy,
      deletedBy: { id: actor.identity.user.userId },
      deleted: true,
      readOnly: true,
    });
    expect(
      (
        await assertProjects(
          await client.list(data.teamKey, { deletedFilter: "DELETED" }),
        )
      ).content.map((p) => p.key),
    ).toEqual([before.key]);
    expect(
      (await assertProject(await projects.getProject(data.teamKey, before.key)))
        .deletedBy,
    ).toEqual(archived.deletedBy);
  });

  test("project ownership alone does not permit archival after the creator loses team ADMIN membership", async ({
    projects,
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
    const client = new ProjectsClient(actor.request).withToken(
      actor.identity.token,
    );
    const created = await data.createProject(data.payload(), client);
    expect(
      (
        await members.changeRole(data.teamKey, actor.identity.user.userId, {
          role: "MEMBER",
        })
      ).status(),
    ).toBe(200);
    const before = await assertProject(
      await projects.getProject(data.teamKey, created.key),
    );
    await assertProjectError(
      await client.archive(data.teamKey, created.key),
      403,
      "FORBIDDEN",
      path(data.teamKey, created.key),
    );
    expect(
      await assertProject(await projects.getProject(data.teamKey, created.key)),
    ).toEqual(before);
  });

  for (const persona of [
    "member",
    "nonmember",
    "super-admin observer",
  ] as const)
    test(
      persona + " cannot archive an active project",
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
          await client.archive(data.teamKey, before.key),
          403,
          "FORBIDDEN",
          path(data.teamKey, before.key),
        );
        expect(
          await assertProject(
            await projects.getProject(data.teamKey, before.key),
          ),
        ).toEqual(before);
      },
    );

  test("global ADMIN observation does not permit archival in a foreign team", async ({
    projects,
    foreignProject: { team, project },
  }) => {
    const before = await assertProject(
      await projects.getProject(team.key, project.key),
    );
    await assertProjectError(
      await projects.archive(team.key, project.key),
      403,
      "FORBIDDEN",
      path(team.key, project.key),
    );
    expect(
      await assertProject(await projects.getProject(team.key, project.key)),
    ).toEqual(before);
  });

  test("unknown keys and wrong-team paths cannot archive a project", async ({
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
    ] as const)
      await assertProjectError(
        await projects.archive(team, key),
        404,
        "NOT_FOUND",
        path(team, key),
      );
    expect(
      await assertProject(await projects.getProject(data.teamKey, before.key)),
    ).toEqual(before);
  });

  test("an archived parent team rejects direct project archival without changing retained history", async ({
    projects,
    projectData: data,
    editableProject: initial,
    teams,
  }) => {
    expect((await teams.archive(data.teamKey)).status()).toBe(204);
    const before = await assertProject(
      await projects.getProject(data.teamKey, initial.key),
    );
    expect(before).toMatchObject({ deleted: true, readOnly: true });
    await assertProjectError(
      await projects.archive(data.teamKey, initial.key),
      404,
      "NOT_FOUND",
      path(data.teamKey, initial.key),
    );
    expect(
      await assertProject(await projects.getProject(data.teamKey, initial.key)),
    ).toEqual(before);
  });

  test("unauthenticated archival is rejected without changing the project", async ({
    request,
    projects,
    projectData: data,
    editableProject: before,
  }) => {
    await assertProjectError(
      await new ProjectsClient(request).archive(data.teamKey, before.key),
      401,
      "UNAUTHORIZED",
      path(data.teamKey, before.key),
    );
    expect(
      await assertProject(await projects.getProject(data.teamKey, before.key)),
    ).toEqual(before);
  });

  test("archived project visibility permits managers/global observers and conceals history from members/nonmembers", async ({
    projects,
    projectData: data,
    editableProject: initial,
    members,
    memberActors,
    teamActors,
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
              {
                userId: memberActors.manager.identity.user.userId,
                role: "ADMIN",
              },
            ],
          }),
        )
      ).failed,
    ).toEqual([]);
    await assertProjectArchived(
      await projects.archive(data.teamKey, initial.key),
    );
    for (const actor of [memberActors.manager, teamActors.SUPER_ADMIN]) {
      const client = new ProjectsClient(actor.request).withToken(
        actor.identity.token,
      );
      expect(
        (
          await assertProject(
            await client.getProject(data.teamKey, initial.key),
          )
        ).readOnly,
      ).toBe(true);
      expect(
        (
          await assertProjects(
            await client.list(data.teamKey, { deletedFilter: "DELETED" }),
          )
        ).content.map((p) => p.key),
      ).toEqual([initial.key]);
    }
    const member = new ProjectsClient(memberActors.first.request).withToken(
      memberActors.first.identity.token,
    );
    for (const deletedFilter of ["ACTIVE", "DELETED", "ALL"] as const)
      expect(
        (
          await assertProjects(
            await member.list(data.teamKey, { deletedFilter }),
          )
        ).content,
      ).toEqual([]);
    for (const actor of [memberActors.first, memberActors.second]) {
      const client = new ProjectsClient(actor.request).withToken(
        actor.identity.token,
      );
      await assertProjectError(
        await client.getProject(data.teamKey, initial.key),
        404,
        "NOT_FOUND",
        path(data.teamKey, initial.key),
      );
    }
  });

  test("demoting an admin immediately removes access to archived project history", async ({
    projects,
    projectData: data,
    editableProject: initial,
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
    await assertProjectArchived(
      await projects.archive(data.teamKey, initial.key),
    );
    expect(
      (await assertProject(await client.getProject(data.teamKey, initial.key)))
        .deleted,
    ).toBe(true);
    expect(
      (
        await members.changeRole(data.teamKey, actor.identity.user.userId, {
          role: "MEMBER",
        })
      ).status(),
    ).toBe(200);
    await assertProjectError(
      await client.getProject(data.teamKey, initial.key),
      404,
      "NOT_FOUND",
      path(data.teamKey, initial.key),
    );
    expect(
      (
        await assertProjects(
          await client.list(data.teamKey, { deletedFilter: "ALL" }),
        )
      ).content,
    ).toEqual([]);
  });
});
