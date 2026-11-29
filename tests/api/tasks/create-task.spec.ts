import { randomUUID } from "node:crypto";
import { test, expect } from "../../../src/fixtures/taskCreationFixtures";
import { TasksClient } from "../../../src/api/TasksClient";
import { TaskData } from "../../../src/data/TaskData";
import {
  assertTask,
  assertTasks,
  assertTaskError,
} from "../../../src/assertions/taskAssertions";

import {
  assertMember,
  assertMembersAdded,
  assertMembersRemoved,
} from "../../../src/assertions/membershipAssertions";
import { ProjectsClient } from "../../../src/api/ProjectsClient";
import { ProjectData } from "../../../src/data/ProjectData";
import type { CreateTaskPayload } from "../../../src/models/tasks/Task";

const path = (data: TaskData) =>
  "/api/teams/" + data.teamKey + "/projects/" + data.projectKey + "/tasks";
async function expectEmpty(data: TaskData, tasks: TasksClient): Promise<void> {
  const stored = await assertTasks(
    await tasks.list(data.teamKey, data.projectKey, { deletedFilter: "ALL" }),
  );
  expect(stored.totalElements).toBe(0);
  expect(stored.content).toEqual([]);
}

test.describe("API task creation", () => {
  test("owner creates a TODO task with persisted identity, assignment and lifecycle defaults @smoke", async ({
    taskData: data,
    tasks,
  }) => {
    const payload = data.payload();
    delete payload.description;
    const created = await data.createTask(payload);
    expect(created).toMatchObject({
      name: payload.name,
      description: null,
      taskNumber: 1,
      priority: "MEDIUM",
      status: "TODO",
      assignedUser: { id: data.assigneeId },
      supportUser: null,
      plannedStartDay: payload.plannedStartDate,
      plannedDueDay: payload.plannedDueDate,
      actualStartDate: null,
      actualCompletionDate: null,
      deletedAt: null,
      deletedBy: null,
      readOnly: false,
    });
    const stored = await assertTask(
      await tasks.getTask(data.teamKey, data.projectKey, created.taskNumber),
    );
    expect(stored).toMatchObject({
      name: created.name,
      taskNumber: created.taskNumber,
      assignedUser: created.assignedUser,
      supportUser: null,
      status: "TODO",
      priority: created.priority,
      plannedStartDay: created.plannedStartDay,
      plannedDueDay: created.plannedDueDay,
    });
    expect(Date.parse(stored.createdAt)).toBe(Date.parse(created.createdAt));
    expect(
      (
        await assertTasks(await tasks.list(data.teamKey, data.projectKey))
      ).content.map((t) => t.taskNumber),
    ).toEqual([1]);
  });
  for (const priority of ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const)
    test("accepts priority " + priority, async ({ taskData: data }) => {
      expect(
        (await data.createTask({ ...data.payload(), priority })).priority,
      ).toBe(priority);
    });
  test("normalizes case-insensitive priorities", async ({ taskData: data }) => {
    expect(
      (await data.createTask({ ...data.payload(), priority: "hIgH" })).priority,
    ).toBe("HIGH");
  });
  test("accepts minimum and maximum name lengths and the maximum description", async ({
    taskData: data,
  }) => {
    for (const name of ["A", "N".repeat(100)]) {
      const created = await data.createTask({
        ...data.payload(),
        name,
        description: "D".repeat(2000),
      });
      expect(created.name).toBe(name);
      expect(created.description).toBe("D".repeat(2000));
    }
  });
  test("trims Unicode names and preserves creation description whitespace", async ({
    taskData: data,
  }) => {
    const name = data.name("Équipe 日本語");
    expect(
      await data.createTask({
        ...data.payload(),
        name: "  " + name + "  ",
        description: "  Initial purpose  ",
      }),
    ).toMatchObject({ name, description: "  Initial purpose  " });
  });
  test("accepts explicit null optional fields", async ({ taskData: data }) => {
    expect(
      await data.createTask({
        ...data.payload(),
        description: null,
        supportId: null,
      }),
    ).toMatchObject({ description: null, supportUser: null });
  });
  test("assigns different active team members as assignee and support", async ({
    taskData: data,
    memberActors,
    tasks,
  }) => {
    const supportId = memberActors.second.identity.user.userId;
    const created = await data.createTask({ ...data.payload(), supportId });
    const current = await assertTask(
      await tasks.getTask(data.teamKey, data.projectKey, created.taskNumber),
    );
    expect(current.assignedUser).toMatchObject({
      id: data.assigneeId,
      email: memberActors.first.credentials.email,
    });
    expect(current.supportUser).toMatchObject({
      id: supportId,
      email: memberActors.second.credentials.email,
    });
  });
  test("permits repeated names while allocating distinct consecutive project numbers", async ({
    taskData: data,
  }) => {
    const payload = data.payload();
    const first = await data.createTask(payload),
      second = await data.createTask(payload);
    expect(first.name).toBe(second.name);
    expect([first.taskNumber, second.taskNumber]).toEqual([1, 2]);
  });
  test("starts numbering independently for each disposable project", async ({
    taskData: data,
    projectData,
    tasks,
  }) => {
    const project = await projectData.createProject();
    const other = new TaskData(
      data.teamKey,
      project.key,
      tasks,
      data.assigneeId,
    );
    try {
      const first = await data.createTask(),
        second = await other.createTask();
      expect([first.taskNumber, second.taskNumber]).toEqual([1, 1]);
      expect(
        (
          await assertTask(
            await tasks.getTask(data.teamKey, data.projectKey, 1),
          )
        ).name,
      ).toBe(first.name);
      expect(
        (await assertTask(await tasks.getTask(data.teamKey, project.key, 1)))
          .name,
      ).toBe(second.name);
    } finally {
      await other.cleanup();
    }
  });
  test("accepts legacy ISO timestamps without changing their instants", async ({
    taskData: data,
  }) => {
    const plannedStartDate = "2030-06-10T12:00:00Z",
      plannedDueDate = "2030-06-12T12:00:00Z";
    const created = await data.createTask({
      ...data.payload(),
      plannedStartDate,
      plannedDueDate,
    });
    expect(Date.parse(created.plannedStartDate)).toBe(
      Date.parse(plannedStartDate),
    );
    expect(Date.parse(created.plannedDueDate)).toBe(Date.parse(plannedDueDate));
  });
  test("allows start and due on the same inclusive planning day", async ({
    taskData: data,
  }) => {
    const day = "2030-06-10";
    const created = await data.createTask({
      ...data.payload(),
      plannedStartDate: day,
      plannedDueDate: day,
    });
    expect(created.plannedStartDay).toBe(day);
    expect(created.plannedDueDay).toBe(day);
  });
  test("rejects reversed dates atomically without consuming the next task number", async ({
    taskData: data,
    tasks,
  }) => {
    await assertTaskError(
      await data.create({
        ...data.payload(),
        plannedStartDate: "2030-06-15",
        plannedDueDate: "2030-06-10",
      }),
      409,
      "CONFLICT",
      path(data),
    );
    await expectEmpty(data, tasks);
    expect((await data.createTask()).taskNumber).toBe(1);
  });
  for (const field of [
    "name",
    "priority",
    "plannedStartDate",
    "plannedDueDate",
    "assigneeId",
  ] as const)
    for (const variant of ["missing", "null"] as const)
      test(
        "rejects " + variant + " " + field + " without saving",
        async ({ taskData: data, tasks }) => {
          const payload: CreateTaskPayload = data.payload();
          if (variant === "missing") delete payload[field];
          else payload[field] = null;
          await assertTaskError(
            await data.create(payload),
            400,
            "VALIDATION_ERROR",
            path(data),
          );
          await expectEmpty(data, tasks);
        },
      );
  const invalid: Array<{
    label: string;
    payload: CreateTaskPayload;
    error: string;
  }> = [
    { label: "empty name", payload: { name: "" }, error: "VALIDATION_ERROR" },
    {
      label: "blank name",
      payload: { name: "   " },
      error: "VALIDATION_ERROR",
    },
    {
      label: "name over 100 characters",
      payload: { name: "N".repeat(101) },
      error: "VALIDATION_ERROR",
    },
    {
      label: "description over 2000 characters",
      payload: { description: "D".repeat(2001) },
      error: "VALIDATION_ERROR",
    },
    {
      label: "unknown priority",
      payload: { priority: "URGENT" },
      error: "INVALID_REQUEST",
    },
    {
      label: "malformed assignee UUID",
      payload: { assigneeId: "not-a-uuid" },
      error: "INVALID_REQUEST",
    },
    {
      label: "malformed support UUID",
      payload: { supportId: "not-a-uuid" },
      error: "INVALID_REQUEST",
    },
    {
      label: "malformed start",
      payload: { plannedStartDate: "not-a-date" },
      error: "BAD_REQUEST",
    },
    {
      label: "empty start",
      payload: { plannedStartDate: "" },
      error: "BAD_REQUEST",
    },
    {
      label: "impossible due day",
      payload: { plannedDueDate: "2030-02-30" },
      error: "BAD_REQUEST",
    },
    {
      label: "empty due",
      payload: { plannedDueDate: "" },
      error: "BAD_REQUEST",
    },
  ];
  for (const scenario of invalid)
    test(
      "rejects " + scenario.label + " without saving",
      async ({ taskData: data, tasks }) => {
        await assertTaskError(
          await data.create({ ...data.payload(), ...scenario.payload }),
          400,
          scenario.error,
          path(data),
        );
        await expectEmpty(data, tasks);
      },
    );
  test("rejects using the same person as assignee and support", async ({
    taskData: data,
    tasks,
  }) => {
    await assertTaskError(
      await data.create({ ...data.payload(), supportId: data.assigneeId }),
      409,
      "CONFLICT",
      path(data),
    );
    await expectEmpty(data, tasks);
  });
  for (const field of ["assigneeId", "supportId"] as const)
    test(
      "rejects a nonmember " + field,
      async ({ taskData: data, tasks, memberActors }) => {
        await assertTaskError(
          await data.create({
            ...data.payload(),
            [field]: memberActors.manager.identity.user.userId,
          }),
          403,
          "FORBIDDEN",
          path(data),
        );
        await expectEmpty(data, tasks);
      },
    );
  test("a global USER with team ADMIN membership can create tasks", async ({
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
    expect((await data.createTask(data.payload(), client)).status).toBe("TODO");
  });
  for (const persona of ["member", "nonmember", "global observer"] as const)
    test(
      persona + " cannot create tasks",
      async ({ taskData: data, tasks, memberActors, teamActors }) => {
        const actor =
          persona === "member"
            ? memberActors.first
            : persona === "nonmember"
              ? memberActors.manager
              : teamActors.SUPER_ADMIN;
        const client = new TasksClient(actor.request).withToken(
          actor.identity.token,
        );
        await assertTaskError(
          await data.create(data.payload(), client),
          403,
          "FORBIDDEN",
          path(data),
        );
        await expectEmpty(data, tasks);
      },
    );
  test("unauthenticated creation is rejected", async ({
    taskData: data,
    tasks,
    request,
  }) => {
    await assertTaskError(
      await data.create(data.payload(), new TasksClient(request)),
      401,
      "UNAUTHORIZED",
      path(data),
    );
    await expectEmpty(data, tasks);
  });
  for (const resource of ["team", "project"] as const)
    test(
      "an unknown " + resource + " rejects creation",
      async ({ taskData: data, tasks }) => {
        const missing = "MISSING" + randomUUID().replaceAll("-", "");
        const teamKey = resource === "team" ? missing : data.teamKey;
        const projectKey = resource === "project" ? missing : data.projectKey;
        await assertTaskError(
          await tasks.create(teamKey, projectKey, data.payload()),
          404,
          "NOT_FOUND",
          "/api/teams/" + teamKey + "/projects/" + projectKey + "/tasks",
        );
        await expectEmpty(data, tasks);
      },
    );
  test("a project key from another owned team cannot escape its route scope", async ({
    taskData: data,
    tasks,
    teamData,
    projectData,
  }) => {
    const otherTeam = await teamData.createTeam();
    const foreign = await projectData.createProject(
      projectData.payload(),
      undefined,
      otherTeam.key,
    );
    await assertTaskError(
      await tasks.create(data.teamKey, foreign.key, data.payload()),
      404,
      "NOT_FOUND",
      "/api/teams/" + data.teamKey + "/projects/" + foreign.key + "/tasks",
    );
    await expectEmpty(data, tasks);
    expect(
      (await assertTasks(await tasks.list(otherTeam.key, foreign.key)))
        .totalElements,
    ).toBe(0);
  });
  for (const resource of ["team", "project"] as const)
    test(
      "an archived " + resource + " rejects creation",
      async ({ taskData: data, tasks, projects, teams }) => {
        const response =
          resource === "team"
            ? await teams.archive(data.teamKey)
            : await projects.archive(data.teamKey, data.projectKey);
        expect(response.status()).toBe(204);
        await assertTaskError(
          await data.create(),
          404,
          "NOT_FOUND",
          path(data),
        );
        await expectEmpty(data, tasks);
      },
    );

  test("a global USER who owns the team can create tasks", async ({
    taskData: data,
    teams,
    teamData,
    memberActors,
  }) => {
    const actor = memberActors.first;
    const response = await teams.transferOwnership(
      data.teamKey,
      actor.identity.user.userId,
    );
    // Enroll the new authority before a later assertion can fail.
    if (response.status() === 200)
      teamData.useCleanupClient(data.teamKey, actor.teams);
    const owner = await assertMember(response);
    expect(owner).toMatchObject({
      id: actor.identity.user.userId,
      teamRole: "OWNER",
      globalRole: "USER",
    });
    const client = new TasksClient(actor.request).withToken(
      actor.identity.token,
    );
    expect((await data.createTask(data.payload(), client)).status).toBe("TODO");
  });
  test("global ADMIN without membership cannot create tasks in another owned team's project", async ({
    taskData: data,
    tasks,
    teamData,
    teamActors,
  }) => {
    const actor = teamActors.SUPER_ADMIN;
    const team = await teamData.createTeam(teamData.payload(), actor.client);
    const projects = new ProjectsClient(actor.request).withToken(
      actor.identity.token,
    );
    const ownedProjects = new ProjectData(team.key, projects);
    try {
      const project = await ownedProjects.createProject();
      const owner = new TasksClient(actor.request).withToken(
        actor.identity.token,
      );
      const other = new TaskData(
        team.key,
        project.key,
        owner,
        actor.identity.user.userId,
      );
      try {
        await assertTaskError(
          await other.create(other.payload(), tasks),
          403,
          "FORBIDDEN",
          path(other),
        );
        await expectEmpty(other, owner);
      } finally {
        await other.cleanup();
      }
    } finally {
      await ownedProjects.cleanup();
    }
    await expectEmpty(data, tasks);
  });
  for (const field of ["assigneeId", "supportId"] as const)
    test(
      "a removed team member cannot be selected as " + field,
      async ({ taskData: data, tasks, members, memberActors }) => {
        const id =
          field === "assigneeId"
            ? data.assigneeId
            : memberActors.second.identity.user.userId;
        const removed = await assertMembersRemoved(
          await members.remove(data.teamKey, { userIds: [id] }),
        );
        expect(removed.failed).toEqual([]);
        await assertTaskError(
          await data.create({ ...data.payload(), [field]: id }),
          403,
          "FORBIDDEN",
          path(data),
        );
        await expectEmpty(data, tasks);
      },
    );
});
