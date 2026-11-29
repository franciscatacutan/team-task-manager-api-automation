import { expect } from "@playwright/test";
import {
  assertMembers,
  assertMembersAdded,
} from "../assertions/membershipAssertions";
import type { TeamMembersClient } from "../api/TeamMembersClient";
import type { TeamMember } from "../models/teams/TeamMembership";
import { accountForRole } from "../config/testAccounts";
import { UserRole } from "../models/auth/UserRole";
import {
  test as membershipTest,
  uiTest as membershipUiTest,
} from "./membershipFixtures";

interface RoleFixtures {
  roleTarget: TeamMember;
}
interface RoleUiFixtures extends RoleFixtures {
  superAdminViewer: boolean;
}

async function prepareRoleTarget(
  members: TeamMembersClient,
  teamKey: string,
  userId: string,
  email: string,
): Promise<TeamMember> {
  const page = await assertMembers(
    await members.list(teamKey, { search: email }),
  );
  expect(
    page.totalElements,
    "Role target must have at most one membership",
  ).toBeLessThanOrEqual(1);
  const existing = page.content.find((entry) => entry.id === userId);
  if (existing) {
    expect(existing.teamRole).toBe("MEMBER");
    return existing;
  }
  const added = await assertMembersAdded(
    await members.add(teamKey, { members: [{ userId, role: "MEMBER" }] }),
  );
  expect(added.failed).toEqual([]);
  expect(added.success).toHaveLength(1);
  const target = added.success[0];
  if (!target || target.id !== userId)
    throw new Error("Role target setup returned an unexpected member.");
  return target;
}

export const test = membershipTest.extend<RoleFixtures>({
  roleTarget: async ({ members, memberActors, membershipTeam }, use) => {
    const actor = memberActors.first;
    await use(
      await prepareRoleTarget(
        members,
        membershipTeam.key,
        actor.identity.user.userId,
        actor.identity.user.email,
      ),
    );
  },
});
export const uiTest = membershipUiTest.extend<RoleUiFixtures>({
  superAdminViewer: [false, { option: true }],
  roleTarget: async ({ members, memberActors, membershipTeam }, use) => {
    const actor = memberActors.first;
    await use(
      await prepareRoleTarget(
        members,
        membershipTeam.key,
        actor.identity.user.userId,
        actor.identity.user.email,
      ),
    );
  },
  testAccount: async ({ testAccount, superAdminViewer }, use) => {
    await use(
      superAdminViewer ? accountForRole(UserRole.SUPER_ADMIN) : testAccount,
    );
  },
  membersPage: async ({ membersPage, roleTarget, page }, use) => {
    void roleTarget;
    // The existing member-viewer setup may already include the target; other viewers add it here.
    await page.reload();
    await membersPage.heading.waitFor({ state: "visible" });
    await use(membersPage);
  },
});
export { expect } from "@playwright/test";
