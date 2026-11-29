import type { TestFixture } from "@playwright/test";
import { test as base, uiTest as uiBase } from "./taskViewFixtures";
import { assertTask } from "../assertions/taskAssertions";
import { TaskUpdatePage } from "../pages/TaskUpdatePage";
import type { Task } from "../models/tasks/Task";
import type { TaskData } from "../data/TaskData";
import type { TasksClient } from "../api/TasksClient";

interface UpdateFixtures {
  editableTask: Task;
  editSupportId: string;
}
const editableTask: TestFixture<
  Task,
  { taskData: TaskData; tasks: TasksClient; editSupportId: string }
> = async ({ taskData: data, tasks, editSupportId }, use) => {
  const created = await data.createTask({
    ...data.payload(),
    supportId: editSupportId,
  });
  // Persisted snapshots normalize database timestamp precision before rollback/no-op comparisons.
  await use(
    await assertTask(
      await tasks.getTask(data.teamKey, data.projectKey, created.taskNumber),
    ),
  );
};
export const test = base.extend<UpdateFixtures>({
  editSupportId: async ({ memberActors }, use) => {
    await use(memberActors.second.identity.user.userId);
  },
  editableTask,
});
export const uiTest = uiBase.extend<
  UpdateFixtures & { taskUpdatePage: TaskUpdatePage }
>({
  editSupportId: async ({ memberActors }, use) => {
    await use(memberActors.second.identity.user.userId);
  },
  editableTask,
  taskUpdatePage: async ({ teamsPage, editableTask, taskData, page }, use) => {
    void teamsPage;
    const ui = new TaskUpdatePage(page);
    await ui.open(
      taskData.teamKey,
      taskData.projectKey,
      editableTask.taskNumber,
    );
    await ui.name.waitFor({ state: "visible" });
    await use(ui);
  },
});
export { expect } from "@playwright/test";
