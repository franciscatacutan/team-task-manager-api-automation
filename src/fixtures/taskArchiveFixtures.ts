import { test as base, uiTest as uiBase } from "./taskStatusFixtures";
import { TaskArchivePage } from "../pages/TaskArchivePage";

export const test = base;
export const uiTest = uiBase.extend<{ taskArchivePage: TaskArchivePage }>({
  taskArchivePage: async ({ teamsPage, statusTask, taskData, page }, use) => {
    void teamsPage;
    const ui = new TaskArchivePage(page);
    await ui.view.openDetail(
      taskData.teamKey,
      taskData.projectKey,
      statusTask.taskNumber,
    );
    await ui.view.detailName.waitFor({ state: "visible" });
    await use(ui);
  },
});
export { expect } from "@playwright/test";
