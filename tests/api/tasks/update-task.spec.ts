import { randomUUID } from "node:crypto";
import type { APIResponse } from "@playwright/test";
import { test, expect } from "../../../src/fixtures/taskUpdateFixtures";
import { TasksClient } from "../../../src/api/TasksClient";
import {
  assertTask,
  assertTaskError,
} from "../../../src/assertions/taskAssertions";
import {
  assertMember,
  assertMembersAdded,
  assertMembersRemoved,
} from "../../../src/assertions/membershipAssertions";
import { assertRegisterResponse } from "../../../src/assertions/apiAssertions";
import type { Task, UpdateTaskPayload } from "../../../src/models/tasks/Task";

interface Scope {
  teamKey: string;
  projectKey: string;
}
const path = (s: Scope, n: number, suffix = "") =>
  "/api/teams/" +
  s.teamKey +
  "/projects/" +
  s.projectKey +
  "/tasks/" +
  n +
  suffix;
function unchangedIdentity(actual: Task, before: Task): void {
  expect(actual).toMatchObject({
    taskNumber: before.taskNumber,
    status: before.status,
    actualStartDate: before.actualStartDate,
    actualCompletionDate: before.actualCompletionDate,
    createdAt: before.createdAt,
    deletedAt: before.deletedAt,
    deletedBy: before.deletedBy,
    readOnly: before.readOnly,
  });
}
async function current(
  client: TasksClient,
  scope: Scope,
  n: number,
): Promise<Task> {
  return assertTask(await client.getTask(scope.teamKey, scope.projectKey, n));
}
async function rejectWrites(
  client: TasksClient,
  s: Scope,
  number: number,
  target: string,
  status: 401 | 403 | 404,
): Promise<void> {
  const calls: Array<{ response: APIResponse; suffix: string }> = [
    {
      response: await client.update(s.teamKey, s.projectKey, number, {
        name: "Must remain unchanged",
        priority: "HIGH",
      }),
      suffix: "",
    },
    {
      response: await client.changeAssignee(
        s.teamKey,
        s.projectKey,
        number,
        target,
      ),
      suffix: "/assignee/" + target,
    },
    {
      response: await client.changeSupport(
        s.teamKey,
        s.projectKey,
        number,
        target,
      ),
      suffix: "/support/" + target,
    },
    {
      response: await client.removeSupport(s.teamKey, s.projectKey, number),
      suffix: "/support",
    },
  ];
  for (const call of calls)
    await assertTaskError(
      call.response,
      status,
      { 401: "UNAUTHORIZED", 403: "FORBIDDEN", 404: "NOT_FOUND" }[status],
      path(s, number, call.suffix),
    );
}

