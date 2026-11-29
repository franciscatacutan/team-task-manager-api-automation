import { test, expect } from "../../../src/fixtures/taskArchiveFixtures";
import { TasksClient } from "../../../src/api/TasksClient";
import {
  assertTask,
  assertTaskArchived,
  assertTaskError,
  assertTasks,
} from "../../../src/assertions/taskAssertions";
import {
  assertMember,
  assertMembersAdded,
} from "../../../src/assertions/membershipAssertions";

test("a global USER team OWNER completes the task lifecycle without being its assignee or support @smoke", async ({
  taskData: data,
  tasks,
  teams,
  teamData,
  members,
  memberActors,
}) => {
  const actor = memberActors.manager;
  const id = actor.identity.user.userId;
  expect(
    (
      await assertMembersAdded(
        await members.add(data.teamKey, {
          members: [{ userId: id, role: "MEMBER" }],
        }),
      )
    ).failed,
  ).toEqual([]);
  const transfer = await teams.transferOwnership(data.teamKey, id);
  if (transfer.status() === 200)
    teamData.useCleanupClient(data.teamKey, actor.teams);
  expect(await assertMember(transfer)).toMatchObject({
    id,
    teamRole: "OWNER",
    globalRole: "USER",
  });
  const client = new TasksClient(actor.request).withToken(actor.identity.token);
  const created = await data.createTask(
    { ...data.payload(), supportId: memberActors.second.identity.user.userId },
    client,
  );
  expect(created).toMatchObject({
    status: "TODO",
    taskNumber: 1,
    readOnly: false,
  });
  expect(created.assignedUser.id).not.toBe(id);
  expect(created.supportUser?.id).not.toBe(id);
  const name = data.name("USER owner lifecycle");
  await assertTask(
    await client.update(data.teamKey, data.projectKey, created.taskNumber, {
      name,
      description: "Lifecycle verified through one USER owner session",
      priority: "CRITICAL",
      plannedStartDate: "2030-06-11",
      plannedDueDate: "2030-06-21",
    }),
  );
  await assertTask(
    await client.changeAssignee(
      data.teamKey,
      data.projectKey,
      created.taskNumber,
      memberActors.second.identity.user.userId,
    ),
  );
  await assertTask(
    await client.changeSupport(
      data.teamKey,
      data.projectKey,
      created.taskNumber,
      memberActors.first.identity.user.userId,
    ),
  );
  await assertTask(
    await client.changeStatus(
      data.teamKey,
      data.projectKey,
      created.taskNumber,
      "IN_PROGRESS",
    ),
  );
  const started = await assertTask(
    await client.getTask(data.teamKey, data.projectKey, created.taskNumber),
  );
  expect(started.actualStartDate).not.toBeNull();
  await assertTask(
    await client.changeStatus(
      data.teamKey,
      data.projectKey,
      created.taskNumber,
      "DONE",
    ),
  );
  const completed = await assertTask(
    await client.getTask(data.teamKey, data.projectKey, created.taskNumber),
  );
  expect(completed.actualStartDate).toBe(started.actualStartDate);
  expect(completed.actualCompletionDate).not.toBeNull();
  await assertTask(
    await client.changeStatus(
      data.teamKey,
      data.projectKey,
      created.taskNumber,
      "IN_REVIEW",
    ),
  );
  const reopened = await assertTask(
    await client.getTask(data.teamKey, data.projectKey, created.taskNumber),
  );
  expect(reopened).toMatchObject({
    name,
    priority: "CRITICAL",
    plannedStartDay: "2030-06-11",
    plannedDueDay: "2030-06-21",
    status: "IN_REVIEW",
    actualStartDate: started.actualStartDate,
    actualCompletionDate: null,
    assignedUser: { id: memberActors.second.identity.user.userId },
    supportUser: { id: memberActors.first.identity.user.userId },
  });
  expect(
    (
      await assertTasks(
        await client.list(data.teamKey, data.projectKey, {
          search: name,
          status: ["IN_REVIEW"],
          priority: ["CRITICAL"],
        }),
      )
    ).content.map((t) => t.taskNumber),
  ).toEqual([created.taskNumber]);
  await assertTaskArchived(
    await client.archive(data.teamKey, data.projectKey, created.taskNumber),
  );
  const archived = await assertTask(
    await client.getTask(data.teamKey, data.projectKey, created.taskNumber),
  );
  expect(archived).toMatchObject({
    name,
    status: "IN_REVIEW",
    actualStartDate: started.actualStartDate,
    actualCompletionDate: null,
    deletedAt: expect.any(String),
    deletedBy: { id },
    readOnly: true,
  });
  expect(
    (await assertTasks(await client.list(data.teamKey, data.projectKey)))
      .content,
  ).toEqual([]);
  expect(
    (
      await assertTasks(
        await client.list(data.teamKey, data.projectKey, {
          deletedFilter: "DELETED",
        }),
      )
    ).content.map((t) => t.taskNumber),
  ).toEqual([created.taskNumber]);
  await assertTaskError(
    await client.archive(data.teamKey, data.projectKey, created.taskNumber),
    404,
    "NOT_FOUND",
    `/api/teams/${data.teamKey}/projects/${data.projectKey}/tasks/${created.taskNumber}`,
  );
  expect(
    await assertTask(
      await tasks.getTask(data.teamKey, data.projectKey, created.taskNumber),
    ),
  ).toEqual(archived);
});
