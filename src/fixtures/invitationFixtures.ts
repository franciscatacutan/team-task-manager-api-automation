import { test as base, uiTest as uiBase } from "./membershipFixtures";
import { TeamInvitationsClient } from "../api/TeamInvitationsClient";
import { InvitationData } from "../data/InvitationData";
import { TeamInvitationsPage } from "../pages/TeamInvitationsPage";
interface InvitationFixtures {
  invitations: TeamInvitationsClient;
  invitationData: InvitationData;
  invitationPage: TeamInvitationsPage;
}
export const test = base.extend<InvitationFixtures>({
  invitations: async ({ teamActors }, use) => {
    const a = teamActors.ADMIN;
    await use(new TeamInvitationsClient(a.request).withToken(a.identity.token));
  },
  invitationData: async (
    { membershipTeam, invitations, teams, registrationData },
    use,
  ) => {
    const data = new InvitationData(
      membershipTeam.key,
      invitations,
      teams,
      registrationData,
    );
    try {
      await use(data);
    } finally {
      await data.cleanup();
    }
  },
  invitationPage: async ({ page }, use) => {
    await use(new TeamInvitationsPage(page));
  },
});
export const uiTest = uiBase.extend<InvitationFixtures>({
  invitations: async ({ browserAdmin }, use) => {
    await use(
      new TeamInvitationsClient(browserAdmin.request).withToken(
        browserAdmin.identity.token,
      ),
    );
  },
  invitationData: async (
    { membershipTeam, invitations, teams, registrationData },
    use,
  ) => {
    const data = new InvitationData(
      membershipTeam.key,
      invitations,
      teams,
      registrationData,
    );
    try {
      await use(data);
    } finally {
      await data.cleanup();
    }
  },
  invitationPage: async ({ membersPage, invitationData, page }, use) => {
    void membersPage;
    void invitationData;
    await use(new TeamInvitationsPage(page));
  },
});
export { expect } from "@playwright/test";
