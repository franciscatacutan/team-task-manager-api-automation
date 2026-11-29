import { test, expect } from "../../../src/fixtures/taskStatusFixtures";
import { TasksClient } from "../../../src/api/TasksClient";
import {
  assertTask,
  assertTaskError,
  assertTasks,
} from "../../../src/assertions/taskAssertions";
import {
  assertMember,
  assertMembersAdded,
  assertMembersRemoved,
} from "../../../src/assertions/membershipAssertions";
import type {
  Task,
  TaskStatus,
  ChangeTaskStatusPayload,
} from "../../../src/models/tasks/Task";

type State = Exclude<TaskStatus, "DELETED">;
// Expected business policy is explicit; never import the application's transition function.
const allowed: Record<State, State[]> = {
  TODO: ["IN_PROGRESS", "IN_REVIEW", "ON_HOLD", "DONE", "CANCELLED"],
  IN_PROGRESS: ["IN_REVIEW", "ON_HOLD", "DONE", "CANCELLED"],
  IN_REVIEW: ["IN_PROGRESS", "ON_HOLD", "DONE", "CANCELLED"],
  ON_HOLD: ["IN_PROGRESS", "IN_REVIEW", "DONE", "CANCELLED"],
  DONE: ["IN_REVIEW", "ON_HOLD"],
  CANCELLED: [],
};
interface Scope {
  teamKey: string;
  projectKey: string;
}
const path = (s: Scope, n: number) =>
  `/api/teams/${s.teamKey}/projects/${s.projectKey}/tasks/${n}/status`;
const read = async (client: TasksClient, s: Scope, n: number) =>
  assertTask(await client.getTask(s.teamKey, s.projectKey, n));
const move = async (
  client: TasksClient,
  s: Scope,
  n: number,
  status: TaskStatus,
) => assertTask(await client.changeStatus(s.teamKey, s.projectKey, n, status));
function preserved(actual: Task, before: Task): void {
  const {
    status: _s,
    actualStartDate: _a,
    actualCompletionDate: _c,
    updatedAt: _u,
    lastActivityAt: _l,
    ...identity
  } = before;
  void _s;
  void _a;
  void _c;
  void _u;
  void _l;
  expect(actual).toMatchObject(identity);
}
for (const from of Object.keys(allowed) as State[]) {
  test.describe("API task status from " + from, () => {
    test.use({ initialTaskStatus: from });
    for (const to of Object.keys(allowed) as State[])
      test(
        from + " -> " + to,
        async ({ statusTask: before, tasks, taskData: data }) => {
          const response = await tasks.changeStatus(
            data.teamKey,
            data.projectKey,
            before.taskNumber,
            to,
          );
          if (!allowed[from].includes(to)) {
            const same = from === to;
            await assertTaskError(
              response,
              same ? 409 : 400,
              same ? "CONFLICT" : "BAD_REQUEST",
              path(data, before.taskNumber),
            );
            expect(await read(tasks, data, before.taskNumber)).toEqual(before);
            return;
          }
          const changed = await assertTask(response);
          expect(changed.status).toBe(to);
          const stored = await read(tasks, data, before.taskNumber);
          expect(stored.status).toBe(to);
          preserved(stored, before);
          if (to === "IN_PROGRESS")
            expect(stored.actualStartDate).not.toBeNull();
          else expect(stored.actualStartDate).toBe(before.actualStartDate);
          if (to === "DONE") expect(stored.actualCompletionDate).not.toBeNull();
          else expect(stored.actualCompletionDate).toBeNull();
          expect(Date.parse(stored.updatedAt)).toBeGreaterThanOrEqual(
            Date.parse(before.updatedAt),
          );
          expect(stored.lastActivityAt).not.toBeNull();
          expect(Date.parse(stored.lastActivityAt!)).toBeGreaterThanOrEqual(
            Date.parse(before.lastActivityAt ?? before.createdAt),
          );
        },
      );
  });
}

