import { test as base, uiTest as uiBase } from "./membershipFixtures";
import { ProjectsClient } from "../api/ProjectsClient";
import { ProjectData } from "../data/ProjectData";
import { ProjectCreationPage } from "../pages/ProjectCreationPage";
import type { Team } from "../models/teams/Team";
import { accountForRole } from "../config/testAccounts";
import { UserRole } from "../models/auth/UserRole";
interface ProjectFixtures {
  projects: ProjectsClient;
  projectTeam: Team;
  projectData: ProjectData;
  projectPage: ProjectCreationPage;
}

export const test = base.extend<ProjectFixtures>({
  projects: async ({ teamActors }, use) => {
    const actor = teamActors.ADMIN;
    await use(
      new ProjectsClient(actor.request).withToken(actor.identity.token),
    );
  },
  projectTeam: async ({ membershipTeam }, use) => {
    await use(membershipTeam);
  },
  projectData: async ({ projectTeam, projects }, use) => {
    const data = new ProjectData(projectTeam.key, projects);
    try {
      await use(data);
    } finally {
      await data.cleanup();
    }
  },
  projectPage: async ({ page }, use) => {
    await use(new ProjectCreationPage(page));
  },
});

export const uiTest = uiBase.extend<
  ProjectFixtures & { superAdminViewer: boolean }
>({
  superAdminViewer: [false, { option: true }],
  testAccount: async ({ testAccount, superAdminViewer }, use) => {
    await use(
      superAdminViewer ? accountForRole(UserRole.SUPER_ADMIN) : testAccount,
    );
  },
  projects: async ({ browserAdmin }, use) => {
    await use(
      new ProjectsClient(browserAdmin.request).withToken(
        browserAdmin.identity.token,
      ),
    );
  },
  projectTeam: async ({ membershipTeam }, use) => {
    await use(membershipTeam);
  },
  projectData: async ({ projectTeam, projects }, use) => {
    const data = new ProjectData(projectTeam.key, projects);
    try {
      await use(data);
    } finally {
      await data.cleanup();
    }
  },
  projectPage: async ({ teamsPage, projectTeam, projectData, page }, use) => {
    void teamsPage;
    void projectData;
    const projects = new ProjectCreationPage(page);
    await projects.open(projectTeam.key);
    await projects.heading.waitFor({ state: "visible" });
    await use(projects);
  },
});

export { expect } from "@playwright/test";
