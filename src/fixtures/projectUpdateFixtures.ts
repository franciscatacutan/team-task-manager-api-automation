import { test as base } from "./projectViewFixtures";
import { uiTest as uiBase } from "./projectCreationFixtures";
import type { Project } from "../models/projects/Project";
import { assertProject } from "../assertions/projectAssertions";
import { ProjectUpdatePage } from "../pages/ProjectUpdatePage";

interface UpdateFixtures {
  editableProject: Project;
}

export const test = base.extend<UpdateFixtures>({
  editableProject: async ({ projectData, projects }, use) => {
    const created = await projectData.createProject();
    await use(
      await assertProject(
        await projects.getProject(projectData.teamKey, created.key),
      ),
    );
  },
});

export const uiTest = uiBase.extend<
  UpdateFixtures & { updatePage: ProjectUpdatePage }
>({
  editableProject: async ({ projectData }, use) => {
    await use(await projectData.createProject());
  },
  updatePage: async (
    { teamsPage, editableProject, projectTeam, page },
    use,
  ) => {
    void teamsPage;
    const project = new ProjectUpdatePage(page);
    await project.open(projectTeam.key, editableProject.key);
    await project.name.waitFor({ state: "visible" });
    await use(project);
  },
});

export { expect } from "@playwright/test";
