import { test as base, uiTest as uiBase } from "./projectCreationFixtures";
import { TasksClient } from "../api/TasksClient";
import { TaskData } from "../data/TaskData";
import { TaskCreationPage } from "../pages/TaskCreationPage";
import {
  assertMembers,
  assertMembersAdded,
} from "../assertions/membershipAssertions";
import type { TeamMembersClient } from "../api/TeamMembersClient";
import type { Project } from "../models/projects/Project";

interface TaskFixtures {
  tasks: TasksClient;
  taskProject: Project;
  taskData: TaskData;
}
async function addTaskMembers(
  members: TeamMembersClient,
  teamKey: string,
  ids: string[],
): Promise<void> {
  const current = await assertMembers(
    await members.list(teamKey, { size: 100 }),
  );
  const missing = ids.filter(
    (id) => !current.content.some((member) => member.id === id),
  );
  if (!missing.length) return;
  const added = await assertMembersAdded(
    await members.add(teamKey, {
      members: missing.map((userId) => ({ userId, role: "MEMBER" })),
    }),
  );
  if (added.failed.length || added.success.length !== missing.length)
    throw new Error("Task assignment member setup failed.");
}
export const test = base.extend<TaskFixtures>({
  tasks: async ({ teamActors }, use) => {
    const actor = teamActors.ADMIN;
    await use(new TasksClient(actor.request).withToken(actor.identity.token));
  },
  taskProject: async (
    { projectData, projectTeam, members, memberActors },
    use,
  ) => {
    await addTaskMembers(members, projectTeam.key, [
      memberActors.first.identity.user.userId,
      memberActors.second.identity.user.userId,
    ]);
    await use(await projectData.createProject());
  },
  taskData: async ({ taskProject, projectTeam, tasks, memberActors }, use) => {
    const data = new TaskData(
      projectTeam.key,
      taskProject.key,
      tasks,
      memberActors.first.identity.user.userId,
    );
    try {
      await use(data);
    } finally {
      await data.cleanup();
    }
  },
});
export const uiTest = uiBase.extend<
  TaskFixtures & { taskPage: TaskCreationPage }
>({
  tasks: async ({ browserAdmin }, use) => {
    await use(
      new TasksClient(browserAdmin.request).withToken(
        browserAdmin.identity.token,
      ),
    );
  },
  taskProject: async (
    { projectData, projectTeam, members, memberActors },
    use,
  ) => {
    await addTaskMembers(members, projectTeam.key, [
      memberActors.first.identity.user.userId,
      memberActors.second.identity.user.userId,
    ]);
    await use(await projectData.createProject());
  },
  taskData: async ({ taskProject, projectTeam, tasks, memberActors }, use) => {
    const data = new TaskData(
      projectTeam.key,
      taskProject.key,
      tasks,
      memberActors.first.identity.user.userId,
    );
    try {
      await use(data);
    } finally {
      await data.cleanup();
    }
  },
  taskPage: async ({ teamsPage, taskData, page }, use) => {
    void teamsPage;
    const ui = new TaskCreationPage(page);
    await ui.open(taskData.teamKey, taskData.projectKey);
    await ui.listTab.waitFor({ state: "visible" });
    await use(ui);
  },
});
export { expect } from "@playwright/test";
