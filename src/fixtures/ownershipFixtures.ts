import type { TeamMembersClient } from "../api/TeamMembersClient";
import { accountForRole } from "../config/testAccounts";
import { UserRole } from "../models/auth/UserRole";
import { test as base, uiTest as uiBase } from "./membershipFixtures";
import {
  assertMembers,
  assertMembersAdded,
} from "../assertions/membershipAssertions";
import { assertTeam } from "../assertions/teamAssertions";
import type { Team } from "../models/teams/Team";
import type { TeamsClient } from "../api/TeamsClient";
import type { TeamData } from "../data/TeamData";
import { OwnershipPage } from "../pages/OwnershipPage";

interface OwnershipFixtures {
  ownershipTeam: Team;
  ownershipPage: OwnershipPage;
}
async function prepare(
  members: TeamMembersClient,
  key: string,
  first: string,
  second: string,
) {
  const existing = await assertMembers(await members.list(key));
  const missing = [
    { userId: first, role: "MEMBER" },
    { userId: second, role: "ADMIN" },
  ].filter(
    (item) => !existing.content.some((member) => member.id === item.userId),
  );
  if (missing.length) {
    const added = await assertMembersAdded(
      await members.add(key, { members: missing }),
    );
    if (added.failed.length || added.success.length !== missing.length)
      throw new Error("Ownership candidates could not be prepared.");
  }
}
async function preserveCleanup(
  team: Team,
  teams: TeamsClient,
  data: TeamData,
  candidates: Array<{
    identity: { user: { userId: string } };
    teams: TeamsClient;
  }>,
) {
  const current = await assertTeam(await teams.getTeam(team.key));
  if (current.owner.userId === team.owner.userId) return;
  const owner = candidates.find(
    (actor) => actor.identity.user.userId === current.owner.userId,
  );
  if (!owner)
    throw new Error(
      "Ownership moved outside the test's registered cleanup identities.",
    );
  data.useCleanupClient(team.key, owner.teams);
}
export const test = base.extend<OwnershipFixtures>({
  ownershipTeam: async (
    { membershipTeam: team, members, memberActors, teams, teamData },
    use,
  ) => {
    await prepare(
      members,
      team.key,
      memberActors.first.identity.user.userId,
      memberActors.second.identity.user.userId,
    );
    try {
      await use(team);
    } finally {
      await preserveCleanup(team, teams, teamData, Object.values(memberActors));
    }
  },
  ownershipPage: async ({ page }, use) => {
    await use(new OwnershipPage(page));
  },
});
export const uiTest = uiBase.extend<
  OwnershipFixtures & { superAdminViewer: boolean }
>({
  superAdminViewer: [false, { option: true }],
  testAccount: async ({ testAccount, superAdminViewer }, use) => {
    await use(
      superAdminViewer ? accountForRole(UserRole.SUPER_ADMIN) : testAccount,
    );
  },
  ownershipTeam: async (
    { membershipTeam: team, members, memberActors, teams, teamData },
    use,
  ) => {
    await prepare(
      members,
      team.key,
      memberActors.first.identity.user.userId,
      memberActors.second.identity.user.userId,
    );
    try {
      await use(team);
    } finally {
      await preserveCleanup(team, teams, teamData, Object.values(memberActors));
    }
  },
  ownershipPage: async ({ membersPage, ownershipTeam, page }, use) => {
    void ownershipTeam;
    await page.reload();
    await membersPage.heading.waitFor({ state: "visible" });
    await use(new OwnershipPage(page));
  },
});
export { expect } from "@playwright/test";
