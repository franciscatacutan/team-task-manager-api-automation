import { randomUUID } from "node:crypto";
import { test, expect } from "../../../src/fixtures/membershipFixtures";
import { TeamMembersClient } from "../../../src/api/TeamMembersClient";
import {
  assertMembers,
  assertMembersAdded,
  assertMembersRemoved,
  assertAvailableUsers,
} from "../../../src/assertions/membershipAssertions";
import {
  assertTeam,
  assertTeamError,
} from "../../../src/assertions/teamAssertions";
import { assertRegisterResponse } from "../../../src/assertions/apiAssertions";
import type {
  AddMembersPayload,
  RemoveMembersPayload,
} from "../../../src/models/teams/TeamMembership";

const path = (key: string, suffix = "members") =>
  "/api/teams/" + key + "/" + suffix;
test.describe("API team membership", () => {
  test("owner adds multiple members with omitted/null default roles and persistent membership @smoke", async ({
    membershipTeam: team,
    members,
    memberActors,
    teamOwnerId,
  }) => {
    const result = await assertMembersAdded(
      await members.add(team.key, {
        members: [
          { userId: memberActors.first.identity.user.userId },
          { userId: memberActors.second.identity.user.userId, role: null },
        ],
      }),
    );
    expect(result.failed).toEqual([]);
    expect(result.success.map((member) => member.id)).toEqual([
      memberActors.first.identity.user.userId,
      memberActors.second.identity.user.userId,
    ]);
    for (const member of result.success)
      expect(member).toMatchObject({
        teamRole: "MEMBER",
        globalRole: "USER",
        addedBy: { userId: teamOwnerId },
      });
    const listed = await assertMembers(await members.list(team.key));
    expect(listed.totalElements).toBe(3);
    expect(
      listed.content
        .filter((member) => member.teamRole === "OWNER")
        .map((member) => member.id),
    ).toEqual([teamOwnerId]);
    expect((await memberActors.first.teams.getMyRole(team.key)).status()).toBe(
      200,
    );
    expect(
      (await assertTeam(await memberActors.first.teams.getTeam(team.key))).key,
    ).toBe(team.key);
  });

  test("owner can add a team admin without changing the account's global USER role", async ({
    membershipTeam: team,
    members,
    memberActors,
  }) => {
    const actor = memberActors.manager;
    const result = await assertMembersAdded(
      await members.add(team.key, {
        members: [{ userId: actor.identity.user.userId, role: "ADMIN" }],
      }),
    );
    expect(result.failed).toEqual([]);
    expect(result.success[0]).toMatchObject({
      id: actor.identity.user.userId,
      teamRole: "ADMIN",
      globalRole: "USER",
    });
    const me = await actor.teams.getMyRole(team.key);
    expect(me.status()).toBe(200);
    expect(await me.json()).toEqual({
      userId: actor.identity.user.userId,
      role: "ADMIN",
    });
  });

  test("adding an existing member returns a failed entry without creating duplicates", async ({
    membershipTeam: team,
    members,
    memberActors,
  }) => {
    const userId = memberActors.first.identity.user.userId;
    expect(
      (
        await assertMembersAdded(
          await members.add(team.key, { members: [{ userId }] }),
        )
      ).failed,
    ).toEqual([]);
    const duplicate = await assertMembersAdded(
      await members.add(team.key, { members: [{ userId }] }),
    );
    expect(duplicate.success).toEqual([]);
    expect(duplicate.failed).toMatchObject([{ userId, code: "CONFLICT" }]);
    expect(
      (await assertMembers(await members.list(team.key))).totalElements,
    ).toBe(2);
  });

  test("mixed add batches commit valid entries and report unknown users and forbidden OWNER assignment", async ({
    membershipTeam: team,
    members,
    memberActors,
  }) => {
    const missing = randomUUID(),
      first = memberActors.first.identity.user.userId,
      second = memberActors.second.identity.user.userId;
    const result = await assertMembersAdded(
      await members.add(team.key, {
        members: [
          { userId: missing },
          { userId: first },
          { userId: second, role: "OWNER" },
        ],
      }),
    );
    expect(result.success.map((member) => member.id)).toEqual([first]);
    expect(result.failed).toMatchObject([
      { userId: missing, code: "NOT_FOUND" },
      { userId: second, code: "CONFLICT" },
    ]);
    expect(
      (await assertMembers(await members.list(team.key))).content.some(
        (member) => member.id === second,
      ),
    ).toBe(false);
  });

  test("duplicate IDs reject the entire add request before making changes", async ({
    membershipTeam: team,
    members,
    memberActors,
  }) => {
    const userId = memberActors.first.identity.user.userId;
    await assertTeamError(
      await members.add(team.key, {
        members: [{ userId }, { userId, role: "ADMIN" }],
      }),
      400,
      "BAD_REQUEST",
      path(team.key),
    );
    expect(
      (await assertMembers(await members.list(team.key))).totalElements,
    ).toBe(1);
  });

  const badAdds: Array<{
    name: string;
    payload: AddMembersPayload;
    code: string;
  }> = [
    { name: "missing members", payload: {}, code: "VALIDATION_ERROR" },
    {
      name: "null members",
      payload: { members: null },
      code: "VALIDATION_ERROR",
    },
    {
      name: "empty members",
      payload: { members: [] },
      code: "VALIDATION_ERROR",
    },
    {
      name: "null entry",
      payload: { members: [null] },
      code: "VALIDATION_ERROR",
    },
    {
      name: "missing user ID",
      payload: { members: [{}] },
      code: "VALIDATION_ERROR",
    },
    {
      name: "null user ID",
      payload: { members: [{ userId: null }] },
      code: "VALIDATION_ERROR",
    },
    {
      name: "malformed user UUID",
      payload: { members: [{ userId: "not-a-uuid" }] },
      code: "INVALID_REQUEST",
    },
    {
      name: "unknown team role",
      payload: { members: [{ userId: randomUUID(), role: "GLOBAL_ADMIN" }] },
      code: "INVALID_REQUEST",
    },
  ];
  for (const scenario of badAdds)
    test(
      "rejects add payload with " + scenario.name,
      async ({ membershipTeam: team, members }) => {
        await assertTeamError(
          await members.add(team.key, scenario.payload),
          400,
          scenario.code,
          path(team.key),
        );
        expect(
          (await assertMembers(await members.list(team.key))).totalElements,
        ).toBe(1);
      },
    );

  test("owner removes multiple members and their existing sessions immediately lose workspace access @smoke", async ({
    membershipTeam: team,
    members,
    memberActors,
    teamOwnerId,
  }) => {
    const ids = [
      memberActors.first.identity.user.userId,
      memberActors.second.identity.user.userId,
    ];
    expect(
      (
        await assertMembersAdded(
          await members.add(team.key, {
            members: ids.map((userId) => ({ userId })),
          }),
        )
      ).failed,
    ).toEqual([]);
    expect((await memberActors.first.teams.getTeam(team.key)).status()).toBe(
      200,
    );
    const result = await assertMembersRemoved(
      await members.remove(team.key, { userIds: ids }),
    );
    expect(result).toEqual({ success: ids, failed: [] });
    expect(
      (await assertMembers(await members.list(team.key))).content.map(
        (member) => member.id,
      ),
    ).toEqual([teamOwnerId]);
    for (const actor of [memberActors.first, memberActors.second]) {
      await assertTeamError(
        await actor.teams.getTeam(team.key),
        404,
        "NOT_FOUND",
        "/api/teams/" + team.key,
      );
      await assertTeamError(
        await actor.members.list(team.key),
        404,
        "NOT_FOUND",
        path(team.key),
      );
      await assertTeamError(
        await actor.teams.getMyRole(team.key),
        403,
        "FORBIDDEN",
        path(team.key, "me"),
      );
    }
  });

  test("mixed removal preserves the owner and commits successful removals", async ({
    membershipTeam: team,
    members,
    memberActors,
    teamOwnerId,
  }) => {
    const first = memberActors.first.identity.user.userId,
      second = memberActors.second.identity.user.userId,
      missing = randomUUID();
    expect(
      (
        await assertMembersAdded(
          await members.add(team.key, {
            members: [{ userId: first }, { userId: second }],
          }),
        )
      ).failed,
    ).toEqual([]);
    const result = await assertMembersRemoved(
      await members.remove(team.key, {
        userIds: [first, teamOwnerId, missing, second],
      }),
    );
    expect(result.success).toEqual([first, second]);
    expect(result.failed).toMatchObject([
      { userId: teamOwnerId, code: "CONFLICT" },
      { userId: missing, code: "FORBIDDEN" },
    ]);
    expect(
      (await assertMembers(await members.list(team.key))).content.map(
        (member) => member.id,
      ),
    ).toEqual([teamOwnerId]);
  });

  test("removing an absent member returns a per-entry failure", async ({
    membershipTeam: team,
    members,
    memberActors,
  }) => {
    const userId = memberActors.first.identity.user.userId;
    const result = await assertMembersRemoved(
      await members.remove(team.key, { userIds: [userId] }),
    );
    expect(result.success).toEqual([]);
    expect(result.failed).toMatchObject([{ userId, code: "FORBIDDEN" }]);
    expect(
      (await assertMembers(await members.list(team.key))).totalElements,
    ).toBe(1);
  });

  test("duplicate IDs reject the entire removal request before changing membership", async ({
    membershipTeam: team,
    members,
    memberActors,
  }) => {
    const userId = memberActors.first.identity.user.userId;
    expect(
      (
        await assertMembersAdded(
          await members.add(team.key, { members: [{ userId }] }),
        )
      ).failed,
    ).toEqual([]);
    await assertTeamError(
      await members.remove(team.key, { userIds: [userId, userId] }),
      400,
      "BAD_REQUEST",
      path(team.key),
    );
    expect(
      (await assertMembers(await members.list(team.key))).totalElements,
    ).toBe(2);
  });

  const badRemoves: Array<{
    name: string;
    payload: RemoveMembersPayload;
    code: string;
  }> = [
    { name: "missing IDs", payload: {}, code: "VALIDATION_ERROR" },
    { name: "null IDs", payload: { userIds: null }, code: "VALIDATION_ERROR" },
    { name: "empty IDs", payload: { userIds: [] }, code: "VALIDATION_ERROR" },
    { name: "null ID", payload: { userIds: [null] }, code: "VALIDATION_ERROR" },
    {
      name: "malformed UUID",
      payload: { userIds: ["not-a-uuid"] },
      code: "INVALID_REQUEST",
    },
  ];
  for (const scenario of badRemoves)
    test(
      "rejects removal payload with " + scenario.name,
      async ({ membershipTeam: team, members }) => {
        await assertTeamError(
          await members.remove(team.key, scenario.payload),
          400,
          scenario.code,
          path(team.key),
        );
        expect(
          (await assertMembers(await members.list(team.key))).totalElements,
        ).toBe(1);
      },
    );

  test("team admins can manage regular members while global roles stay private", async ({
    membershipTeam: team,
    members,
    memberActors,
  }) => {
    const manager = memberActors.manager,
      userId = memberActors.first.identity.user.userId;
    expect(
      (
        await assertMembersAdded(
          await members.add(team.key, {
            members: [{ userId: manager.identity.user.userId, role: "ADMIN" }],
          }),
        )
      ).failed,
    ).toEqual([]);
    const added = await assertMembersAdded(
      await manager.members.add(team.key, { members: [{ userId }] }),
    );
    expect(added.failed).toEqual([]);
    expect(added.success[0]).toMatchObject({ id: userId, teamRole: "MEMBER" });
    expect(added.success[0]?.globalRole).toBeUndefined();
    const visible = await assertMembers(await manager.members.list(team.key));
    for (const entry of visible.content)
      expect(entry.globalRole).toBe(
        entry.id === manager.identity.user.userId ? "USER" : undefined,
      );
    expect(
      await assertMembersRemoved(
        await manager.members.remove(team.key, { userIds: [userId] }),
      ),
    ).toEqual({ success: [userId], failed: [] });
  });

  test("team admins cannot assign ADMIN, remove another ADMIN, remove themselves, or remove the owner", async ({
    membershipTeam: team,
    members,
    memberActors,
    teamOwnerId,
  }) => {
    const manager = memberActors.manager,
      peer = memberActors.second.identity.user.userId;
    expect(
      (
        await assertMembersAdded(
          await members.add(team.key, {
            members: [
              { userId: manager.identity.user.userId, role: "ADMIN" },
              { userId: peer, role: "ADMIN" },
            ],
          }),
        )
      ).failed,
    ).toEqual([]);
    const added = await assertMembersAdded(
      await manager.members.add(team.key, {
        members: [
          { userId: memberActors.first.identity.user.userId, role: "ADMIN" },
        ],
      }),
    );
    expect(added.success).toEqual([]);
    expect(added.failed).toMatchObject([
      { userId: memberActors.first.identity.user.userId, code: "FORBIDDEN" },
    ]);
    const removed = await assertMembersRemoved(
      await manager.members.remove(team.key, {
        userIds: [peer, manager.identity.user.userId, teamOwnerId],
      }),
    );
    expect(removed.success).toEqual([]);
    expect(removed.failed).toMatchObject([
      { userId: peer, code: "FORBIDDEN" },
      { userId: manager.identity.user.userId, code: "FORBIDDEN" },
      { userId: teamOwnerId, code: "CONFLICT" },
    ]);
    expect(
      (await assertMembers(await members.list(team.key))).totalElements,
    ).toBe(3);
  });

  test("regular members may read the directory but cannot add, remove, or enumerate available users", async ({
    membershipTeam: team,
    members,
    memberActors,
  }) => {
    const actor = memberActors.first,
      userId = memberActors.second.identity.user.userId;
    expect(
      (
        await assertMembersAdded(
          await members.add(team.key, {
            members: [{ userId: actor.identity.user.userId }],
          }),
        )
      ).failed,
    ).toEqual([]);
    expect(
      (await assertMembers(await actor.members.list(team.key))).totalElements,
    ).toBe(2);
    await assertTeamError(
      await actor.members.add(team.key, { members: [{ userId }] }),
      403,
      "FORBIDDEN",
      path(team.key),
    );
    await assertTeamError(
      await actor.members.remove(team.key, {
        userIds: [actor.identity.user.userId],
      }),
      403,
      "FORBIDDEN",
      path(team.key),
    );
    await assertTeamError(
      await actor.members.available(team.key),
      403,
      "FORBIDDEN",
      path(team.key, "available-users"),
    );
    expect(
      (await assertMembers(await members.list(team.key))).totalElements,
    ).toBe(2);
  });

  test("nonmember USER and global observer access do not grant membership writes", async ({
    membershipTeam: team,
    memberActors,
    teamActors,
    members,
  }) => {
    const userId = memberActors.first.identity.user.userId;
    for (const role of ["USER", "SUPER_ADMIN"] as const) {
      const actor = teamActors[role],
        client = new TeamMembersClient(actor.request).withToken(
          actor.identity.token,
        );
      await assertTeamError(
        await client.add(team.key, { members: [{ userId }] }),
        403,
        "FORBIDDEN",
        path(team.key),
      );
      await assertTeamError(
        await client.remove(team.key, { userIds: [userId] }),
        403,
        "FORBIDDEN",
        path(team.key),
      );
      if (role === "USER")
        await assertTeamError(
          await client.list(team.key),
          404,
          "NOT_FOUND",
          path(team.key),
        );
      else
        expect(
          (await assertMembers(await client.list(team.key))).totalElements,
        ).toBe(1);
    }
    expect(
      (await assertMembers(await members.list(team.key))).totalElements,
    ).toBe(1);
  });

  test("unauthenticated member reads and writes fail", async ({
    membershipTeam: team,
    request,
    memberActors,
    members,
  }) => {
    const guest = new TeamMembersClient(request),
      userId = memberActors.first.identity.user.userId;
    for (const [response, expectedPath] of [
      [await guest.list(team.key), path(team.key)],
      [await guest.available(team.key), path(team.key, "available-users")],
      [await guest.add(team.key, { members: [{ userId }] }), path(team.key)],
      [await guest.remove(team.key, { userIds: [userId] }), path(team.key)],
    ] as const)
      await assertTeamError(response, 401, "UNAUTHORIZED", expectedPath);
    expect(
      (await assertMembers(await members.list(team.key))).totalElements,
    ).toBe(1);
  });

  test("available-user search excludes current members and restores removed candidates", async ({
    membershipTeam: team,
    members,
    memberActors,
    teamOwnerId,
  }) => {
    const actor = memberActors.first,
      userId = actor.identity.user.userId;
    expect(
      (
        await assertAvailableUsers(
          await members.available(team.key, {
            search: actor.identity.user.email.toUpperCase(),
          }),
        )
      ).content.map((user) => user.id),
    ).toEqual([userId]);
    const ownerSearch = await assertAvailableUsers(
      await members.available(team.key, { search: team.owner.email }),
    );
    expect(ownerSearch.content.some((user) => user.id === teamOwnerId)).toBe(
      false,
    );
    expect(
      (
        await assertMembersAdded(
          await members.add(team.key, { members: [{ userId }] }),
        )
      ).failed,
    ).toEqual([]);
    expect(
      (
        await assertAvailableUsers(
          await members.available(team.key, {
            search: actor.identity.user.email,
          }),
        )
      ).totalElements,
    ).toBe(0);
    expect(
      (
        await assertMembersRemoved(
          await members.remove(team.key, { userIds: [userId] }),
        )
      ).failed,
    ).toEqual([]);
    expect(
      (
        await assertAvailableUsers(
          await members.available(team.key, {
            search: actor.identity.user.email,
          }),
        )
      ).content.map((user) => user.id),
    ).toEqual([userId]);
  });

  test("directory search, role filtering, sorting, and pagination retain exact membership totals", async ({
    membershipTeam: team,
    members,
    memberActors,
  }) => {
    const actors = [memberActors.first, memberActors.second];
    expect(
      (
        await assertMembersAdded(
          await members.add(team.key, {
            members: actors.map((actor) => ({
              userId: actor.identity.user.userId,
            })),
          }),
        )
      ).failed,
    ).toEqual([]);
    const query = { roles: "MEMBER", sort: "user.email,asc", size: 1 };
    const first = await assertMembers(
      await members.list(team.key, { ...query, page: 0 }),
    );
    const second = await assertMembers(
      await members.list(team.key, { ...query, page: 1 }),
    );
    expect(first).toMatchObject({
      page: 0,
      size: 1,
      totalElements: 2,
      totalPages: 2,
      first: true,
      last: false,
    });
    expect(second).toMatchObject({
      page: 1,
      totalElements: 2,
      first: false,
      last: true,
    });
    expect(
      [...first.content, ...second.content].map((member) => member.email),
    ).toEqual(actors.map((actor) => actor.identity.user.email).sort());
    expect(
      (
        await assertMembers(
          await members.list(team.key, {
            search: memberActors.first.identity.user.email.toUpperCase(),
          }),
        )
      ).content.map((member) => member.id),
    ).toEqual([memberActors.first.identity.user.userId]);
    expect(
      (await assertMembers(await members.list(team.key, { roles: "ADMIN" })))
        .totalElements,
    ).toBe(0);
    await assertTeamError(
      await members.list(team.key, { sort: "notAField,asc" }),
      400,
      "BAD_REQUEST",
      path(team.key),
    );
  });

  test("archived accounts cannot be newly added and are excluded from available users", async ({
    membershipTeam: team,
    members,
    registrationData,
    registrationClient,
    registrationAdmin,
  }) => {
    const payload = registrationData.create();
    const account = await assertRegisterResponse(
      await registrationClient.register(payload),
    );
    expect(
      (await registrationAdmin.archiveUser(account.user.userId)).status(),
    ).toBe(200);
    const result = await assertMembersAdded(
      await members.add(team.key, {
        members: [{ userId: account.user.userId }],
      }),
    );
    expect(result.success).toEqual([]);
    expect(result.failed).toMatchObject([
      { userId: account.user.userId, code: "CONFLICT" },
    ]);
    expect(
      (
        await assertAvailableUsers(
          await members.available(team.key, { search: account.user.email }),
        )
      ).totalElements,
    ).toBe(0);
    expect(
      (await assertMembers(await members.list(team.key))).totalElements,
    ).toBe(1);
  });

  test("archived teams retain authorized directory reads but reject membership changes", async ({
    membershipTeam: team,
    members,
    memberActors,
    teams,
  }) => {
    const first = memberActors.first,
      manager = memberActors.manager;
    expect(
      (
        await assertMembersAdded(
          await members.add(team.key, {
            members: [
              { userId: first.identity.user.userId },
              { userId: manager.identity.user.userId, role: "ADMIN" },
            ],
          }),
        )
      ).failed,
    ).toEqual([]);
    expect((await teams.archive(team.key)).status()).toBe(204);
    expect(
      (await assertMembers(await members.list(team.key))).totalElements,
    ).toBe(3);
    expect(
      (await assertMembers(await manager.members.list(team.key))).totalElements,
    ).toBe(3);
    await assertTeamError(
      await first.members.list(team.key),
      404,
      "NOT_FOUND",
      path(team.key),
    );
    await assertTeamError(
      await members.add(team.key, {
        members: [{ userId: memberActors.second.identity.user.userId }],
      }),
      404,
      "NOT_FOUND",
      path(team.key),
    );
    await assertTeamError(
      await members.remove(team.key, { userIds: [first.identity.user.userId] }),
      404,
      "NOT_FOUND",
      path(team.key),
    );
    await assertTeamError(
      await members.available(team.key),
      404,
      "NOT_FOUND",
      path(team.key, "available-users"),
    );
  });
});
