import type { TestFixture } from "@playwright/test";
import { test as base, uiTest as uiBase } from "./taskUpdateFixtures";
import { assertTask } from "../assertions/taskAssertions";
import { TaskStatusPage } from "../pages/TaskStatusPage";
import { UserRole } from "../models/auth/UserRole";
import type { Task, TaskStatus } from "../models/tasks/Task";
import type { TaskData } from "../data/TaskData";
import type { TasksClient } from "../api/TasksClient";

interface StatusFixtures {
  initialTaskStatus: Exclude<TaskStatus, "DELETED">;
  statusTask: Task;
}
const statusTask: TestFixture<
  Task,
  StatusFixtures & {
    editableTask: Task;
    taskData: TaskData;
    tasks: TasksClient;
  }
> = async ({ editableTask, initialTaskStatus, taskData: data, tasks }, use) => {
  if (initialTaskStatus !== "TODO")
    await assertTask(
      await tasks.changeStatus(
        data.teamKey,
        data.projectKey,
        editableTask.taskNumber,
        initialTaskStatus,
      ),
    );
  await use(
    await assertTask(
      await tasks.getTask(
        data.teamKey,
        data.projectKey,
        editableTask.taskNumber,
      ),
    ),
  );
};
export const test = base.extend<StatusFixtures>({
  initialTaskStatus: ["TODO", { option: true }],
  statusTask,
});
export const uiTest = uiBase.extend<
  StatusFixtures & {
    statusAsSupport: boolean;
    taskStatusPage: TaskStatusPage;
  }
>({
  initialTaskStatus: ["TODO", { option: true }],
  statusAsSupport: [false, { option: true }],
  statusTask,
  testAccount: async ({ testAccount, statusAsSupport, memberActors }, use) => {
    await use(
      statusAsSupport
        ? { role: UserRole.USER, credentials: memberActors.second.credentials }
        : testAccount,
    );
  },
  taskStatusPage: async (
    { teamsPage, statusTask, taskData, page },
    use,
    testInfo,
  ) => {
    void teamsPage;
    const ui = new TaskStatusPage(page);
    await ui.view.openDetail(
      taskData.teamKey,
      taskData.projectKey,
      statusTask.taskNumber,
    );
    await ui.view.detailName.waitFor({ state: "visible" });
    try {
      await use(ui);
    } finally {
      if (testInfo.status !== testInfo.expectedStatus) {
        // Only public geometry and movement state; no forms, identities or request bodies.
        const geometry = await page.evaluate(() => ({
          columns: [...document.querySelectorAll("[data-board-status]")].map(
            (e) => ({
              status: e.getAttribute("data-board-status"),
              rect: JSON.stringify(e.getBoundingClientRect()),
              drop: e.getAttribute("data-drop-state"),
            }),
          ),
          transforms: [
            ...document.querySelectorAll('[style*="translate"]'),
          ].map((e) => e.getAttribute("style")),
          live: [...document.querySelectorAll('[role="status"]')].map(
            (e) => e.textContent,
          ),
        }));
        await testInfo.attach("task-board-geometry", {
          body: JSON.stringify(geometry),
          contentType: "application/json",
        });
      }
    }
  },
});
export { expect } from "@playwright/test";
