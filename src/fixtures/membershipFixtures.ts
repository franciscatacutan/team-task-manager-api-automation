import type {
  APIRequestContext,
  PlaywrightWorkerArgs,
  WorkerFixture,
} from "@playwright/test";
import type { UsersClient } from "../api/UsersClient";
import { AuthClient } from "../api/AuthClient";
import { TeamMembersClient } from "../api/TeamMembersClient";
import { TeamsClient } from "../api/TeamsClient";
import { assertRegisterResponse } from "../assertions/apiAssertions";
import { assertMembersAdded } from "../assertions/membershipAssertions";
import { env } from "../config/env";
import { RegistrationData } from "../data/RegistrationData";
import type { AuthResponse } from "../models/auth/AuthResponse";
import type { LoginRequest } from "../models/auth/LoginRequest";
import type { Team } from "../models/teams/Team";
import { UserRole } from "../models/auth/UserRole";
import { TeamMembersPage } from "../pages/TeamMembersPage";
import { TeamsPage } from "../pages/TeamsPage";
import { test as teamTest, uiTest as teamUiTest } from "./teamFixtures";

type Persona = "first" | "second" | "manager";
interface MembershipActor {
  request: APIRequestContext;
  identity: AuthResponse;
  credentials: LoginRequest;
  teams: TeamsClient;
  members: TeamMembersClient;
}
interface MembershipWorkers {
  memberActors: Record<Persona, MembershipActor>;
}
interface MembershipFixtures {
  members: TeamMembersClient;
  membershipTeam: Team;
  membersPage: TeamMembersPage;
  membershipViewer: "owner" | "member" | "manager";
}

async function cleanupMembershipActors(
  data: RegistrationData,
  contexts: APIRequestContext[],
): Promise<void> {
  const failures: Error[] = [];
  try {
    await data.cleanup();
  } catch (error) {
    failures.push(
      error instanceof Error
        ? error
        : new Error("Membership account cleanup failed."),
    );
  }
  for (const request of contexts) {
    try {
      await request.dispose();
    } catch (error) {
      failures.push(
        error instanceof Error
          ? error
          : new Error("Membership context disposal failed."),
      );
    }
  }
  if (failures.length)
    throw new AggregateError(failures, "Membership actor cleanup failed.");
}

const memberActors: WorkerFixture<
  MembershipWorkers["memberActors"],
  Pick<PlaywrightWorkerArgs, "playwright"> & { registrationAdmin: UsersClient }
> = async ({ playwright, registrationAdmin }, use) => {
  const data = new RegistrationData(registrationAdmin);
  const contexts: APIRequestContext[] = [];
  const actors: Partial<Record<Persona, MembershipActor>> = {};
  try {
    for (const [persona, firstName] of [
      ["first", "MemberOne"],
      ["second", "MemberTwo"],
      ["manager", "TeamManager"],
    ] as const) {
      const request = await playwright.request.newContext({
        baseURL: env.apiBaseUrl,
      });
      contexts.push(request);
      const payload = { ...data.create(), firstName, lastName: "Automation" };
      const identity = await assertRegisterResponse(
        await new AuthClient(request).register(payload),
      );
      actors[persona] = {
        request,
        identity,
        credentials: { email: payload.email, password: payload.password },
        teams: new TeamsClient(request).withToken(identity.token),
        members: new TeamMembersClient(request).withToken(identity.token),
      };
    }
    if (!actors.first || !actors.second || !actors.manager)
      throw new Error("Membership actor provisioning incomplete.");
    await use({
      first: actors.first,
      second: actors.second,
      manager: actors.manager,
    });
  } finally {
    await cleanupMembershipActors(data, contexts);
  }
};

// Reuse identical worker provisioning in API/UI; UI's team owner remains its disposable ADMIN.
const fixtures: { memberActors: [typeof memberActors, { scope: "worker" }] } = {
  memberActors: [memberActors, { scope: "worker" as const }],
};
export const test = teamTest.extend<MembershipFixtures, MembershipWorkers>({
  ...fixtures,
  membershipViewer: ["owner", { option: true }],
  members: async ({ teamActors }, use) => {
    const actor = teamActors.ADMIN;
    await use(
      new TeamMembersClient(actor.request).withToken(actor.identity.token),
    );
  },
  membershipTeam: async ({ teamData }, use) => {
    await use(await teamData.createTeam());
  },
  membersPage: async ({ page }, use) => {
    await use(new TeamMembersPage(page));
  },
});
export const uiTest = teamUiTest.extend<MembershipFixtures, MembershipWorkers>({
  ...fixtures,
  membershipViewer: ["owner", { option: true }],
  members: async ({ browserAdmin }, use) => {
    await use(
      new TeamMembersClient(browserAdmin.request).withToken(
        browserAdmin.identity.token,
      ),
    );
  },
  membershipTeam: async (
    { teamData, members, memberActors, membershipViewer },
    use,
  ) => {
    const team = await teamData.createTeam();
    if (membershipViewer !== "owner") {
      const actor =
        membershipViewer === "manager"
          ? memberActors.manager
          : memberActors.first;
      const result = await assertMembersAdded(
        await members.add(team.key, {
          members: [
            {
              userId: actor.identity.user.userId,
              role: membershipViewer === "manager" ? "ADMIN" : "MEMBER",
            },
          ],
        }),
      );
      if (result.failed.length || result.success.length !== 1)
        throw new Error("Could not set up the UI membership viewer.");
    }
    await use(team);
  },
  testAccount: async (
    { browserAdmin, memberActors, membershipViewer },
    use,
  ) => {
    const credentials =
      membershipViewer === "owner"
        ? browserAdmin.credentials
        : (membershipViewer === "manager"
            ? memberActors.manager
            : memberActors.first
          ).credentials;
    await use({
      role: membershipViewer === "owner" ? UserRole.ADMIN : UserRole.USER,
      credentials,
    });
  },
  membersPage: async (
    { loginPage, testAccount, page, membershipTeam },
    use,
  ) => {
    await loginPage.open();
    await loginPage.login(testAccount.credentials);
    // Wait for the completed login before navigating, so the pending auth response is not aborted.
    await new TeamsPage(page).heading.waitFor({ state: "visible" });
    const members = new TeamMembersPage(page);
    await members.open(membershipTeam.key);
    await members.heading.waitFor({ state: "visible" });
    await use(members);
  },
});
export { expect } from "@playwright/test";
