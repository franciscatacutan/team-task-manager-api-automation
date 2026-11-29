import type { TestFixture, Response } from "@playwright/test";
import { test as base, uiTest as uiBase } from "./taskCreationFixtures";
import { TasksClient } from "../api/TasksClient";
import { ProjectsClient } from "../api/ProjectsClient";
import { ProjectData } from "../data/ProjectData";
import { TaskData } from "../data/TaskData";
import { TaskViewPage } from "../pages/TaskViewPage";
import { assertTask } from "../assertions/taskAssertions";
import type { Task, TaskPriority, TaskStatus } from "../models/tasks/Task";

interface ViewFixtures {
  taskSeedCount: number;
  taskOtherUserId: string;
  taskCatalog: Task[];
}
const taskCatalog: TestFixture<
  Task[],
  {
    taskSeedCount: number;
    taskOtherUserId: string;
    taskData: TaskData;
    tasks: TasksClient;
  }
> = async ({ taskSeedCount, taskOtherUserId, taskData: data, tasks }, use) => {
  const catalog: Task[] = [];
  const futureYear = new Date().getUTCFullYear() + 2;
  const priorities: TaskPriority[] = ["LOW", "HIGH", "MEDIUM", "CRITICAL"];
  const statuses: TaskStatus[] = ["TODO", "IN_PROGRESS", "DONE", "ON_HOLD"];
  for (let index = 0; index < taskSeedCount; index++) {
    const label =
      ["Alpha", "Beta", "Gamma", "Delta"][index] ??
      "Task " + String(index + 1).padStart(2, "0");
    const overdue = index === 1 || index === 2;
    let task = await data.createTask({
      ...data.payload(),
      name: data.name(label),
      description:
        index === 1 ? "Distinctive nebula description" : "Task catalog entry",
      priority: priorities[index] ?? "LOW",
      assigneeId:
        index === 1 || index === 3 ? taskOtherUserId : data.assigneeId,
      supportId:
        index === 1 ? data.assigneeId : index === 2 ? taskOtherUserId : null,
      plannedStartDate: overdue ? "2000-01-01" : futureYear + "-06-10",
      plannedDueDate: overdue ? "2000-01-02" : futureYear + "-06-15",
    });
    const status = statuses[index] ?? "TODO";
    if (status !== "TODO")
      task = await assertTask(
        await tasks.changeStatus(
          data.teamKey,
          data.projectKey,
          task.taskNumber,
          status,
        ),
      );
    catalog.push(task);
  }
  await use(catalog);
};
export const test = base.extend<
  ViewFixtures & {
    foreignTask: { teamKey: string; projectKey: string; task: Task };
  }
>({
  taskSeedCount: [4, { option: true }],
  taskOtherUserId: async ({ memberActors }, use) => {
    await use(memberActors.second.identity.user.userId);
  },
  taskCatalog,
  foreignTask: async ({ teamData, teamActors }, use) => {
    const actor = teamActors.SUPER_ADMIN;
    const team = await teamData.createTeam(teamData.payload(), actor.client);
    const projects = new ProjectData(
      team.key,
      new ProjectsClient(actor.request).withToken(actor.identity.token),
    );
    try {
      const project = await projects.createProject();
      const data = new TaskData(
        team.key,
        project.key,
        new TasksClient(actor.request).withToken(actor.identity.token),
        actor.identity.user.userId,
      );
      try {
        await use({
          teamKey: team.key,
          projectKey: project.key,
          task: await data.createTask(),
        });
      } finally {
        await data.cleanup();
      }
    } finally {
      await projects.cleanup();
    }
  },
});
export const uiTest = uiBase.extend<
  ViewFixtures & { taskViewPage: TaskViewPage }
>({
  taskSeedCount: [4, { option: true }],
  taskOtherUserId: async ({ memberActors }, use) => {
    await use(memberActors.second.identity.user.userId);
  },
  taskCatalog,
  taskViewPage: async (
    { teamsPage, taskData, taskCatalog, page },
    use,
    testInfo,
  ) => {
    void teamsPage;
    void taskCatalog;
    // Record only public request paths and status codes, never headers, bodies or query values.
    const reads: Array<{ path: string; status: number }> = [];
    const observe = (response: Response) => {
      const path = new URL(response.url()).pathname;
      if (path.startsWith("/api/") && reads.length < 200)
        reads.push({ path, status: response.status() });
    };
    page.on("response", observe);
    try {
      const ui = new TaskViewPage(page);
      await ui.open(taskData.teamKey, taskData.projectKey);
      await ui.list.waitFor({ state: "visible" });
      await use(ui);
    } finally {
      page.off("response", observe);
      if (testInfo.status !== testInfo.expectedStatus)
        await testInfo.attach("task-read-statuses", {
          body: JSON.stringify({
            location: new URL(page.url()).pathname,
            reads,
          }),
          contentType: "application/json",
        });
    }
  },
});
export { expect } from "@playwright/test";
