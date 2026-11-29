import { test as base } from "./ownershipFixtures";
import { ProjectsClient } from "../api/ProjectsClient";
import { ProjectData } from "../data/ProjectData";
import { assertMember } from "../assertions/membershipAssertions";
import type { UserRole } from "../models/auth/UserRole";

interface OwnerWorkspace {
  teamKey: string;
  ownerId: string;
  globalRole: UserRole;
  projects: ProjectsClient;
  data: ProjectData;
}

export const test = base.extend<{ ownerWorkspace: OwnerWorkspace }>({
  ownerWorkspace: async ({ ownershipTeam, teams, memberActors }, use) => {
    const actor = memberActors.first;
    const ownerId = actor.identity.user.userId;
    const membership = await assertMember(
      await teams.transferOwnership(ownershipTeam.key, ownerId),
    );
    if (membership.id !== ownerId || membership.teamRole !== "OWNER")
      throw new Error("Regular-user project owner setup failed.");
    // ownershipTeam tracks the current test-owned identity for parent-team teardown.
    const projects = new ProjectsClient(actor.request).withToken(
      actor.identity.token,
    );
    const data = new ProjectData(ownershipTeam.key, projects);
    try {
      await use({
        teamKey: ownershipTeam.key,
        ownerId,
        globalRole: actor.identity.user.role,
        projects,
        data,
      });
    } finally {
      await data.cleanup();
    }
  },
});

export { expect } from "@playwright/test";
