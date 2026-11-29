import { randomUUID } from "node:crypto";
import { test, expect } from "../../../src/fixtures/taskViewFixtures";
import { TasksClient } from "../../../src/api/TasksClient";
import {
  assertTask,
  assertTasks,
  assertTaskAssignees,
  assertTaskError,
} from "../../../src/assertions/taskAssertions";
import {
  assertMembersAdded,
  assertMembersRemoved,
} from "../../../src/assertions/membershipAssertions";
import type { TaskQuery } from "../../../src/models/tasks/Task";

const path = (team: string, project: string, suffix = "") =>
  "/api/teams/" + team + "/projects/" + project + "/tasks" + suffix;
test.describe("API task viewing", () => {
  test("lists the exact project catalog with page metadata and reloadable details @smoke", async ({
    taskCatalog,
    taskData: data,
    tasks,
  }) => {
    const page = await assertTasks(
      await tasks.list(data.teamKey, data.projectKey, {
        sort: "taskNumber,asc",
      }),
    );
    expect(page).toMatchObject({
      page: 0,
      size: 20,
      totalElements: 4,
      totalPages: 1,
      first: true,
      last: true,
    });
    expect(page.content.map((t) => t.taskNumber)).toEqual(
      taskCatalog.map((t) => t.taskNumber),
    );
    const chosen = taskCatalog[1]!;
    const stored = await assertTask(
      await tasks.getTask(data.teamKey, data.projectKey, chosen.taskNumber),
    );
    expect(stored).toMatchObject({
      name: chosen.name,
      description: chosen.description,
      status: chosen.status,
      priority: chosen.priority,
      assignedUser: chosen.assignedUser,
      supportUser: chosen.supportUser,
      taskNumber: chosen.taskNumber,
      plannedStartDay: chosen.plannedStartDay,
      plannedDueDay: chosen.plannedDueDay,
      readOnly: false,
    });
    expect(Date.parse(stored.createdAt)).toBe(Date.parse(chosen.createdAt));
  });
  test("empty projects return a valid empty page", async ({
    taskData: data,
    tasks,
  }) => {
    expect(
      await assertTasks(await tasks.list(data.teamKey, data.projectKey)),
    ).toMatchObject({
      content: [],
      page: 0,
      totalElements: 0,
      totalPages: 0,
      first: true,
      last: true,
    });
  });
  for (const variant of [
    "name",
    "description",
    "actor names",
    "number",
  ] as const)
    test(
      "searches by " +
        variant +
        " using trimmed case-insensitive text or a task number",
      async ({ taskCatalog: c, taskData: data, tasks }) => {
        const search =
          variant === "name"
            ? "  " + c[0]!.name.toUpperCase() + "  "
            : variant === "description"
              ? "NEBULA"
              : variant === "number"
                ? "#" + c[3]!.taskNumber
                : "memberone";
        const expected =
          variant === "name"
            ? [c[0]!]
            : variant === "description"
              ? [c[1]!]
              : variant === "number"
                ? [c[3]!]
                : c.filter(
                    (t) =>
                      t.assignedUser.firstName === "MemberOne" ||
                      t.supportUser?.firstName === "MemberOne",
                  );
        const result = await assertTasks(
          await tasks.list(data.teamKey, data.projectKey, {
            search,
            sort: "taskNumber,asc",
          }),
        );
        expect(result.content.map((t) => t.taskNumber)).toEqual(
          expected.map((t) => t.taskNumber),
        );
        expect(result.totalElements).toBe(expected.length);
      },
    );
  test("blank search keeps the catalog and an unmatched search returns no records", async ({
    taskCatalog,
    taskData: data,
    tasks,
  }) => {
    expect(
      (
        await assertTasks(
          await tasks.list(data.teamKey, data.projectKey, { search: "   " }),
        )
      ).totalElements,
    ).toBe(taskCatalog.length);
    expect(
      (
        await assertTasks(
          await tasks.list(data.teamKey, data.projectKey, {
            search: "MISSING-" + randomUUID(),
          }),
        )
      ).content,
    ).toEqual([]);
  });
  for (const token of ["%", "_", "!"])
    test(
      "treats search character " + token + " literally",
      async ({ taskCatalog, taskData: data, tasks }) => {
        void taskCatalog;
        const special = await data.createTask({
          ...data.payload(),
          name: data.name("Literal " + token),
          description: null,
        });
        expect(
          (
            await assertTasks(
              await tasks.list(data.teamKey, data.projectKey, {
                search: token,
              }),
            )
          ).content.map((t) => t.taskNumber),
        ).toEqual([special.taskNumber]);
      },
    );
  test("status filters include the union of populated states", async ({
    taskCatalog: c,
    taskData: data,
    tasks,
  }) => {
    const result = await assertTasks(
      await tasks.list(data.teamKey, data.projectKey, {
        status: ["IN_PROGRESS", "DONE"],
        sort: "taskNumber,asc",
      }),
    );
    expect(result.content.map((t) => t.taskNumber)).toEqual([
      c[1]!.taskNumber,
      c[2]!.taskNumber,
    ]);
  });
  test("priority filters include the union of requested severities", async ({
    taskCatalog: c,
    taskData: data,
    tasks,
  }) => {
    expect(
      (
        await assertTasks(
          await tasks.list(data.teamKey, data.projectKey, {
            priority: ["LOW", "CRITICAL"],
            sort: "taskNumber,asc",
          }),
        )
      ).content.map((t) => t.taskNumber),
    ).toEqual([c[0]!.taskNumber, c[3]!.taskNumber]);
  });
  test("different filter dimensions intersect rather than widen results", async ({
    taskCatalog: c,
    taskData: data,
    tasks,
  }) => {
    expect(
      (
        await assertTasks(
          await tasks.list(data.teamKey, data.projectKey, {
            status: ["IN_PROGRESS", "DONE"],
            priority: ["HIGH"],
            search: "nebula",
            assigneeId: c[1]!.assignedUser.id,
            supportId: data.assigneeId,
          }),
        )
      ).content.map((t) => t.taskNumber),
    ).toEqual([c[1]!.taskNumber]);
  });
  for (const field of ["assigneeId", "supportId"] as const)
    test(
      "filters by " + field,
      async ({ taskCatalog: c, taskData: data, tasks }) => {
        const result = await assertTasks(
          await tasks.list(data.teamKey, data.projectKey, {
            [field]: data.assigneeId,
            sort: "taskNumber,asc",
          }),
        );
        const expected = c.filter(
          (t) =>
            (field === "assigneeId" ? t.assignedUser : t.supportUser)?.id ===
            data.assigneeId,
        );
        expect(result.content.map((t) => t.taskNumber)).toEqual(
          expected.map((t) => t.taskNumber),
        );
      },
    );
  test("overdue filtering includes open past-due tasks and excludes completed and future tasks", async ({
    taskCatalog: c,
    taskData: data,
    tasks,
  }) => {
    expect(
      (
        await assertTasks(
          await tasks.list(data.teamKey, data.projectKey, { overdue: true }),
        )
      ).content.map((t) => t.taskNumber),
    ).toEqual([c[1]!.taskNumber]);
    expect(
      (
        await assertTasks(
          await tasks.list(data.teamKey, data.projectKey, { overdue: false }),
        )
      ).totalElements,
    ).toBe(c.length);
  });
  for (const field of ["name", "priority", "taskNumber"] as const)
    for (const order of ["asc", "desc"] as const)
      test(
        "sorts " + field + " " + order + " using public field semantics",
        async ({ taskCatalog: c, taskData: data, tasks }) => {
          const rank = { LOW: 0, MEDIUM: 1, HIGH: 2, CRITICAL: 3 };
          const expected = [...c].sort((a, b) =>
            field === "name"
              ? a.name.localeCompare(b.name)
              : field === "priority"
                ? rank[a.priority] - rank[b.priority]
                : a.taskNumber - b.taskNumber,
          );
          if (order === "desc") expected.reverse();
          expect(
            (
              await assertTasks(
                await tasks.list(data.teamKey, data.projectKey, {
                  sort: field + "," + order,
                }),
              )
            ).content.map((t) => t.taskNumber),
          ).toEqual(expected.map((t) => t.taskNumber));
        },
      );
  test("pagination preserves exact slices without duplicates and handles an out-of-range page", async ({
    taskCatalog: c,
    taskData: data,
    tasks,
  }) => {
    const pages = [];
    for (const page of [0, 1]) {
      const result = await assertTasks(
        await tasks.list(data.teamKey, data.projectKey, {
          size: 2,
          page,
          sort: "taskNumber,asc",
        }),
      );
      expect(result).toMatchObject({
        page,
        size: 2,
        totalPages: 2,
        totalElements: 4,
        first: page === 0,
        last: page === 1,
      });
      pages.push(...result.content);
    }
    expect(pages.map((t) => t.taskNumber)).toEqual(c.map((t) => t.taskNumber));
    const outside = await assertTasks(
      await tasks.list(data.teamKey, data.projectKey, { page: 99, size: 2 }),
    );
    expect(outside).toMatchObject({
      content: [],
      page: 99,
      totalElements: 4,
      last: true,
    });
  });
  test("all=true returns the complete sorted catalog despite a requested page and size", async ({
    taskCatalog: c,
    taskData: data,
    tasks,
  }) => {
    const all = await assertTasks(
      await tasks.list(data.teamKey, data.projectKey, {
        page: 8,
        size: 1,
        all: true,
        sort: "taskNumber,asc",
      }),
    );
    expect(all.content.map((t) => t.taskNumber)).toEqual(
      c.map((t) => t.taskNumber),
    );
    expect(all.totalElements).toBe(c.length);
  });
  for (const sort of ["unknown", "priorityRank"])
    test(
      "rejects unsupported sort " + sort,
      async ({ taskData: data, tasks }) => {
        await assertTaskError(
          await tasks.list(data.teamKey, data.projectKey, {
            sort: sort + ",asc",
          }),
          400,
          "BAD_REQUEST",
          path(data.teamKey, data.projectKey),
        );
      },
    );
  for (const query of [
    { status: ["UNKNOWN"] },
    { priority: ["URGENT"] },
    { assigneeId: "not-a-uuid" },
  ] satisfies TaskQuery[])
    test(
      "rejects malformed query " + Object.keys(query)[0],
      async ({ taskData: data, tasks }) => {
        // Spring binding owns the error representation; the declared query contract requires HTTP 400.
        expect(
          (await tasks.list(data.teamKey, data.projectKey, query)).status(),
        ).toBe(400);
      },
    );
  test("archive visibility selects active, archived and combined records while retaining original status", async ({
    taskCatalog: c,
    taskData: data,
    tasks,
  }) => {
    const archived = c[3]!;
    expect(
      (
        await tasks.archive(data.teamKey, data.projectKey, archived.taskNumber)
      ).status(),
    ).toBe(204);
    expect(
      (
        await assertTasks(await tasks.list(data.teamKey, data.projectKey))
      ).content
        .map((t) => t.taskNumber)
        .sort(),
    ).toEqual(
      c
        .slice(0, 3)
        .map((t) => t.taskNumber)
        .sort(),
    );
    expect(
      (
        await assertTasks(
          await tasks.list(data.teamKey, data.projectKey, {
            deletedFilter: "DELETED",
          }),
        )
      ).content.map((t) => t.taskNumber),
    ).toEqual([archived.taskNumber]);
    expect(
      (
        await assertTasks(
          await tasks.list(data.teamKey, data.projectKey, {
            deletedFilter: "ALL",
          }),
        )
      ).totalElements,
    ).toBe(4);
    const detail = await assertTask(
      await tasks.getTask(data.teamKey, data.projectKey, archived.taskNumber),
    );
    expect(detail).toMatchObject({
      name: archived.name,
      status: archived.status,
      taskNumber: archived.taskNumber,
      readOnly: true,
    });
    expect(detail.deletedAt).not.toBeNull();
    expect(
      (
        await assertTasks(
          await tasks.list(data.teamKey, data.projectKey, {
            overdue: true,
            deletedFilter: "ALL",
          }),
        )
      ).content.map((t) => t.taskNumber),
    ).toEqual([c[1]!.taskNumber]);
  });
  test("assignee choices are unique, project scoped and searchable by identity", async ({
    taskCatalog: c,
    taskData: data,
    tasks,
  }) => {
    const result = await assertTaskAssignees(
      await tasks.assignees(data.teamKey, data.projectKey),
    );
    expect(result.size).toBe(20);
    expect(result.totalElements).toBe(2);
    expect(result.content.map((u) => u.id).sort()).toEqual(
      [c[0]!.assignedUser.id, c[1]!.assignedUser.id].sort(),
    );
    const selected = await assertTaskAssignees(
      await tasks.assignees(data.teamKey, data.projectKey, {
        search: "  " + c[0]!.assignedUser.email.toUpperCase() + "  ",
      }),
    );
    expect(selected.content.map((u) => u.id)).toEqual([data.assigneeId]);
    expect(
      (
        await assertTaskAssignees(
          await tasks.assignees(data.teamKey, data.projectKey, {
            assigneeId: randomUUID(),
          }),
        )
      ).content,
    ).toEqual([]);
  });
  test("assignee history follows archive scope and validates search length", async ({
    taskCatalog: c,
    taskData: data,
    tasks,
  }) => {
    expect(
      (
        await tasks.archive(data.teamKey, data.projectKey, c[3]!.taskNumber)
      ).status(),
    ).toBe(204);
    expect(
      (
        await assertTaskAssignees(
          await tasks.assignees(data.teamKey, data.projectKey, {
            deletedFilter: "DELETED",
          }),
        )
      ).content.map((u) => u.id),
    ).toEqual([c[3]!.assignedUser.id]);
    await assertTaskError(
      await tasks.assignees(data.teamKey, data.projectKey, {
        search: "X".repeat(255),
      }),
      400,
      "BAD_REQUEST",
      path(data.teamKey, data.projectKey, "/assignees"),
    );
  });
  test("regular members can read unassigned active tasks but cannot expose archived records", async ({
    taskCatalog: c,
    taskData: data,
    tasks,
    memberActors,
  }) => {
    const actor = memberActors.first,
      client = new TasksClient(actor.request).withToken(actor.identity.token);
    expect(
      (
        await assertTask(
          await client.getTask(data.teamKey, data.projectKey, c[3]!.taskNumber),
        )
      ).name,
    ).toBe(c[3]!.name);
    expect(
      (await assertTasks(await client.list(data.teamKey, data.projectKey)))
        .totalElements,
    ).toBe(4);
    expect(
      (
        await tasks.archive(data.teamKey, data.projectKey, c[3]!.taskNumber)
      ).status(),
    ).toBe(204);
    for (const deletedFilter of ["ACTIVE", "ALL", "DELETED"] as const)
      expect(
        (
          await assertTasks(
            await client.list(data.teamKey, data.projectKey, { deletedFilter }),
          )
        ).totalElements,
      ).toBe(3);
    await assertTaskError(
      await client.getTask(data.teamKey, data.projectKey, c[3]!.taskNumber),
      404,
      "NOT_FOUND",
      path(data.teamKey, data.projectKey, "/" + c[3]!.taskNumber),
    );
    expect(
      (
        await assertTaskAssignees(
          await client.assignees(data.teamKey, data.projectKey, {
            deletedFilter: "DELETED",
          }),
        )
      ).totalElements,
    ).toBe(2);
  });
  test("a global USER with team ADMIN membership can read archived history", async ({
    taskCatalog: c,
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
            members: [{ userId: actor.identity.user.userId, role: "ADMIN" }],
          }),
        )
      ).failed,
    ).toEqual([]);
    expect(
      (
        await tasks.archive(data.teamKey, data.projectKey, c[0]!.taskNumber)
      ).status(),
    ).toBe(204);
    const client = new TasksClient(actor.request).withToken(
      actor.identity.token,
    );
    expect(
      (
        await assertTasks(
          await client.list(data.teamKey, data.projectKey, {
            deletedFilter: "ALL",
          }),
        )
      ).totalElements,
    ).toBe(4);
    expect(
      (
        await assertTask(
          await client.getTask(data.teamKey, data.projectKey, c[0]!.taskNumber),
        )
      ).readOnly,
    ).toBe(true);
  });
  test("a nonmember cannot list tasks, read details or enumerate assignees", async ({
    taskCatalog: c,
    taskData: data,
    memberActors,
  }) => {
    const actor = memberActors.manager,
      client = new TasksClient(actor.request).withToken(actor.identity.token);
    for (const [response, suffix] of [
      [await client.list(data.teamKey, data.projectKey), ""],
      [
        await client.getTask(data.teamKey, data.projectKey, c[0]!.taskNumber),
        "/" + c[0]!.taskNumber,
      ],
      [await client.assignees(data.teamKey, data.projectKey), "/assignees"],
    ] as const)
      await assertTaskError(
        response,
        404,
        "NOT_FOUND",
        path(data.teamKey, data.projectKey, suffix),
      );
  });
  test("assignment history stops granting reads after membership removal", async ({
    taskCatalog: c,
    taskData: data,
    members,
    memberActors,
  }) => {
    const actor = memberActors.first,
      client = new TasksClient(actor.request).withToken(actor.identity.token);
    expect(
      (
        await assertTask(
          await client.getTask(data.teamKey, data.projectKey, c[0]!.taskNumber),
        )
      ).assignedUser.id,
    ).toBe(actor.identity.user.userId);
    expect(
      (
        await assertMembersRemoved(
          await members.remove(data.teamKey, {
            userIds: [actor.identity.user.userId],
          }),
        )
      ).failed,
    ).toEqual([]);
    await assertTaskError(
      await client.list(data.teamKey, data.projectKey),
      404,
      "NOT_FOUND",
      path(data.teamKey, data.projectKey),
    );
    await assertTaskError(
      await client.getTask(data.teamKey, data.projectKey, c[0]!.taskNumber),
      404,
      "NOT_FOUND",
      path(data.teamKey, data.projectKey, "/" + c[0]!.taskNumber),
    );
  });
  test("global ADMIN and SUPER_ADMIN observers can read another team's scoped task", async ({
    foreignTask: foreign,
    teamActors,
  }) => {
    for (const actor of [teamActors.ADMIN, teamActors.SUPER_ADMIN]) {
      const client = new TasksClient(actor.request).withToken(
        actor.identity.token,
      );
      expect(
        (
          await assertTask(
            await client.getTask(
              foreign.teamKey,
              foreign.projectKey,
              foreign.task.taskNumber,
            ),
          )
        ).name,
      ).toBe(foreign.task.name);
      expect(
        (
          await assertTasks(
            await client.list(foreign.teamKey, foreign.projectKey),
          )
        ).totalElements,
      ).toBe(1);
    }
  });
  test("identical task numbers remain bound to their own team and project", async ({
    taskCatalog: c,
    taskData: data,
    tasks,
    foreignTask: foreign,
  }) => {
    expect(foreign.task.taskNumber).toBe(c[0]!.taskNumber);
    expect(
      (
        await assertTask(
          await tasks.getTask(data.teamKey, data.projectKey, c[0]!.taskNumber),
        )
      ).name,
    ).toBe(c[0]!.name);
    await assertTaskError(
      await tasks.getTask(
        data.teamKey,
        foreign.projectKey,
        foreign.task.taskNumber,
      ),
      404,
      "NOT_FOUND",
      path(data.teamKey, foreign.projectKey, "/" + foreign.task.taskNumber),
    );
  });
  for (const scope of ["team", "project", "task"] as const)
    test(
      "unknown " + scope + " cannot expose task details",
      async ({ taskData: data, tasks }) => {
        const missing = "MISSING" + randomUUID().replaceAll("-", "");
        const team = scope === "team" ? missing : data.teamKey,
          project = scope === "project" ? missing : data.projectKey;
        await assertTaskError(
          await tasks.getTask(team, project, 999999),
          404,
          "NOT_FOUND",
          path(team, project, "/999999"),
        );
      },
    );
  test("unauthenticated list, detail and assignee reads are rejected", async ({
    taskData: data,
    request,
  }) => {
    const client = new TasksClient(request);
    for (const [response, suffix] of [
      [await client.list(data.teamKey, data.projectKey), ""],
      [await client.getTask(data.teamKey, data.projectKey, 1), "/1"],
      [await client.assignees(data.teamKey, data.projectKey), "/assignees"],
    ] as const)
      await assertTaskError(
        response,
        401,
        "UNAUTHORIZED",
        path(data.teamKey, data.projectKey, suffix),
      );
  });
});
