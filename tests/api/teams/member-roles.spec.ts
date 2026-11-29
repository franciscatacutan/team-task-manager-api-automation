import { UserRole } from "../../../src/models/auth/UserRole";
import { randomUUID } from "node:crypto";
import { test, expect } from "../../../src/fixtures/memberRoleFixtures";
import { TeamMembersClient } from "../../../src/api/TeamMembersClient";
import {
  assertAuthResponse,
  assertRegisterResponse,
} from "../../../src/assertions/apiAssertions";
import {
  assertMembers,
  assertMembersAdded,
  assertMembersRemoved,
  assertMember,
} from "../../../src/assertions/membershipAssertions";
import {
  assertTeam,
  assertTeamError,
} from "../../../src/assertions/teamAssertions";
import type { ChangeMemberRolePayload } from "../../../src/models/teams/TeamMembership";

const rolePath = (key: string, id: string) =>
  "/api/teams/" + key + "/members/" + id + "/role";
test.describe("API team member roles", () => {
  test("owner promotion and demotion change existing-session permissions immediately @smoke", async ({
    membershipTeam: team,
    roleTarget,
    members,
    memberActors,
    teams,
  }) => {
    const actor = memberActors.first,
      otherId = memberActors.second.identity.user.userId;
    await assertTeamError(
      await actor.members.add(team.key, { members: [{ userId: otherId }] }),
      403,
      "FORBIDDEN",
      "/api/teams/" + team.key + "/members",
    );
    const promoted = await assertMember(
      await members.changeRole(team.key, roleTarget.id, { role: "ADMIN" }),
    );
    expect(promoted).toMatchObject({
      id: roleTarget.id,
      email: roleTarget.email,
      teamRole: "ADMIN",
      globalRole: "USER",
      addedBy: roleTarget.addedBy,
    });
    expect(Date.parse(promoted.joinedAt)).toBe(Date.parse(roleTarget.joinedAt));
    const mine = await actor.teams.getMyRole(team.key);
    expect(mine.status()).toBe(200);
    expect(await mine.json()).toEqual({ userId: roleTarget.id, role: "ADMIN" });
    expect(
      (
        await assertMembersAdded(
          await actor.members.add(team.key, { members: [{ userId: otherId }] }),
        )
      ).failed,
    ).toEqual([]);
    expect(
      (
        await assertMembersRemoved(
          await actor.members.remove(team.key, { userIds: [otherId] }),
        )
      ).failed,
    ).toEqual([]);
    const demoted = await assertMember(
      await members.changeRole(team.key, roleTarget.id, { role: "MEMBER" }),
    );
    expect(demoted).toMatchObject({
      id: roleTarget.id,
      teamRole: "MEMBER",
      globalRole: "USER",
    });
    await assertTeamError(
      await actor.members.add(team.key, { members: [{ userId: otherId }] }),
      403,
      "FORBIDDEN",
      "/api/teams/" + team.key + "/members",
    );
    expect(
      (await assertMembers(await members.list(team.key))).content.find(
        (entry) => entry.id === roleTarget.id,
      )?.teamRole,
    ).toBe("MEMBER");
    expect((await assertTeam(await teams.getTeam(team.key))).owner).toEqual(
      team.owner,
    );
  });

  test("setting the existing role succeeds without changing membership identity", async ({
    membershipTeam: team,
    roleTarget,
    members,
  }) => {
    const same = await assertMember(
      await members.changeRole(team.key, roleTarget.id, { role: "MEMBER" }),
    );
    expect(same).toMatchObject({
      id: roleTarget.id,
      firstName: roleTarget.firstName,
      lastName: roleTarget.lastName,
      email: roleTarget.email,
      teamRole: "MEMBER",
      addedBy: roleTarget.addedBy,
    });
    expect(Date.parse(same.joinedAt)).toBe(Date.parse(roleTarget.joinedAt));
    expect(
      (await assertMembers(await members.list(team.key))).totalElements,
    ).toBe(2);
  });

  test("a nonmember SUPER_ADMIN can recover roles but gains no ordinary membership-management rights", async ({
    membershipTeam: team,
    roleTarget,
    members,
    teamActors,
    memberActors,
  }) => {
    const actor = teamActors.SUPER_ADMIN,
      observer = new TeamMembersClient(actor.request).withToken(
        actor.identity.token,
      );
    expect(
      (
        await assertMember(
          await observer.changeRole(team.key, roleTarget.id, { role: "ADMIN" }),
        )
      ).teamRole,
    ).toBe("ADMIN");
    expect(
      (
        await assertMember(
          await observer.changeRole(team.key, roleTarget.id, {
            role: "MEMBER",
          }),
        )
      ).teamRole,
    ).toBe("MEMBER");
    await assertTeamError(
      await observer.add(team.key, {
        members: [{ userId: memberActors.second.identity.user.userId }],
      }),
      403,
      "FORBIDDEN",
      "/api/teams/" + team.key + "/members",
    );
    expect(
      (await assertMembers(await members.list(team.key))).content.find(
        (entry) => entry.id === roleTarget.id,
      )?.teamRole,
    ).toBe("MEMBER");
  });

  for (const role of ["MEMBER", "ADMIN", "OWNER"] as const) {
    test(
      "the owner role is protected from direct changes to " + role,
      async ({ membershipTeam: team, members, teams }) => {
        await assertTeamError(
          await members.changeRole(team.key, team.owner.userId, { role }),
          409,
          "CONFLICT",
          rolePath(team.key, team.owner.userId),
        );
        expect((await assertTeam(await teams.getTeam(team.key))).owner).toEqual(
          team.owner,
        );
        expect(
          (await assertMembers(await members.list(team.key))).content.find(
            (entry) => entry.id === team.owner.userId,
          )?.teamRole,
        ).toBe("OWNER");
      },
    );
  }

  test("assigning OWNER through role change is rejected without transferring ownership", async ({
    membershipTeam: team,
    roleTarget,
    members,
    teams,
  }) => {
    await assertTeamError(
      await members.changeRole(team.key, roleTarget.id, { role: "OWNER" }),
      409,
      "CONFLICT",
      rolePath(team.key, roleTarget.id),
    );
    expect(
      (await assertMembers(await members.list(team.key))).content.find(
        (entry) => entry.id === roleTarget.id,
      )?.teamRole,
    ).toBe("MEMBER");
    expect((await assertTeam(await teams.getTeam(team.key))).owner).toEqual(
      team.owner,
    );
  });

  test("team admins cannot promote, demote peers, or change their own role", async ({
    membershipTeam: team,
    roleTarget,
    members,
    memberActors,
  }) => {
    const manager = memberActors.manager,
      peer = memberActors.second;
    expect(
      (
        await assertMembersAdded(
          await members.add(team.key, {
            members: [
              { userId: manager.identity.user.userId, role: "ADMIN" },
              { userId: peer.identity.user.userId, role: "ADMIN" },
            ],
          }),
        )
      ).failed,
    ).toEqual([]);
    for (const [id, role] of [
      [roleTarget.id, "ADMIN"],
      [peer.identity.user.userId, "MEMBER"],
      [manager.identity.user.userId, "MEMBER"],
    ] as const)
      await assertTeamError(
        await manager.members.changeRole(team.key, id, { role }),
        403,
        "FORBIDDEN",
        rolePath(team.key, id),
      );
    const current = await assertMembers(await members.list(team.key));
    expect(
      current.content.find((entry) => entry.id === roleTarget.id)?.teamRole,
    ).toBe("MEMBER");
    expect(
      current.content.find((entry) => entry.id === peer.identity.user.userId)
        ?.teamRole,
    ).toBe("ADMIN");
  });

  test("regular members cannot change themselves or another member", async ({
    membershipTeam: team,
    roleTarget,
    members,
    memberActors,
  }) => {
    const actor = memberActors.first;
    for (const id of [roleTarget.id, team.owner.userId])
      await assertTeamError(
        await actor.members.changeRole(team.key, id, { role: "ADMIN" }),
        403,
        "FORBIDDEN",
        rolePath(team.key, id),
      );
    expect(
      (await assertMembers(await members.list(team.key))).content.find(
        (entry) => entry.id === roleTarget.id,
      )?.teamRole,
    ).toBe("MEMBER");
  });

  test("nonmember USER and global ADMIN cannot change the team's member roles", async ({
    membershipTeam: team,
    roleTarget,
    members,
    memberActors,
    teamData,
    teamActors,
  }) => {
    await assertTeamError(
      await memberActors.manager.members.changeRole(team.key, roleTarget.id, {
        role: "ADMIN",
      }),
      403,
      "FORBIDDEN",
      rolePath(team.key, roleTarget.id),
    );
    const superActor = teamActors.SUPER_ADMIN;
    const otherTeam = await teamData.createTeam(
      teamData.payload(),
      superActor.client,
    );
    const otherOwner = new TeamMembersClient(superActor.request).withToken(
      superActor.identity.token,
    );
    expect(
      (
        await assertMembersAdded(
          await otherOwner.add(otherTeam.key, {
            members: [{ userId: roleTarget.id }],
          }),
        )
      ).failed,
    ).toEqual([]);
    await assertTeamError(
      await members.changeRole(otherTeam.key, roleTarget.id, { role: "ADMIN" }),
      403,
      "FORBIDDEN",
      rolePath(otherTeam.key, roleTarget.id),
    );
    expect(
      (await assertMembers(await otherOwner.list(otherTeam.key))).content.find(
        (entry) => entry.id === roleTarget.id,
      )?.teamRole,
    ).toBe("MEMBER");
  });

  test("an unauthenticated request cannot change a role", async ({
    membershipTeam: team,
    roleTarget,
    members,
    request,
  }) => {
    await assertTeamError(
      await new TeamMembersClient(request).changeRole(team.key, roleTarget.id, {
        role: "ADMIN",
      }),
      401,
      "UNAUTHORIZED",
      rolePath(team.key, roleTarget.id),
    );
    expect(
      (await assertMembers(await members.list(team.key))).content.find(
        (entry) => entry.id === roleTarget.id,
      )?.teamRole,
    ).toBe("MEMBER");
  });

  const invalid: Array<{
    name: string;
    payload: ChangeMemberRolePayload;
    code: string;
  }> = [
    { name: "missing role", payload: {}, code: "VALIDATION_ERROR" },
    { name: "null role", payload: { role: null }, code: "VALIDATION_ERROR" },
    { name: "empty role", payload: { role: "" }, code: "INVALID_REQUEST" },
    {
      name: "unknown role",
      payload: { role: "SUPER_ADMIN" },
      code: "INVALID_REQUEST",
    },
  ];
  for (const scenario of invalid)
    test(
      "rejects " + scenario.name + " without changing the member",
      async ({ membershipTeam: team, roleTarget, members }) => {
        await assertTeamError(
          await members.changeRole(team.key, roleTarget.id, scenario.payload),
          400,
          scenario.code,
          rolePath(team.key, roleTarget.id),
        );
        expect(
          (await assertMembers(await members.list(team.key))).content.find(
            (entry) => entry.id === roleTarget.id,
          )?.teamRole,
        ).toBe("MEMBER");
      },
    );

  test("normalizes lowercase and mixed-case role values", async ({
    membershipTeam: team,
    roleTarget,
    members,
  }) => {
    for (const [input, role] of [
      ["admin", "ADMIN"],
      ["mEmBeR", "MEMBER"],
    ] as const) {
      expect(
        (
          await assertMember(
            await members.changeRole(team.key, roleTarget.id, { role: input }),
          )
        ).teamRole,
      ).toBe(role);
      expect(
        (await assertMembers(await members.list(team.key))).content.find(
          (entry) => entry.id === roleTarget.id,
        )?.teamRole,
      ).toBe(role);
    }
  });

  test("unknown accounts and existing nonmembers receive precise errors", async ({
    membershipTeam: team,
    roleTarget,
    members,
    memberActors,
  }) => {
    const missing = randomUUID(),
      nonmember = memberActors.second.identity.user.userId;
    await assertTeamError(
      await members.changeRole(team.key, missing, { role: "ADMIN" }),
      404,
      "NOT_FOUND",
      rolePath(team.key, missing),
    );
    await assertTeamError(
      await members.changeRole(team.key, nonmember, { role: "ADMIN" }),
      403,
      "FORBIDDEN",
      rolePath(team.key, nonmember),
    );
    expect(
      (await assertMembers(await members.list(team.key))).content.find(
        (entry) => entry.id === roleTarget.id,
      )?.teamRole,
    ).toBe("MEMBER");
  });

  test("unknown teams and archived teams reject role changes", async ({
    membershipTeam: team,
    roleTarget,
    members,
    teams,
  }) => {
    const missing = "MISSING" + randomUUID().replaceAll("-", "").toUpperCase();
    await assertTeamError(
      await members.changeRole(missing, roleTarget.id, { role: "ADMIN" }),
      404,
      "NOT_FOUND",
      rolePath(missing, roleTarget.id),
    );
    expect((await teams.archive(team.key)).status()).toBe(204);
    await assertTeamError(
      await members.changeRole(team.key, roleTarget.id, { role: "ADMIN" }),
      404,
      "NOT_FOUND",
      rolePath(team.key, roleTarget.id),
    );
    expect(
      (await assertMembers(await members.list(team.key))).content.find(
        (entry) => entry.id === roleTarget.id,
      )?.teamRole,
    ).toBe("MEMBER");
  });

  test("archived member accounts cannot have their team role changed", async ({
    membershipTeam: team,
    members,
    registrationData,
    registrationClient,
    registrationAdmin,
  }) => {
    const account = await assertRegisterResponse(
      await registrationClient.register(registrationData.create()),
    );
    expect(
      (
        await assertMembersAdded(
          await members.add(team.key, {
            members: [{ userId: account.user.userId }],
          }),
        )
      ).failed,
    ).toEqual([]);
    expect(
      (await registrationAdmin.archiveUser(account.user.userId)).status(),
    ).toBe(200);
    await assertTeamError(
      await members.changeRole(team.key, account.user.userId, {
        role: "ADMIN",
      }),
      409,
      "CONFLICT",
      rolePath(team.key, account.user.userId),
    );
    expect(
      (await assertMembers(await members.list(team.key))).content.find(
        (entry) => entry.id === account.user.userId,
      )?.teamRole,
    ).toBe("MEMBER");
  });

  test("even an authorized SUPER_ADMIN cannot change their own team role", async ({
    membershipTeam: team,
    members,
    registrationData,
    registrationClient,
    registrationAdmin,
    request,
  }) => {
    // Promote only this test-owned disposable account, never a shared configured identity.
    const initial = await assertRegisterResponse(
      await registrationClient.register(registrationData.create()),
    );
    expect(
      (
        await registrationAdmin.updateUserRole(
          initial.user.userId,
          UserRole.SUPER_ADMIN,
        )
      ).status(),
    ).toBe(204);
    const superSession = await assertAuthResponse(
      await registrationClient.refreshToken(),
    );
    expect(superSession.user.role).toBe("SUPER_ADMIN");
    expect(
      (
        await assertMembersAdded(
          await members.add(team.key, {
            members: [{ userId: initial.user.userId, role: "ADMIN" }],
          }),
        )
      ).failed,
    ).toEqual([]);
    const self = new TeamMembersClient(request).withToken(superSession.token);
    await assertTeamError(
      await self.changeRole(team.key, initial.user.userId, { role: "MEMBER" }),
      409,
      "CONFLICT",
      rolePath(team.key, initial.user.userId),
    );
    expect(
      (await assertMembers(await members.list(team.key))).content.find(
        (entry) => entry.id === initial.user.userId,
      )?.teamRole,
    ).toBe("ADMIN");
  });
});
