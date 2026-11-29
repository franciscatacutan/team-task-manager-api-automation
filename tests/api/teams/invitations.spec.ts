import { randomUUID } from "node:crypto";
import { test, expect } from "../../../src/fixtures/invitationFixtures";
import { TeamInvitationsClient } from "../../../src/api/TeamInvitationsClient";
import {
  assertInvitationRevoked,
  assertPendingInvitations,
} from "../../../src/assertions/invitationAssertions";
import { assertRegisterResponse } from "../../../src/assertions/apiAssertions";
import {
  assertMembers,
  assertMembersAdded,
  assertMember,
} from "../../../src/assertions/membershipAssertions";
import { assertTeamError } from "../../../src/assertions/teamAssertions";
import type { InvitationPayload } from "../../../src/models/teams/TeamInvitation";
const path = (key: string) => "/api/teams/" + key + "/invitations";

test.describe("API team invitations", () => {
  test("owner creates a private expiring link and a normalized pending entry @smoke", async ({
    invitationData: data,
    invitations,
  }) => {
    const candidate = data.candidate(),
      created = await data.issue(candidate.email.toUpperCase());
    const pending = await assertPendingInvitations(
      await invitations.list(data.teamKey),
    );
    expect(pending.totalElements).toBe(1);
    expect(pending.content[0]?.email).toBe(candidate.email);
    expect(
      JSON.stringify(pending).includes(created.token),
      "Pending lists must not disclose the invitation credential",
    ).toBe(false);
    const lifetime = Date.parse(created.expiresAt) - Date.now();
    expect(lifetime).toBeGreaterThan(23 * 3600_000);
    expect(lifetime).toBeLessThan(25 * 3600_000);
  });
  test("invited signup joins the team as MEMBER and a consumed link cannot be reused @smoke", async ({
    invitationData: data,
    invitations,
    registrationClient,
    members,
    teamOwnerId,
  }) => {
    const payload = data.candidate(),
      invite = await data.issue(payload.email);
    const identity = await assertRegisterResponse(
      await registrationClient.register({
        ...payload,
        inviteToken: invite.token,
      }),
    );
    expect(identity.user.role).toBe("USER");
    const directory = await assertMembers(await members.list(data.teamKey));
    expect(
      directory.content.find((m) => m.id === identity.user.userId),
    ).toMatchObject({ teamRole: "MEMBER", addedBy: { userId: teamOwnerId } });
    expect(
      (await assertPendingInvitations(await invitations.list(data.teamKey)))
        .totalElements,
    ).toBe(0);
    await assertTeamError(
      await registrationClient.register({
        ...payload,
        inviteToken: invite.token,
      }),
      400,
      "BAD_REQUEST",
      "/api/auth/register",
    );
    expect(
      (await assertMembers(await members.list(data.teamKey))).totalElements,
    ).toBe(2);
  });
  test("replacement invalidates the older link and only the new link redeems", async ({
    invitationData: data,
    invitations,
    registrationClient,
  }) => {
    const payload = data.candidate(),
      old = await data.issue(payload.email),
      fresh = await data.issue(payload.email.toUpperCase());
    expect(
      old.token !== fresh.token,
      "Replacement must issue a distinct credential",
    ).toBe(true);
    expect(
      (await assertPendingInvitations(await invitations.list(data.teamKey)))
        .totalElements,
    ).toBe(1);
    await assertTeamError(
      await registrationClient.register({ ...payload, inviteToken: old.token }),
      400,
      "BAD_REQUEST",
      "/api/auth/register",
    );
    await assertRegisterResponse(
      await registrationClient.register({
        ...payload,
        inviteToken: fresh.token,
      }),
    );
  });
  test("email mismatch leaves the invitation unconsumed", async ({
    invitationData: data,
    invitations,
    registrationClient,
    members,
  }) => {
    const payload = data.candidate(),
      other = data.candidate(),
      invite = await data.issue(payload.email);
    await assertTeamError(
      await registrationClient.register({
        ...other,
        inviteToken: invite.token,
      }),
      400,
      "BAD_REQUEST",
      "/api/auth/register",
    );
    expect(
      (await assertPendingInvitations(await invitations.list(data.teamKey)))
        .content[0]?.email,
    ).toBe(payload.email);
    expect(
      (await assertMembers(await members.list(data.teamKey))).totalElements,
    ).toBe(1);
  });
  test("revocation is idempotent and prevents signup with the saved link", async ({
    invitationData: data,
    invitations,
    registrationClient,
  }) => {
    const payload = data.candidate(),
      invite = await data.issue(payload.email);
    const id = (
      await assertPendingInvitations(await invitations.list(data.teamKey))
    ).content[0]?.id;
    if (!id) throw new Error("Expected pending invitation ID.");
    await assertInvitationRevoked(await invitations.revoke(data.teamKey, id));
    await assertInvitationRevoked(await invitations.revoke(data.teamKey, id));
    await assertTeamError(
      await registrationClient.register({
        ...payload,
        inviteToken: invite.token,
      }),
      400,
      "BAD_REQUEST",
      "/api/auth/register",
    );
    expect(
      (await assertPendingInvitations(await invitations.list(data.teamKey)))
        .totalElements,
    ).toBe(0);
  });
  test("revocation scoped to another team does not revoke the original invitation", async ({
    invitationData: data,
    invitations,
    teamData,
  }) => {
    await data.issue(data.candidate().email);
    const entry = (
      await assertPendingInvitations(await invitations.list(data.teamKey))
    ).content[0];
    if (!entry) throw new Error("Expected invitation.");
    const other = await teamData.createTeam();
    await assertInvitationRevoked(
      await invitations.revoke(other.key, entry.id),
    );
    expect(
      (
        await assertPendingInvitations(await invitations.list(data.teamKey))
      ).content.map((i) => i.id),
    ).toEqual([entry.id]);
  });
  test("existing accounts must use Add members rather than invitation signup", async ({
    invitationData: data,
    memberActors,
  }) => {
    await assertTeamError(
      await data.create({
        email: memberActors.first.identity.user.email.toUpperCase(),
      }),
      409,
      "CONFLICT",
      path(data.teamKey),
    );
  });
  const invalid: Array<{ name: string; payload: InvitationPayload }> = [
    { name: "missing email", payload: {} },
    { name: "null email", payload: { email: null } },
    { name: "empty email", payload: { email: "" } },
    { name: "blank email", payload: { email: "  " } },
    { name: "malformed email", payload: { email: "not-an-email" } },
    { name: "domain without a dot", payload: { email: "test@localhost" } },
    {
      name: "email over 150 characters",
      payload: { email: "x".repeat(140) + "@example.test" },
    },
  ];
  for (const scenario of invalid)
    test(
      "rejects " + scenario.name,
      async ({ invitationData: data, invitations }) => {
        await assertTeamError(
          await data.create(scenario.payload),
          400,
          "VALIDATION_ERROR",
          path(data.teamKey),
        );
        expect(
          (await assertPendingInvitations(await invitations.list(data.teamKey)))
            .totalElements,
        ).toBe(0);
      },
    );
  test("a manager's invitation becomes unusable when that manager is demoted", async ({
    invitationData: data,
    members,
    memberActors,
    registrationClient,
  }) => {
    const actor = memberActors.manager,
      payload = data.candidate();
    expect(
      (
        await assertMembersAdded(
          await members.add(data.teamKey, {
            members: [{ userId: actor.identity.user.userId, role: "ADMIN" }],
          }),
        )
      ).failed,
    ).toEqual([]);
    const client = new TeamInvitationsClient(actor.request).withToken(
        actor.identity.token,
      ),
      invite = await data.issue(payload.email, client);
    expect(
      (
        await assertMember(
          await members.changeRole(data.teamKey, actor.identity.user.userId, {
            role: "MEMBER",
          }),
        )
      ).teamRole,
    ).toBe("MEMBER");
    await assertTeamError(
      await registrationClient.register({
        ...payload,
        inviteToken: invite.token,
      }),
      400,
      "BAD_REQUEST",
      "/api/auth/register",
    );
  });
  test("an archived inviter cannot sponsor a later redemption", async ({
    invitationData: data,
    members,
    registrationClient,
    registrationAdmin,
    request,
  }) => {
    const inviter = await assertRegisterResponse(
      await registrationClient.register(data.candidate()),
    );
    expect(
      (
        await assertMembersAdded(
          await members.add(data.teamKey, {
            members: [{ userId: inviter.user.userId, role: "ADMIN" }],
          }),
        )
      ).failed,
    ).toEqual([]);
    const payload = data.candidate(),
      client = new TeamInvitationsClient(request).withToken(inviter.token),
      invite = await data.issue(payload.email, client);
    expect(
      (await registrationAdmin.archiveUser(inviter.user.userId)).status(),
    ).toBe(200);
    await assertTeamError(
      await registrationClient.register({
        ...payload,
        inviteToken: invite.token,
      }),
      400,
      "BAD_REQUEST",
      "/api/auth/register",
    );
  });
  test("archived teams cannot create, list, revoke, or redeem invitations", async ({
    invitationData: data,
    invitations,
    teams,
    registrationClient,
  }) => {
    const payload = data.candidate(),
      invite = await data.issue(payload.email);
    const entry = (
      await assertPendingInvitations(await invitations.list(data.teamKey))
    ).content[0];
    if (!entry) throw new Error("Expected invitation.");
    expect((await teams.archive(data.teamKey)).status()).toBe(204);
    await assertTeamError(
      await invitations.list(data.teamKey),
      404,
      "NOT_FOUND",
      path(data.teamKey),
    );
    await assertTeamError(
      await data.create({ email: data.candidate().email }),
      404,
      "NOT_FOUND",
      path(data.teamKey),
    );
    await assertTeamError(
      await invitations.revoke(data.teamKey, entry.id),
      404,
      "NOT_FOUND",
      path(data.teamKey) + "/" + entry.id,
    );
    await assertTeamError(
      await registrationClient.register({
        ...payload,
        inviteToken: invite.token,
      }),
      400,
      "BAD_REQUEST",
      "/api/auth/register",
    );
  });
  test("members, nonmembers, and global observers cannot manage invitations without team management membership", async ({
    invitationData: data,
    members,
    memberActors,
    teamActors,
  }) => {
    expect(
      (
        await assertMembersAdded(
          await members.add(data.teamKey, {
            members: [{ userId: memberActors.first.identity.user.userId }],
          }),
        )
      ).failed,
    ).toEqual([]);
    const actors = [
      memberActors.first,
      memberActors.second,
      {
        request: teamActors.SUPER_ADMIN.request,
        identity: teamActors.SUPER_ADMIN.identity,
      },
    ];
    for (const actor of actors) {
      const client = new TeamInvitationsClient(actor.request).withToken(
          actor.identity.token,
        ),
        id = randomUUID();
      await assertTeamError(
        await data.create({ email: data.candidate().email }, client),
        403,
        "FORBIDDEN",
        path(data.teamKey),
      );
      await assertTeamError(
        await client.list(data.teamKey),
        403,
        "FORBIDDEN",
        path(data.teamKey),
      );
      await assertTeamError(
        await client.revoke(data.teamKey, id),
        403,
        "FORBIDDEN",
        path(data.teamKey) + "/" + id,
      );
    }
  });
  test("unauthenticated invitation management is rejected", async ({
    invitationData: data,
    request,
  }) => {
    const guest = new TeamInvitationsClient(request),
      id = randomUUID();
    await assertTeamError(
      await guest.create(data.teamKey, { email: data.candidate().email }),
      401,
      "UNAUTHORIZED",
      path(data.teamKey),
    );
    await assertTeamError(
      await guest.list(data.teamKey),
      401,
      "UNAUTHORIZED",
      path(data.teamKey),
    );
    await assertTeamError(
      await guest.revoke(data.teamKey, id),
      401,
      "UNAUTHORIZED",
      path(data.teamKey) + "/" + id,
    );
  });
  test("unknown teams return not found", async ({
    invitationData: data,
    invitations,
  }) => {
    const key = "MISSING" + randomUUID().replaceAll("-", ""),
      id = randomUUID();
    await assertTeamError(
      await invitations.create(key, { email: data.candidate().email }),
      404,
      "NOT_FOUND",
      path(key),
    );
    await assertTeamError(
      await invitations.list(key),
      404,
      "NOT_FOUND",
      path(key),
    );
    await assertTeamError(
      await invitations.revoke(key, id),
      404,
      "NOT_FOUND",
      path(key) + "/" + id,
    );
  });
  test("pending invitations have stable pagination without exposing tokens", async ({
    invitationData: data,
    invitations,
  }) => {
    const emails = [];
    for (let i = 0; i < 11; i++) {
      const email = data.candidate().email;
      emails.push(email);
      await data.issue(email);
    }
    const first = await assertPendingInvitations(
        await invitations.list(data.teamKey, 0),
      ),
      second = await assertPendingInvitations(
        await invitations.list(data.teamKey, 1),
      );
    expect(first).toMatchObject({
      page: 0,
      size: 10,
      totalElements: 11,
      totalPages: 2,
      first: true,
      last: false,
    });
    expect(second).toMatchObject({ page: 1, totalElements: 11, last: true });
    expect(
      [...first.content, ...second.content].map((i) => i.email).sort(),
    ).toEqual(emails.sort());
  });
});
