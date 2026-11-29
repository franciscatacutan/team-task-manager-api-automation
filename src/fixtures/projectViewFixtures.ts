import type { TestFixture } from "@playwright/test";
import { test as base, uiTest as uiBase } from "./projectCreationFixtures";
import type { Project } from "../models/projects/Project";
import { ProjectViewPage } from "../pages/ProjectViewPage";
import { ProjectsClient } from "../api/ProjectsClient";
import { ProjectData } from "../data/ProjectData";
import type { Team } from "../models/teams/Team";

interface ViewFixtures {
  viewSeedCount: number;
  viewCatalog: Project[];
}

const viewCatalog: TestFixture<
  Project[],
  { projectData: ProjectData; viewSeedCount: number }
> = async ({ projectData, viewSeedCount }, use) => {
  const projects: Project[] = [];
  for (let index = 0; index < viewSeedCount; index++) {
    const label =
      ["Alpha", "Beta", "Gamma"][index] ??
      "Project " + String(index + 1).padStart(2, "0");
    projects.push(
      await projectData.createProject({
        name: projectData.name(label),
        description:
          index === 1
            ? "Distinctive nebula description"
            : "Disposable project catalog",
      }),
    );
  }
  await use(projects);
};

export const test = base.extend<
  ViewFixtures & { foreignProject: { team: Team; project: Project } }
>({
  foreignProject: async ({ teamData, teamActors }, use) => {
    const actor = teamActors.SUPER_ADMIN;
    const team = await teamData.createTeam(teamData.payload(), actor.client);
    const data = new ProjectData(
      team.key,
      new ProjectsClient(actor.request).withToken(actor.identity.token),
    );
    try {
      await use({ team, project: await data.createProject() });
    } finally {
      await data.cleanup();
    }
  },
  viewSeedCount: [3, { option: true }],
  viewCatalog,
});

export const uiTest = uiBase.extend<
  ViewFixtures & { viewPage: ProjectViewPage }
>({
  viewSeedCount: [3, { option: true }],
  viewCatalog,
  viewPage: async (
    { teamsPage, projectTeam, projectData, viewCatalog, page },
    use,
  ) => {
    void teamsPage;
    void projectData;
    void viewCatalog;
    const projects = new ProjectViewPage(page);
    await projects.open(projectTeam.key);
    await projects.heading.waitFor({ state: "visible" });
    await use(projects);
  },
});

export { expect } from "@playwright/test";
