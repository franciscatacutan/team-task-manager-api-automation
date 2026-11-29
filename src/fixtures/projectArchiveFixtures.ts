import { test as base, uiTest as uiBase } from "./projectUpdateFixtures";
import { ProjectArchivePage } from "../pages/ProjectArchivePage";

export const test = base;
export const uiTest = uiBase.extend<{ archivePage: ProjectArchivePage }>({
  archivePage: async ({ updatePage, page }, use) => {
    void updatePage;
    await use(new ProjectArchivePage(page));
  },
});

export { expect } from "@playwright/test";
