import { randomUUID } from "node:crypto";
import { test, expect } from "../../../src/fixtures/ownershipFixtures";
import { TeamsClient } from "../../../src/api/TeamsClient";
import { TeamMembersClient } from "../../../src/api/TeamMembersClient";
import {
  assertTeam,
  assertTeamError,
} from "../../../src/assertions/teamAssertions";
import {
  assertMember,
  assertMembers,
  assertMembersAdded,
} from "../../../src/assertions/membershipAssertions";
import { assertRegisterResponse } from "../../../src/assertions/apiAssertions";
const path = (key: string, id: string) =>
  "/api/teams/" + key + "/transfer/" + id;

test.describe("API team ownership", () => {
  for (const successor of ["first", "second"] as const)
    test(
      "owner hands off to a current " +
        (successor === "first" ? "MEMBER" : "ADMIN") +
        " and old permissions end @smoke",
      async ({ ownershipTeam: team, teams, members, memberActors }) => {
        const actor = memberActors[successor],
          id = actor.identity.user.userId;
        const changed = await assertMember(
          await teams.transferOwnership(team.key, id),
        );
        expect(changed).toMatchObject({
          id,
          teamRole: "OWNER",
          globalRole: "USER",
        });
        const current = await assertTeam(await teams.getTeam(team.key));
        expect(current.owner.userId).toBe(id);
        expect(current.createdBy).toEqual(team.createdBy);
        const directory = await assertMembers(await members.list(team.key));
        expect(
          directory.content
            .filter((member) => member.teamRole === "OWNER")
            .map((member) => member.id),
        ).toEqual([id]);
        expect(
          directory.content.find((member) => member.id === team.owner.userId)
            ?.teamRole,
        ).toBe("ADMIN");
        await assertTeamError(
          await teams.update(team.key, { description: "Former-owner write" }),
          403,
          "FORBIDDEN",
          "/api/teams/" + team.key,
        );
        expect(
          (
            await assertTeam(
              await actor.teams.update(team.key, {
                description: "New owner write",
              }),
            )
          ).description,
        ).toBe("New owner write");
        expect((await actor.teams.getMyRole(team.key)).status()).toBe(200);
      },
    );
  test("super-admin recovery works without membership and still leaves exactly one owner", async ({
    ownershipTeam: team,
    teamActors,
    memberActors,
    members,
  }) => {
    for (const actor of [memberActors.first, memberActors.second]) {
      expect(
        (
          await assertMember(
            await teamActors.SUPER_ADMIN.client.transferOwnership(
              team.key,
              actor.identity.user.userId,
            ),
          )
        ).teamRole,
      ).toBe("OWNER");
      const directory = await assertMembers(await members.list(team.key));
      expect(
        directory.content
          .filter((m) => m.teamRole === "OWNER")
          .map((m) => m.id),
      ).toEqual([actor.identity.user.userId]);
    }
  });
  test("the existing owner cannot transfer ownership to themselves", async ({
    ownershipTeam: team,
    teams,
  }) => {
    await assertTeamError(
      await teams.transferOwnership(team.key, team.owner.userId),
      409,
      "CONFLICT",
      path(team.key, team.owner.userId),
    );
    expect((await assertTeam(await teams.getTeam(team.key))).owner).toEqual(
      team.owner,
    );
  });
  test("members, team admins, and nonmembers cannot transfer ownership", async ({
    ownershipTeam: team,
    teams,
    memberActors,
  }) => {
    for (const actor of Object.values(memberActors)) {
      const id = memberActors.first.identity.user.userId;
      await assertTeamError(
        await actor.teams.transferOwnership(team.key, id),
        403,
        "FORBIDDEN",
        path(team.key, id),
      );
    }
    expect((await assertTeam(await teams.getTeam(team.key))).owner).toEqual(
      team.owner,
    );
  });
  test("global ADMIN observation does not grant ownership recovery", async ({
    ownershipTeam: team,
    teamData,
    teamActors,
    memberActors,
    teams,
  }) => {
    void team;
    const other = await teamData.createTeam(
        teamData.payload(),
        teamActors.SUPER_ADMIN.client,
      ),
      id = memberActors.first.identity.user.userId;
    const owner = new TeamMembersClient(
      teamActors.SUPER_ADMIN.request,
    ).withToken(teamActors.SUPER_ADMIN.identity.token);
    expect(
      (
        await assertMembersAdded(
          await owner.add(other.key, { members: [{ userId: id }] }),
        )
      ).failed,
    ).toEqual([]);
    await assertTeamError(
      await teams.transferOwnership(other.key, id),
      403,
      "FORBIDDEN",
      path(other.key, id),
    );
    expect(
      (await assertTeam(await teamActors.SUPER_ADMIN.client.getTeam(other.key)))
        .owner.userId,
    ).toBe(teamActors.SUPER_ADMIN.identity.user.userId);
  });
  test("unknown users and nonmembers are rejected without changing the owner", async ({
    ownershipTeam: team,
    teams,
    memberActors,
  }) => {
    const missing = randomUUID(),
      outsider = memberActors.manager.identity.user.userId;
    await assertTeamError(
      await teams.transferOwnership(team.key, missing),
      404,
      "NOT_FOUND",
      path(team.key, missing),
    );
    await assertTeamError(
      await teams.transferOwnership(team.key, outsider),
      403,
      "FORBIDDEN",
      path(team.key, outsider),
    );
    expect((await assertTeam(await teams.getTeam(team.key))).owner).toEqual(
      team.owner,
    );
  });
  test("unauthenticated ownership changes are rejected", async ({
    ownershipTeam: team,
    teams,
    memberActors,
    request,
  }) => {
    const id = memberActors.first.identity.user.userId;
    await assertTeamError(
      await new TeamsClient(request).transferOwnership(team.key, id),
      401,
      "UNAUTHORIZED",
      path(team.key, id),
    );
    expect((await assertTeam(await teams.getTeam(team.key))).owner).toEqual(
      team.owner,
    );
  });
  test("archived teams and unknown teams reject ownership changes", async ({
    ownershipTeam: team,
    teams,
    memberActors,
  }) => {
    const id = memberActors.first.identity.user.userId,
      missing = "MISSING" + randomUUID().replaceAll("-", "");
    await assertTeamError(
      await teams.transferOwnership(missing, id),
      404,
      "NOT_FOUND",
      path(missing, id),
    );
    expect((await teams.archive(team.key)).status()).toBe(204);
    await assertTeamError(
      await teams.transferOwnership(team.key, id),
      404,
      "NOT_FOUND",
      path(team.key, id),
    );
  });
  test("archived accounts cannot become the owner", async ({
    ownershipTeam: team,
    teams,
    members,
    registrationClient,
    registrationData,
    registrationAdmin,
  }) => {
    const user = await assertRegisterResponse(
      await registrationClient.register(registrationData.create()),
    );
    expect(
      (
        await assertMembersAdded(
          await members.add(team.key, {
            members: [{ userId: user.user.userId }],
          }),
        )
      ).failed,
    ).toEqual([]);
    expect(
      (await registrationAdmin.archiveUser(user.user.userId)).status(),
    ).toBe(200);
    await assertTeamError(
      await teams.transferOwnership(team.key, user.user.userId),
      409,
      "CONFLICT",
      path(team.key, user.user.userId),
    );
    expect((await assertTeam(await teams.getTeam(team.key))).owner).toEqual(
      team.owner,
    );
  });
});