test.describe("API task status contract and permissions", () => {
  test("start date is set once; completion clears on reopening and returns on re-completion @smoke", async ({
    statusTask: before,
    taskData: data,
    tasks,
  }) => {
    const started = await move(tasks, data, before.taskNumber, "IN_PROGRESS");
    expect(started.actualStartDate).not.toBeNull();
    const persisted = await read(tasks, data, before.taskNumber);
    for (const status of [
      "ON_HOLD",
      "IN_PROGRESS",
      "DONE",
      "IN_REVIEW",
      "DONE",
    ] as const) {
      await move(tasks, data, before.taskNumber, status);
      const current = await read(tasks, data, before.taskNumber);
      expect(current.actualStartDate).toBe(persisted.actualStartDate);
      if (status === "DONE")
        expect(current.actualCompletionDate).not.toBeNull();
      else expect(current.actualCompletionDate).toBeNull();
    }
  });
  test("status filters reflect the persisted move and preserve other tasks", async ({
    statusTask: before,
    taskData: data,
    tasks,
  }) => {
    const other = await data.createTask();
    await move(tasks, data, before.taskNumber, "IN_PROGRESS");
    for (const [status, expected] of [
      ["TODO", [other.taskNumber]],
      ["IN_PROGRESS", [before.taskNumber]],
    ] as const) {
      const result = await assertTasks(
        await tasks.list(data.teamKey, data.projectKey, {
          status: [status],
          all: true,
        }),
      );
      expect(result.content.map((t) => t.taskNumber)).toEqual(expected);
    }
  });
  for (const persona of [
    "assignee",
    "support",
    "team admin",
    "team owner",
  ] as const)
    test(
      persona + " may change status using a global USER session",
      async ({
        statusTask: before,
        taskData: data,
        tasks,
        memberActors,
        members,
        teams,
        teamData,
      }) => {
        const actor =
          persona === "assignee"
            ? memberActors.first
            : persona === "support"
              ? memberActors.second
              : memberActors.manager;
        if (persona.startsWith("team")) {
          expect(
            (
              await assertMembersAdded(
                await members.add(data.teamKey, {
                  members: [
                    {
                      userId: actor.identity.user.userId,
                      role: persona === "team admin" ? "ADMIN" : "MEMBER",
                    },
                  ],
                }),
              )
            ).failed,
          ).toEqual([]);
          if (persona === "team owner") {
            const response = await teams.transferOwnership(
              data.teamKey,
              actor.identity.user.userId,
            );
            if (response.status() === 200)
              teamData.useCleanupClient(data.teamKey, actor.teams);
            expect((await assertMember(response)).teamRole).toBe("OWNER");
          }
        }
        const client = new TasksClient(actor.request).withToken(
          actor.identity.token,
        );
        expect(
          (await move(client, data, before.taskNumber, "IN_PROGRESS")).status,
        ).toBe("IN_PROGRESS");
        expect((await read(tasks, data, before.taskNumber)).status).toBe(
          "IN_PROGRESS",
        );
      },
    );
  for (const persona of [
    "unassigned member",
    "nonmember",
    "global super admin",
  ] as const)
    test(
      persona + " cannot change status",
      async ({
        statusTask: before,
        taskData: data,
        tasks,
        memberActors,
        members,
        teamActors,
      }) => {
        const actor =
          persona === "global super admin"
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
          await client.changeStatus(
            data.teamKey,
            data.projectKey,
            before.taskNumber,
            "IN_PROGRESS",
          ),
          403,
          "FORBIDDEN",
          path(data, before.taskNumber),
        );
        expect(await read(tasks, data, before.taskNumber)).toEqual(before);
      },
    );
  test("global ADMIN observation does not grant status rights in another team", async ({
    foreignTask: foreign,
    tasks,
  }) => {
    const before = await read(tasks, foreign, foreign.task.taskNumber);
    await assertTaskError(
      await tasks.changeStatus(
        foreign.teamKey,
        foreign.projectKey,
        before.taskNumber,
        "DONE",
      ),
      403,
      "FORBIDDEN",
      path(foreign, before.taskNumber),
    );
    expect(await read(tasks, foreign, before.taskNumber)).toEqual(before);
  });
  for (const grant of ["assignee", "support", "membership"] as const)
    test(
      "removing " + grant + " revokes status rights in the same session",
      async ({
        statusTask: before,
        taskData: data,
        tasks,
        memberActors,
        members,
        teamOwnerId,
      }) => {
        const actor =
          grant === "support" ? memberActors.second : memberActors.first;
        const client = new TasksClient(actor.request).withToken(
          actor.identity.token,
        );
        await move(client, data, before.taskNumber, "IN_PROGRESS");
        if (grant === "assignee")
          await assertTask(
            await tasks.changeAssignee(
              data.teamKey,
              data.projectKey,
              before.taskNumber,
              teamOwnerId,
            ),
          );
        else if (grant === "support")
          await assertTask(
            await tasks.removeSupport(
              data.teamKey,
              data.projectKey,
              before.taskNumber,
            ),
          );
        else
          expect(
            (
              await assertMembersRemoved(
                await members.remove(data.teamKey, {
                  userIds: [actor.identity.user.userId],
                }),
              )
            ).failed,
          ).toEqual([]);
        const snapshot = await read(tasks, data, before.taskNumber);
        await assertTaskError(
          await client.changeStatus(
            data.teamKey,
            data.projectKey,
            before.taskNumber,
            "DONE",
          ),
          403,
          "FORBIDDEN",
          path(data, before.taskNumber),
        );
        expect(await read(tasks, data, before.taskNumber)).toEqual(snapshot);
      },
    );
  for (const assigned of [false, true])
    test(
      "demoted admin " +
        (assigned
          ? "retains assignee rights"
          : "loses unassigned management rights"),
      async ({
        statusTask: before,
        taskData: data,
        tasks,
        members,
        memberActors,
      }) => {
        const actor = memberActors.manager;
        expect(
          (
            await assertMembersAdded(
              await members.add(data.teamKey, {
                members: [
                  { userId: actor.identity.user.userId, role: "ADMIN" },
                ],
              }),
            )
          ).failed,
        ).toEqual([]);
        if (assigned)
          await assertTask(
            await tasks.changeAssignee(
              data.teamKey,
              data.projectKey,
              before.taskNumber,
              actor.identity.user.userId,
            ),
          );
        const client = new TasksClient(actor.request).withToken(
          actor.identity.token,
        );
        await move(client, data, before.taskNumber, "IN_PROGRESS");
        expect(
          (
            await assertMember(
              await members.changeRole(
                data.teamKey,
                actor.identity.user.userId,
                { role: "MEMBER" },
              ),
            )
          ).teamRole,
        ).toBe("MEMBER");
        const snapshot = await read(tasks, data, before.taskNumber);
        const response = await client.changeStatus(
          data.teamKey,
          data.projectKey,
          before.taskNumber,
          "DONE",
        );
        if (assigned) {
          expect((await assertTask(response)).status).toBe("DONE");
          expect((await read(tasks, data, before.taskNumber)).status).toBe(
            "DONE",
          );
        } else {
          await assertTaskError(
            response,
            403,
            "FORBIDDEN",
            path(data, before.taskNumber),
          );
          expect(await read(tasks, data, before.taskNumber)).toEqual(snapshot);
        }
      },
    );
  const invalid: Array<[string, ChangeTaskStatusPayload | null, string]> = [
    ["missing status", {}, "VALIDATION_ERROR"],
    ["null status", { status: null }, "VALIDATION_ERROR"],
    ["unknown enum", { status: "FINISHED" }, "INVALID_REQUEST"],
    ["empty enum", { status: "" }, "INVALID_REQUEST"],
    ["null document", null, "INVALID_REQUEST"],
    ["legacy DELETED target", { status: "DELETED" }, "BAD_REQUEST"],
  ];
  for (const [label, payload, code] of invalid)
    test(
      label + " rejects without mutation",
      async ({ statusTask: before, taskData: data, tasks }) => {
        await assertTaskError(
          await tasks.changeStatusPayload(
            data.teamKey,
            data.projectKey,
            before.taskNumber,
            payload,
          ),
          400,
          code,
          path(data, before.taskNumber),
        );
        expect(await read(tasks, data, before.taskNumber)).toEqual(before);
      },
    );
  test("enum input is case insensitive and returns its canonical value", async ({
    statusTask: before,
    taskData: data,
    tasks,
  }) => {
    expect(
      (
        await assertTask(
          await tasks.changeStatusPayload(
            data.teamKey,
            data.projectKey,
            before.taskNumber,
            { status: "in_progress" },
          ),
        )
      ).status,
    ).toBe("IN_PROGRESS");
    expect((await read(tasks, data, before.taskNumber)).status).toBe(
      "IN_PROGRESS",
    );
  });
  for (const missing of ["team", "project", "task"] as const)
    test(
      "unknown " + missing + " cannot change the original task",
      async ({ statusTask: before, taskData: data, tasks }) => {
        const scope = {
          teamKey: missing === "team" ? "UNKNOWN" : data.teamKey,
          projectKey: missing === "project" ? "UNKNOWN" : data.projectKey,
        };
        const number = missing === "task" ? 2147483647 : before.taskNumber;
        await assertTaskError(
          await tasks.changeStatus(
            scope.teamKey,
            scope.projectKey,
            number,
            "DONE",
          ),
          404,
          "NOT_FOUND",
          path(scope, number),
        );
        expect(await read(tasks, data, before.taskNumber)).toEqual(before);
      },
    );
  test("a project key from another team cannot route the write", async ({
    statusTask: before,
    taskData: data,
    tasks,
    foreignTask,
  }) => {
    const scope = { teamKey: data.teamKey, projectKey: foreignTask.projectKey };
    await assertTaskError(
      await tasks.changeStatus(
        scope.teamKey,
        scope.projectKey,
        before.taskNumber,
        "DONE",
      ),
      404,
      "NOT_FOUND",
      path(scope, before.taskNumber),
    );
    expect(await read(tasks, data, before.taskNumber)).toEqual(before);
  });
  test("archived task history rejects status writes", async ({
    statusTask: before,
    taskData: data,
    tasks,
  }) => {
    expect(
      (
        await tasks.archive(data.teamKey, data.projectKey, before.taskNumber)
      ).status(),
    ).toBe(204);
    const snapshot = await read(tasks, data, before.taskNumber);
    await assertTaskError(
      await tasks.changeStatus(
        data.teamKey,
        data.projectKey,
        before.taskNumber,
        "DONE",
      ),
      404,
      "NOT_FOUND",
      path(data, before.taskNumber),
    );
    expect(await read(tasks, data, before.taskNumber)).toEqual(snapshot);
  });
  test("unauthenticated status writes reject without mutation", async ({
    statusTask: before,
    taskData: data,
    tasks,
    request,
  }) => {
    await assertTaskError(
      await new TasksClient(request).changeStatus(
        data.teamKey,
        data.projectKey,
        before.taskNumber,
        "DONE",
      ),
      401,
      "UNAUTHORIZED",
      path(data, before.taskNumber),
    );
    expect(await read(tasks, data, before.taskNumber)).toEqual(before);
  });
});