test.describe("API task updates", () => {
  test("owner updates details, priority and schedule while preserving task identity and workflow @smoke", async ({
    editableTask: before,
    taskData: data,
    tasks,
  }) => {
    const name = data.name("Updated 日本語");
    const patch = {
      name: "  " + name + "  ",
      description: "  Updated purpose  ",
      priority: "HIGH",
      plannedStartDate: "2030-06-12",
      plannedDueDate: "2030-06-20",
    };
    const result = await assertTask(
      await tasks.update(
        data.teamKey,
        data.projectKey,
        before.taskNumber,
        patch,
      ),
    );
    expect(result).toMatchObject({
      name,
      description: "Updated purpose",
      priority: "HIGH",
      plannedStartDay: "2030-06-12",
      plannedDueDay: "2030-06-20",
      assignedUser: before.assignedUser,
      supportUser: before.supportUser,
    });
    unchangedIdentity(result, before);
    const stored = await current(tasks, data, before.taskNumber);
    expect(stored).toMatchObject({
      name,
      description: "Updated purpose",
      priority: "HIGH",
      plannedStartDay: "2030-06-12",
      plannedDueDay: "2030-06-20",
    });
    unchangedIdentity(stored, before);
    expect(Date.parse(stored.updatedAt)).toBeGreaterThanOrEqual(
      Date.parse(before.updatedAt),
    );
  });
  test("maximum lengths and a one-character name remain valid after renaming", async ({
    editableTask: before,
    taskData: data,
    tasks,
  }) => {
    expect(
      await assertTask(
        await tasks.update(data.teamKey, data.projectKey, before.taskNumber, {
          name: "N".repeat(100),
          description: "D".repeat(2000),
        }),
      ),
    ).toMatchObject({ name: "N".repeat(100), description: "D".repeat(2000) });
    expect(
      (
        await assertTask(
          await tasks.update(data.teamKey, data.projectKey, before.taskNumber, {
            name: "A",
          }),
        )
      ).name,
    ).toBe("A");
    expect((await current(tasks, data, before.taskNumber)).name).toBe("A");
  });
  test("renaming to another task's name is allowed without changing either identity", async ({
    editableTask: before,
    taskData: data,
    tasks,
  }) => {
    const other = await data.createTask();
    expect(
      (
        await assertTask(
          await tasks.update(data.teamKey, data.projectKey, before.taskNumber, {
            name: other.name,
          }),
        )
      ).name,
    ).toBe(other.name);
    expect((await current(tasks, data, other.taskNumber)).name).toBe(
      other.name,
    );
    expect(other.taskNumber).not.toBe(before.taskNumber);
  });
  test("omitted and explicit null fields keep existing values without a new persisted mutation", async ({
    editableTask: before,
    taskData: data,
    tasks,
  }) => {
    for (const patch of [
      {},
      {
        name: null,
        description: null,
        priority: null,
        plannedStartDate: null,
        plannedDueDate: null,
      },
    ]) {
      await assertTask(
        await tasks.update(
          data.teamKey,
          data.projectKey,
          before.taskNumber,
          patch,
        ),
      );
      expect(await current(tasks, data, before.taskNumber)).toEqual(before);
    }
  });
  test("empty and whitespace descriptions clear the value", async ({
    editableTask: before,
    taskData: data,
    tasks,
  }) => {
    for (const description of ["", "   "]) {
      expect(
        (
          await assertTask(
            await tasks.update(
              data.teamKey,
              data.projectKey,
              before.taskNumber,
              { description },
            ),
          )
        ).description,
      ).toBe("");
      expect((await current(tasks, data, before.taskNumber)).description).toBe(
        "",
      );
    }
  });
  for (const priority of ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const)
    test(
      "updates priority to " + priority,
      async ({ editableTask: before, taskData: data, tasks }) => {
        const result = await assertTask(
          await tasks.update(data.teamKey, data.projectKey, before.taskNumber, {
            priority,
          }),
        );
        expect(result.priority).toBe(priority);
        unchangedIdentity(result, before);
        expect((await current(tasks, data, before.taskNumber)).priority).toBe(
          priority,
        );
      },
    );
  test("priority enum input is case-insensitive", async ({
    editableTask: before,
    taskData: data,
    tasks,
  }) => {
    expect(
      (
        await assertTask(
          await tasks.update(data.teamKey, data.projectKey, before.taskNumber, {
            priority: "cRiTiCaL",
          }),
        )
      ).priority,
    ).toBe("CRITICAL");
  });
  test("inclusive planning days and legacy ISO timestamps retain their meanings", async ({
    editableTask: before,
    taskData: data,
    tasks,
  }) => {
    const same = await assertTask(
      await tasks.update(data.teamKey, data.projectKey, before.taskNumber, {
        plannedStartDate: "2030-06-12",
        plannedDueDate: "2030-06-12",
      }),
    );
    expect(same.plannedStartDay).toBe(same.plannedDueDay);
    const start = "2030-06-10T12:00:00Z",
      due = "2030-06-11T12:00:00Z";
    const timestamps = await assertTask(
      await tasks.update(data.teamKey, data.projectKey, before.taskNumber, {
        plannedStartDate: start,
        plannedDueDate: due,
      }),
    );
    expect(Date.parse(timestamps.plannedStartDate)).toBe(Date.parse(start));
    expect(Date.parse(timestamps.plannedDueDate)).toBe(Date.parse(due));
  });
  const invalid: Array<{
    label: string;
    patch: UpdateTaskPayload;
    status: 400 | 409;
    error: string;
  }> = [
    {
      label: "empty name",
      patch: { name: "" },
      status: 400,
      error: "BAD_REQUEST",
    },
    {
      label: "blank name",
      patch: { name: "   " },
      status: 400,
      error: "BAD_REQUEST",
    },
    {
      label: "name over 100 characters",
      patch: { name: "N".repeat(101) },
      status: 400,
      error: "VALIDATION_ERROR",
    },
    {
      label: "description over 2000 characters",
      patch: { description: "D".repeat(2001) },
      status: 400,
      error: "VALIDATION_ERROR",
    },
    {
      label: "unknown priority",
      patch: { priority: "URGENT" },
      status: 400,
      error: "INVALID_REQUEST",
    },
    {
      label: "empty start date",
      patch: { plannedStartDate: "" },
      status: 400,
      error: "BAD_REQUEST",
    },
    {
      label: "empty due date",
      patch: { plannedDueDate: "" },
      status: 400,
      error: "BAD_REQUEST",
    },
    {
      label: "malformed start",
      patch: { plannedStartDate: "not-a-date" },
      status: 400,
      error: "BAD_REQUEST",
    },
    {
      label: "impossible due day",
      patch: { plannedDueDate: "2030-02-30" },
      status: 400,
      error: "BAD_REQUEST",
    },
    {
      label: "start after existing due",
      patch: { plannedStartDate: "2030-06-20" },
      status: 409,
      error: "CONFLICT",
    },
    {
      label: "due before existing start",
      patch: { plannedDueDate: "2030-06-01" },
      status: 409,
      error: "CONFLICT",
    },
  ];
  for (const scenario of invalid)
    test(
      "rejects " +
        scenario.label +
        " and rolls back the entire mixed-field patch",
      async ({ editableTask: before, taskData: data, tasks }) => {
        await assertTaskError(
          await tasks.update(data.teamKey, data.projectKey, before.taskNumber, {
            name: data.name("Must roll back"),
            description: "Must roll back",
            priority: "HIGH",
            ...scenario.patch,
          }),
          scenario.status,
          scenario.error,
          path(data, before.taskNumber),
        );
        expect(await current(tasks, data, before.taskNumber)).toEqual(before);
      },
    );
  test("rejects a null request document without modifying the task", async ({
    editableTask: before,
    taskData: data,
    tasks,
  }) => {
    await assertTaskError(
      await tasks.update(
        data.teamKey,
        data.projectKey,
        before.taskNumber,
        null,
      ),
      400,
      "INVALID_REQUEST",
      path(data, before.taskNumber),
    );
    expect(await current(tasks, data, before.taskNumber)).toEqual(before);
  });
  test("an identical details patch is a persisted no-op", async ({
    editableTask: before,
    taskData: data,
    tasks,
  }) => {
    await assertTask(
      await tasks.update(data.teamKey, data.projectKey, before.taskNumber, {
        name: before.name,
        description: before.description,
        priority: before.priority,
        plannedStartDate: before.plannedStartDate,
        plannedDueDate: before.plannedDueDate,
      }),
    );
    expect(await current(tasks, data, before.taskNumber)).toEqual(before);
  });
  test("changes assignee to an active team owner while keeping a distinct support user", async ({
    editableTask: before,
    taskData: data,
    tasks,
    teamOwnerId,
  }) => {
    const result = await assertTask(
      await tasks.changeAssignee(
        data.teamKey,
        data.projectKey,
        before.taskNumber,
        teamOwnerId,
      ),
    );
    expect(result).toMatchObject({
      assignedUser: { id: teamOwnerId },
      supportUser: before.supportUser,
    });
    unchangedIdentity(result, before);
    expect(
      (await current(tasks, data, before.taskNumber)).assignedUser.id,
    ).toBe(teamOwnerId);
  });
  test("promoting the current support to assignee clears the support relationship", async ({
    editableTask: before,
    taskData: data,
    tasks,
    editSupportId,
  }) => {
    const result = await assertTask(
      await tasks.changeAssignee(
        data.teamKey,
        data.projectKey,
        before.taskNumber,
        editSupportId,
      ),
    );
    expect(result).toMatchObject({
      assignedUser: { id: editSupportId },
      supportUser: null,
    });
    unchangedIdentity(result, before);
    expect(await current(tasks, data, before.taskNumber)).toMatchObject({
      assignedUser: { id: editSupportId },
      supportUser: null,
    });
  });
  test("replaces support, removes it and permits an idempotent repeat removal", async ({
    editableTask: before,
    taskData: data,
    tasks,
    teamOwnerId,
  }) => {
    const result = await assertTask(
      await tasks.changeSupport(
        data.teamKey,
        data.projectKey,
        before.taskNumber,
        teamOwnerId,
      ),
    );
    expect(result).toMatchObject({
      assignedUser: before.assignedUser,
      supportUser: { id: teamOwnerId },
    });
    unchangedIdentity(result, before);
    expect(
      (
        await assertTask(
          await tasks.removeSupport(
            data.teamKey,
            data.projectKey,
            before.taskNumber,
          ),
        )
      ).supportUser,
    ).toBeNull();
    const cleared = await current(tasks, data, before.taskNumber);
    await assertTask(
      await tasks.removeSupport(
        data.teamKey,
        data.projectKey,
        before.taskNumber,
      ),
    );
    expect(await current(tasks, data, before.taskNumber)).toEqual(cleared);
  });
  test("can add support after it was cleared", async ({
    editableTask: before,
    taskData: data,
    tasks,
    editSupportId,
  }) => {
    await assertTask(
      await tasks.removeSupport(
        data.teamKey,
        data.projectKey,
        before.taskNumber,
      ),
    );
    expect(
      (
        await assertTask(
          await tasks.changeSupport(
            data.teamKey,
            data.projectKey,
            before.taskNumber,
            editSupportId,
          ),
        )
      ).supportUser?.id,
    ).toBe(editSupportId);
    expect(
      (await current(tasks, data, before.taskNumber)).supportUser?.id,
    ).toBe(editSupportId);
  });
  test("assigning the current assignee or support again is a persisted no-op", async ({
    editableTask: before,
    taskData: data,
    tasks,
    editSupportId,
  }) => {
    await assertTask(
      await tasks.changeAssignee(
        data.teamKey,
        data.projectKey,
        before.taskNumber,
        before.assignedUser.id,
      ),
    );
    await assertTask(
      await tasks.changeSupport(
        data.teamKey,
        data.projectKey,
        before.taskNumber,
        editSupportId,
      ),
    );
    expect(await current(tasks, data, before.taskNumber)).toEqual(before);
  });
  test("rejects making the assignee their own support without changing the task", async ({
    editableTask: before,
    taskData: data,
    tasks,
  }) => {
    await assertTaskError(
      await tasks.changeSupport(
        data.teamKey,
        data.projectKey,
        before.taskNumber,
        before.assignedUser.id,
      ),
      409,
      "CONFLICT",
      path(data, before.taskNumber, "/support/" + before.assignedUser.id),
    );
    expect(await current(tasks, data, before.taskNumber)).toEqual(before);
  });
  for (const field of ["assignee", "support"] as const)
    for (const target of [
      "nonmember",
      "removed member",
      "archived member",
    ] as const)
      test(
        "rejects a " + target + " as new " + field,
        async ({
          editableTask: before,
          taskData: data,
          tasks,
          members,
          memberActors,
          registrationData,
          registrationClient,
          registrationAdmin,
        }) => {
          let id = memberActors.manager.identity.user.userId;
          if (target === "archived member") {
            const identity = await assertRegisterResponse(
              await registrationClient.register(registrationData.create()),
            );
            id = identity.user.userId;
          }
          if (target !== "nonmember") {
            expect(
              (
                await assertMembersAdded(
                  await members.add(data.teamKey, {
                    members: [{ userId: id, role: "MEMBER" }],
                  }),
                )
              ).failed,
            ).toEqual([]);
            if (target === "removed member")
              expect(
                (
                  await assertMembersRemoved(
                    await members.remove(data.teamKey, { userIds: [id] }),
                  )
                ).failed,
              ).toEqual([]);
            else
              expect((await registrationAdmin.archiveUser(id)).status()).toBe(
                200,
              );
          }
          const snapshot = await current(tasks, data, before.taskNumber);
          const response =
            field === "assignee"
              ? await tasks.changeAssignee(
                  data.teamKey,
                  data.projectKey,
                  before.taskNumber,
                  id,
                )
              : await tasks.changeSupport(
                  data.teamKey,
                  data.projectKey,
                  before.taskNumber,
                  id,
                );
          await assertTaskError(
            response,
            target === "archived member" ? 409 : 403,
            target === "archived member" ? "CONFLICT" : "FORBIDDEN",
            path(data, before.taskNumber, "/" + field + "/" + id),
          );
          expect(await current(tasks, data, before.taskNumber)).toEqual(
            snapshot,
          );
        },
      );
  for (const field of ["assignee", "support"] as const)
    test(
      "rejects a malformed " + field + " identifier",
      async ({ editableTask: before, taskData: data, tasks }) => {
        const response =
          field === "assignee"
            ? await tasks.changeAssignee(
                data.teamKey,
                data.projectKey,
                before.taskNumber,
                "not-a-uuid",
              )
            : await tasks.changeSupport(
                data.teamKey,
                data.projectKey,
                before.taskNumber,
                "not-a-uuid",
              );
        expect(response.status()).toBe(400);
        expect(await current(tasks, data, before.taskNumber)).toEqual(before);
      },
    );
  for (const persona of [
    "assignee",
    "support",
    "nonmember",
    "global observer",
  ] as const)
    test(
      persona + " cannot edit details or manage assignments",
      async ({
        editableTask: before,
        taskData: data,
        tasks,
        memberActors,
        teamActors,
        teamOwnerId,
      }) => {
        const actor =
          persona === "assignee"
            ? memberActors.first
            : persona === "support"
              ? memberActors.second
              : persona === "nonmember"
                ? memberActors.manager
                : teamActors.SUPER_ADMIN;
        const client = new TasksClient(actor.request).withToken(
          actor.identity.token,
        );
        await rejectWrites(client, data, before.taskNumber, teamOwnerId, 403);
        expect(await current(tasks, data, before.taskNumber)).toEqual(before);
      },
    );
  test("a global USER with team ADMIN membership can edit details and manage assignments", async ({
    editableTask: before,
    taskData: data,
    tasks,
    members,
    memberActors,
    teamOwnerId,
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
    await assertTask(
      await client.update(data.teamKey, data.projectKey, before.taskNumber, {
        name: data.name("Manager edit"),
        priority: "CRITICAL",
      }),
    );
    await assertTask(
      await client.changeAssignee(
        data.teamKey,
        data.projectKey,
        before.taskNumber,
        teamOwnerId,
      ),
    );
    await assertTask(
      await client.changeSupport(
        data.teamKey,
        data.projectKey,
        before.taskNumber,
        actor.identity.user.userId,
      ),
    );
    await assertTask(
      await client.removeSupport(
        data.teamKey,
        data.projectKey,
        before.taskNumber,
      ),
    );
    expect(await current(tasks, data, before.taskNumber)).toMatchObject({
      priority: "CRITICAL",
      assignedUser: { id: teamOwnerId },
      supportUser: null,
    });
  });
  test("a global USER who becomes team OWNER can edit details and manage assignments", async ({
    editableTask: before,
    taskData: data,
    tasks,
    teams,
    teamData,
    memberActors,
    editSupportId,
  }) => {
    const actor = memberActors.first;
    const response = await teams.transferOwnership(
      data.teamKey,
      actor.identity.user.userId,
    );
    if (response.status() === 200)
      teamData.useCleanupClient(data.teamKey, actor.teams);
    expect(await assertMember(response)).toMatchObject({
      teamRole: "OWNER",
      globalRole: "USER",
    });
    const client = new TasksClient(actor.request).withToken(
      actor.identity.token,
    );
    await assertTask(
      await client.update(data.teamKey, data.projectKey, before.taskNumber, {
        name: data.name("Owner edit"),
      }),
    );
    await assertTask(
      await client.changeAssignee(
        data.teamKey,
        data.projectKey,
        before.taskNumber,
        editSupportId,
      ),
    );
    await assertTask(
      await client.changeSupport(
        data.teamKey,
        data.projectKey,
        before.taskNumber,
        actor.identity.user.userId,
      ),
    );
    await assertTask(
      await client.removeSupport(
        data.teamKey,
        data.projectKey,
        before.taskNumber,
      ),
    );
    expect(await current(tasks, data, before.taskNumber)).toMatchObject({
      assignedUser: { id: editSupportId },
      supportUser: null,
    });
  });
  test("demotion immediately removes management rights from the same session", async ({
    editableTask: before,
    taskData: data,
    tasks,
    members,
    memberActors,
    teamOwnerId,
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
    await assertTask(
      await client.update(data.teamKey, data.projectKey, before.taskNumber, {
        description: "Allowed before demotion",
      }),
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
    const snapshot = await current(tasks, data, before.taskNumber);
    await rejectWrites(client, data, before.taskNumber, teamOwnerId, 403);
    expect(await current(tasks, data, before.taskNumber)).toEqual(snapshot);
  });
  test("global ADMIN observation alone does not grant writes in another team's project", async ({
    foreignTask: foreign,
    tasks,
  }) => {
    const snapshot = await current(tasks, foreign, foreign.task.taskNumber);
    await rejectWrites(
      tasks,
      foreign,
      foreign.task.taskNumber,
      foreign.task.assignedUser.id,
      403,
    );
    expect(await current(tasks, foreign, foreign.task.taskNumber)).toEqual(
      snapshot,
    );
  });
  test("unauthenticated mutations cannot change a task", async ({
    editableTask: before,
    taskData: data,
    tasks,
    request,
    teamOwnerId,
  }) => {
    await rejectWrites(
      new TasksClient(request),
      data,
      before.taskNumber,
      teamOwnerId,
      401,
    );
    expect(await current(tasks, data, before.taskNumber)).toEqual(before);
  });
  for (const scope of ["team", "project", "task"] as const)
    test(
      "unknown " + scope + " rejects every update operation",
      async ({ editableTask: before, taskData: data, tasks, teamOwnerId }) => {
        const missing = "MISSING" + randomUUID().replaceAll("-", "");
        const s = {
          teamKey: scope === "team" ? missing : data.teamKey,
          projectKey: scope === "project" ? missing : data.projectKey,
        };
        await rejectWrites(
          tasks,
          s,
          scope === "task" ? 999999 : before.taskNumber,
          teamOwnerId,
          404,
        );
        expect(await current(tasks, data, before.taskNumber)).toEqual(before);
      },
    );
  test("a project key under the wrong team cannot route a write to another owned task", async ({
    editableTask: before,
    taskData: data,
    tasks,
    foreignTask: foreign,
  }) => {
    const snapshot = await current(tasks, foreign, foreign.task.taskNumber);
    await rejectWrites(
      tasks,
      { teamKey: data.teamKey, projectKey: foreign.projectKey },
      foreign.task.taskNumber,
      foreign.task.assignedUser.id,
      404,
    );
    expect(await current(tasks, foreign, foreign.task.taskNumber)).toEqual(
      snapshot,
    );
    expect(await current(tasks, data, before.taskNumber)).toEqual(before);
  });
  test("archived tasks reject details and assignment updates while preserving history", async ({
    editableTask: before,
    taskData: data,
    tasks,
    teamOwnerId,
  }) => {
    expect(
      (
        await tasks.archive(data.teamKey, data.projectKey, before.taskNumber)
      ).status(),
    ).toBe(204);
    const archived = await current(tasks, data, before.taskNumber);
    await rejectWrites(tasks, data, before.taskNumber, teamOwnerId, 404);
    expect(await current(tasks, data, before.taskNumber)).toEqual(archived);
  });
});
