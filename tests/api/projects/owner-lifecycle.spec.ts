import { test, expect } from "../../../src/fixtures/projectReviewFixtures";
import {
  assertProject,
  assertProjects,
  assertProjectArchived,
} from "../../../src/assertions/projectAssertions";
import { UserRole } from "../../../src/models/auth/UserRole";

test("a global USER with team OWNER membership can create, read, update, complete and archive projects @smoke", async ({
  ownerWorkspace: { teamKey, ownerId, globalRole, projects, data },
}) => {
  expect(globalRole).toBe(UserRole.USER);
  const created = await data.createProject();
  expect(created).toMatchObject({
    status: "ACTIVE",
    owner: { id: ownerId },
    createdBy: { id: ownerId },
    readOnly: false,
  });
  const read = await assertProject(
    await projects.getProject(teamKey, created.key),
  );
  expect(read.name).toBe(created.name);
  expect(
    (await assertProjects(await projects.list(teamKey))).content.map(
      (project) => project.key,
    ),
  ).toEqual([created.key]);
  const name = data.name("Owner lifecycle edit");
  const edited = await assertProject(
    await projects.update(teamKey, created.key, {
      name,
      description: "Regular-user owner lifecycle",
      plannedDueDate: "2030-06-15",
    }),
  );
  expect(edited).toMatchObject({
    name,
    plannedDueDay: "2030-06-15",
    owner: created.owner,
    createdBy: created.createdBy,
  });
  const completed = await assertProject(
    await projects.changeStatus(teamKey, created.key, { status: "COMPLETED" }),
  );
  expect(completed).toMatchObject({
    status: "COMPLETED",
    completedBy: { id: ownerId },
  });
  expect(completed.actualCompletionDate).not.toBeNull();
  await assertProjectArchived(await projects.archive(teamKey, created.key));
  const history = await assertProject(
    await projects.getProject(teamKey, created.key),
  );
  expect(history).toMatchObject({
    name,
    status: "COMPLETED",
    deleted: true,
    readOnly: true,
    deletedBy: { id: ownerId },
    completedBy: { id: ownerId },
    owner: created.owner,
  });
  expect((await assertProjects(await projects.list(teamKey))).content).toEqual(
    [],
  );
  expect(
    (
      await assertProjects(
        await projects.list(teamKey, { deletedFilter: "DELETED" }),
      )
    ).content.map((project) => project.key),
  ).toEqual([created.key]);
});
