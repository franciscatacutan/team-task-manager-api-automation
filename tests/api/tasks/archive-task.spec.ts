import { test, expect } from "../../../src/fixtures/taskArchiveFixtures";
import { TasksClient } from "../../../src/api/TasksClient";
import {
  assertTask,
  assertTaskArchived,
  assertTaskError,
  assertTasks,
} from "../../../src/assertions/taskAssertions";
import { assertProject } from "../../../src/assertions/projectAssertions";
import {
  assertMember,
  assertMembersAdded,
} from "../../../src/assertions/membershipAssertions";
import type { Task } from "../../../src/models/tasks/Task";

interface Scope {
  teamKey: string;
  projectKey: string;
}
const path = (s: Scope, n: number) =>
  `/api/teams/${s.teamKey}/projects/${s.projectKey}/tasks/${n}`;
const read = async (client: TasksClient, s: Scope, n: number) =>
  assertTask(await client.getTask(s.teamKey, s.projectKey, n));
function retained(after: Task, before: Task, actor: string): void {
  expect(after).toMatchObject({
    ...before,
    deletedAt: expect.any(String),
    deletedBy: expect.objectContaining({ id: actor }),
    readOnly: true,
    updatedAt: expect.any(String),
    lastActivityAt: expect.any(String),
  });
  expect(Date.parse(after.updatedAt)).toBeGreaterThanOrEqual(
    Date.parse(before.updatedAt),
  );
  expect(Date.parse(after.lastActivityAt!)).toBeGreaterThanOrEqual(
    Date.parse(before.lastActivityAt ?? before.createdAt),
  );
}
test.describe("API task archival", () => {
  test("owner archives with empty 204, retained identity, scoped filters and read-only writes @smoke", async ({
    statusTask: before,
    tasks,
    taskData: data,
    teamOwnerId,
    projects,
    teams,
  }) => {
    const sibling = await data.createTask();
    const siblingBefore = await read(tasks, data, sibling.taskNumber);
    await assertTaskArchived(
      await tasks.archive(data.teamKey, data.projectKey, before.taskNumber),
    );
    const archived = await read(tasks, data, before.taskNumber);
    retained(archived, before, teamOwnerId);
    for (const [deletedFilter, numbers] of [
      ["ACTIVE", [sibling.taskNumber]],
      ["DELETED", [before.taskNumber]],
      ["ALL", [before.taskNumber, sibling.taskNumber]],
    ] as const) {
      const page = await assertTasks(
        await tasks.list(data.teamKey, data.projectKey, {
          deletedFilter,
          all: true,
        }),
      );
      expect(
        page.content.map((t) => t.taskNumber).sort((a, b) => a - b),
      ).toEqual([...numbers].sort((a, b) => a - b));
    }
    const calls = [
      {
        response: await tasks.update(
          data.teamKey,
          data.projectKey,
          before.taskNumber,
          { name: "Must remain unchanged" },
        ),
        suffix: "",
      },
      {
        response: await tasks.changeStatus(
          data.teamKey,
          data.projectKey,
          before.taskNumber,
          "DONE",
        ),
        suffix: "/status",
      },
      {
        response: await tasks.changeAssignee(
          data.teamKey,
          data.projectKey,
          before.taskNumber,
          teamOwnerId,
        ),
        suffix: "/assignee/" + teamOwnerId,
      },
      {
        response: await tasks.changeSupport(
          data.teamKey,
          data.projectKey,
          before.taskNumber,
          teamOwnerId,
        ),
        suffix: "/support/" + teamOwnerId,
      },
      {
        response: await tasks.removeSupport(
          data.teamKey,
          data.projectKey,
          before.taskNumber,
        ),
        suffix: "/support",
      },
    ];
    for (const { response, suffix } of calls)
      await assertTaskError(
        response,
        404,
        "NOT_FOUND",
        path(data, before.taskNumber) + suffix,
      );
    expect(await read(tasks, data, before.taskNumber)).toEqual(archived);
    expect(await read(tasks, data, sibling.taskNumber)).toEqual(siblingBefore);
    expect(
      await assertProject(
        await projects.getProject(data.teamKey, data.projectKey),
      ),
    ).toMatchObject({ deleted: false, readOnly: false, status: "ACTIVE" });
    const team = await teams.getTeam(data.teamKey);
    expect(team.status()).toBe(200);
    expect(await team.json()).toMatchObject({
      deletedAt: null,
      isDeleted: false,
    });
  });
  for (const state of [
    "IN_PROGRESS",
    "IN_REVIEW",
    "ON_HOLD",
    "DONE",
    "CANCELLED",
  ] as const)
    test.describe("from " + state, () => {
      test.use({ initialTaskStatus: state });
      test("preserves workflow, planning, assignment and lifecycle dates", async ({
        statusTask: before,
        tasks,
        taskData: data,
        teamOwnerId,
      }) => {
        await assertTaskArchived(
          await tasks.archive(data.teamKey, data.projectKey, before.taskNumber),
        );
        retained(
          await read(tasks, data, before.taskNumber),
          before,
          teamOwnerId,
        );
        expect(
          (
            await assertTasks(
              await tasks.list(data.teamKey, data.projectKey, {
                deletedFilter: "DELETED",
                status: [state],
              }),
            )
          ).content.map((t) => t.taskNumber),
        ).toEqual([before.taskNumber]);
        expect(
          (
            await assertTasks(
              await tasks.list(data.teamKey, data.projectKey, {
                deletedFilter: "DELETED",
                status: ["DELETED"],
              }),
            )
          ).content,
        ).toEqual([]);
      });
    });
  test("repeated archival cannot replace the original archival timestamp or actor", async ({
    statusTask: before,
    tasks,
    taskData: data,
  }) => {
    await assertTaskArchived(
      await tasks.archive(data.teamKey, data.projectKey, before.taskNumber),
    );
    const archived = await read(tasks, data, before.taskNumber);
    await assertTaskError(
      await tasks.archive(data.teamKey, data.projectKey, before.taskNumber),
      404,
      "NOT_FOUND",
      path(data, before.taskNumber),
    );
    expect(await read(tasks, data, before.taskNumber)).toEqual(archived);
  });
  test("a reused name receives a new number without replacing archived history", async ({
    statusTask: before,
    tasks,
    taskData: data,
  }) => {
    await assertTaskArchived(
      await tasks.archive(data.teamKey, data.projectKey, before.taskNumber),
    );
    const archived = await read(tasks, data, before.taskNumber);
    const created = await data.createTask({
      ...data.payload(),
      name: before.name,
    });
    expect(created.taskNumber).toBe(before.taskNumber + 1);
    expect(created).toMatchObject({
      name: before.name,
      deletedAt: null,
      readOnly: false,
    });
    expect(await read(tasks, data, before.taskNumber)).toEqual(archived);
  });
  for (const role of ["ADMIN", "OWNER"] as const)
    test(
      "a global USER team " + role + " can archive with correct attribution",
      async ({
        statusTask: before,
        tasks,
        taskData: data,
        members,
        memberActors,
        teams,
        teamData,
      }) => {
        const actor = memberActors.manager;
        expect(
          (
            await assertMembersAdded(
              await members.add(data.teamKey, {
                members: [
                  {
                    userId: actor.identity.user.userId,
                    role: role === "ADMIN" ? "ADMIN" : "MEMBER",
                  },
                ],
              }),
            )
          ).failed,
        ).toEqual([]);
        if (role === "OWNER") {
          const response = await teams.transferOwnership(
            data.teamKey,
            actor.identity.user.userId,
          );
          if (response.status() === 200)
            teamData.useCleanupClient(data.teamKey, actor.teams);
          expect((await assertMember(response)).teamRole).toBe("OWNER");
        }
        const client = new TasksClient(actor.request).withToken(
          actor.identity.token,
        );
        await assertTaskArchived(
          await client.archive(
            data.teamKey,
            data.projectKey,
            before.taskNumber,
          ),
        );
        const archived = await read(client, data, before.taskNumber);
        retained(archived, before, actor.identity.user.userId);
        expect(await read(tasks, data, before.taskNumber)).toEqual(archived);
      },
    );
  for (const persona of [
    "assignee",
    "support",
    "unassigned member",
    "nonmember",
    "global super admin",
  ] as const)
    test(
      persona + " cannot archive an active task",
      async ({
        statusTask: before,
        tasks,
        taskData: data,
        members,
        memberActors,
        teamActors,
      }) => {
        const actor =
          persona === "assignee"
            ? memberActors.first
            : persona === "support"
              ? memberActors.second
              : persona === "global super admin"
                ? teamActors.SUPER_ADMIN
                : memberActors.manager;
        if (persona === "unassigned member")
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
        const client = new TasksClient(actor.request).withToken(
          actor.identity.token,
        );
        await assertTaskError(
          await client.archive(
            data.teamKey,
            data.projectKey,
            before.taskNumber,
          ),
          403,
          "FORBIDDEN",
          path(data, before.taskNumber),
        );
        expect(await read(tasks, data, before.taskNumber)).toEqual(before);
      },
    );
  test("global ADMIN observation grants no archival rights in a foreign team", async ({
    foreignTask: foreign,
    tasks,
  }) => {
    const before = await read(tasks, foreign, foreign.task.taskNumber);
    await assertTaskError(
      await tasks.archive(
        foreign.teamKey,
        foreign.projectKey,
        before.taskNumber,
      ),
      403,
      "FORBIDDEN",
      path(foreign, before.taskNumber),
    );
    expect(await read(tasks, foreign, before.taskNumber)).toEqual(before);
  });
  test("demotion revokes archival and archived-history access through the same session", async ({
    statusTask: before,
    tasks,
    taskData: data,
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
    const client = new TasksClient(actor.request).withToken(
      actor.identity.token,
    );
    expect((await read(client, data, before.taskNumber)).taskNumber).toBe(
      before.taskNumber,
    );
    expect(
      (
        await assertMember(
          await members.changeRole(data.teamKey, actor.identity.user.userId, {
            role: "MEMBER",
          }),
        )
      ).teamRole,
    ).toBe("MEMBER");
    await assertTaskError(
      await client.archive(data.teamKey, data.projectKey, before.taskNumber),
      403,
      "FORBIDDEN",
      path(data, before.taskNumber),
    );
    expect(await read(tasks, data, before.taskNumber)).toEqual(before);
    await assertTaskArchived(
      await tasks.archive(data.teamKey, data.projectKey, before.taskNumber),
    );
    await assertTaskError(
      await client.getTask(data.teamKey, data.projectKey, before.taskNumber),
      404,
      "NOT_FOUND",
      path(data, before.taskNumber),
    );
    expect(
      (
        await assertTasks(
          await client.list(data.teamKey, data.projectKey, {
            deletedFilter: "ALL",
          }),
        )
      ).content,
    ).toEqual([]);
  });
  for (const persona of ["first", "second"] as const)
    test(
      (persona === "first" ? "assignee" : "support") +
        " cannot expose archived history through GET or any visibility filter",
      async ({ statusTask: before, tasks, taskData: data, memberActors }) => {
        const actor = memberActors[persona];
        const client = new TasksClient(actor.request).withToken(
          actor.identity.token,
        );
        await assertTaskArchived(
          await tasks.archive(data.teamKey, data.projectKey, before.taskNumber),
        );
        const archived = await read(tasks, data, before.taskNumber);
        await assertTaskError(
          await client.getTask(
            data.teamKey,
            data.projectKey,
            before.taskNumber,
          ),
          404,
          "NOT_FOUND",
          path(data, before.taskNumber),
        );
        for (const deletedFilter of ["ACTIVE", "DELETED", "ALL"] as const)
          expect(
            (
              await assertTasks(
                await client.list(data.teamKey, data.projectKey, {
                  deletedFilter,
                }),
              )
            ).content,
          ).toEqual([]);
        expect(await read(tasks, data, before.taskNumber)).toEqual(archived);
      },
    );
  test("global ADMIN and SUPER_ADMIN observers can read another team's archived history", async ({
    statusTask: local,
    taskData: data,
    foreignTask: foreign,
    tasks,
    teamActors,
  }) => {
    const actor = teamActors.SUPER_ADMIN;
    const superAdmin = new TasksClient(actor.request).withToken(
      actor.identity.token,
    );
    // SUPER_ADMIN observes the ADMIN-owned team; ADMIN observes the SUPER_ADMIN-owned team.
    await assertTaskArchived(
      await tasks.archive(data.teamKey, data.projectKey, local.taskNumber),
    );
    const localHistory = await read(tasks, data, local.taskNumber);
    expect(await read(superAdmin, data, local.taskNumber)).toEqual(
      localHistory,
    );
    expect(
      (
        await assertTasks(
          await superAdmin.list(data.teamKey, data.projectKey, {
            deletedFilter: "DELETED",
          }),
        )
      ).content.map((t) => t.taskNumber),
    ).toEqual([local.taskNumber]);
    await assertTaskArchived(
      await superAdmin.archive(
        foreign.teamKey,
        foreign.projectKey,
        foreign.task.taskNumber,
      ),
    );
    const foreignHistory = await read(
      superAdmin,
      foreign,
      foreign.task.taskNumber,
    );
    expect(await read(tasks, foreign, foreign.task.taskNumber)).toEqual(
      foreignHistory,
    );
    expect(
      (
        await assertTasks(
          await tasks.list(foreign.teamKey, foreign.projectKey, {
            deletedFilter: "DELETED",
          }),
        )
      ).content.map((t) => t.taskNumber),
    ).toEqual([foreign.task.taskNumber]);
  });
  for (const missing of ["team", "project", "task"] as const)
    test(
      "unknown " + missing + " cannot archive the original task",
      async ({ statusTask: before, tasks, taskData: data }) => {
        const scope = {
          teamKey: missing === "team" ? "UNKNOWN" : data.teamKey,
          projectKey: missing === "project" ? "UNKNOWN" : data.projectKey,
        };
        const number = missing === "task" ? 2147483647 : before.taskNumber;
        await assertTaskError(
          await tasks.archive(scope.teamKey, scope.projectKey, number),
          404,
          "NOT_FOUND",
          path(scope, number),
        );
        expect(await read(tasks, data, before.taskNumber)).toEqual(before);
      },
    );
  test("wrong-team routing cannot archive either team's task", async ({
    statusTask: before,
    tasks,
    taskData: data,
    foreignTask: foreign,
  }) => {
    const scope = { teamKey: foreign.teamKey, projectKey: data.projectKey };
    await assertTaskError(
      await tasks.archive(scope.teamKey, scope.projectKey, before.taskNumber),
      404,
      "NOT_FOUND",
      path(scope, before.taskNumber),
    );
    expect(await read(tasks, data, before.taskNumber)).toEqual(before);
    expect(
      (await read(tasks, foreign, foreign.task.taskNumber)).deletedAt,
    ).toBeNull();
  });
  test("a different project cannot route archival by task number alone", async ({
    statusTask: before,
    tasks,
    taskData: data,
    projectData,
  }) => {
    const other = await projectData.createProject();
    const scope = { teamKey: data.teamKey, projectKey: other.key };
    await assertTaskError(
      await tasks.archive(scope.teamKey, scope.projectKey, before.taskNumber),
      404,
      "NOT_FOUND",
      path(scope, before.taskNumber),
    );
    expect(await read(tasks, data, before.taskNumber)).toEqual(before);
  });
  test("unauthenticated archival leaves the task unchanged", async ({
    statusTask: before,
    tasks,
    taskData: data,
    request,
  }) => {
    await assertTaskError(
      await new TasksClient(request).archive(
        data.teamKey,
        data.projectKey,
        before.taskNumber,
      ),
      401,
      "UNAUTHORIZED",
      path(data, before.taskNumber),
    );
    expect(await read(tasks, data, before.taskNumber)).toEqual(before);
  });
});
