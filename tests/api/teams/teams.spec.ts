import { test, expect } from "../../../src/fixtures/teamFixtures";
import { TeamsClient } from "../../../src/api/TeamsClient";
import {
  assertArchived,
  assertTeam,
  assertTeamError,
  assertTeamPage,
} from "../../../src/assertions/teamAssertions";
import type { TeamPayload } from "../../../src/models/teams/Team";

const collection = "/api/teams";
const path = (key: string) => collection + "/" + key;

test.describe("API team lifecycle", () => {
  test("an administrator creates a team, owns it, and can retrieve it @smoke", async ({
    teamData,
    teams,
    teamActors,
  }) => {
    const payload = teamData.payload();
    const created = await teamData.createTeam(payload);
    expect(created).toMatchObject({
      name: payload.name,
      description: payload.description,
      owner: { userId: teamActors.ADMIN.identity.user.userId },
      createdBy: { userId: teamActors.ADMIN.identity.user.userId },
      deletedBy: null,
      deletedAt: null,
      isDeleted: false,
    });
    const persisted = await assertTeam(
      await teams.getTeam(created.key.toLowerCase()),
    );
    expect(persisted).toMatchObject({
      key: created.key,
      name: created.name,
      description: created.description,
      owner: created.owner,
      createdBy: created.createdBy,
      deletedAt: null,
      deletedBy: null,
      isDeleted: false,
    });
    // Persistence rounds timestamps, and the creation activity is committed after the create DTO is mapped.
    expect(Date.parse(persisted.createdAt)).toBe(Date.parse(created.createdAt));
    expect(Date.parse(persisted.updatedAt)).toBeGreaterThanOrEqual(
      Date.parse(created.updatedAt),
    );
    expect(persisted.lastActivityAt).not.toBeNull();
    expect(Date.parse(persisted.lastActivityAt ?? "")).toBeGreaterThanOrEqual(
      Date.parse(created.createdAt),
    );
    const mine = await teams.getMyRole(created.key);
    expect(mine.status()).toBe(200);
    expect(await mine.json()).toEqual({
      userId: created.owner.userId,
      role: "OWNER",
    });
    const listed = await assertTeamPage(
      await teams.list({ search: teamData.marker }),
    );
    expect(listed.totalElements).toBe(1);
    expect(listed.content.map((team) => team.key)).toEqual([created.key]);
  });

  test("a super administrator can create a team owned by that account", async ({
    teamData,
    teamActors,
  }) => {
    const created = await teamData.createTeam(
      teamData.payload(),
      teamActors.SUPER_ADMIN.client,
    );
    expect(created.owner.userId).toBe(
      teamActors.SUPER_ADMIN.identity.user.userId,
    );
  });

  test("creation trims the name and accepts the maximum name and description lengths", async ({
    teamData,
  }) => {
    const name = teamData.name().padEnd(100, "N");
    const created = await teamData.createTeam({
      name,
      description: "D".repeat(2000),
    });
    expect(created.name).toBe(name);
    expect(created.description).toHaveLength(2000);
    const trimmed = await teamData.createTeam({
      name: "  " + teamData.name() + "  ",
    });
    expect(trimmed.name).toBe(trimmed.name.trim());
  });

  for (const description of [undefined, null]) {
    test(
      "accepts " +
        (description === null ? "null" : "omitted") +
        " optional description",
      async ({ teamData }) => {
        const payload: TeamPayload = { name: teamData.name() };
        if (description === null) payload.description = null;
        expect((await teamData.createTeam(payload)).description).toBeNull();
      },
    );
  }

  const invalidCreates: Array<{ name: string; payload: TeamPayload }> = [
    { name: "missing name", payload: {} },
    { name: "null name", payload: { name: null } },
    { name: "empty name", payload: { name: "" } },
    { name: "whitespace name", payload: { name: "   " } },
    { name: "name over 100 characters", payload: { name: "N".repeat(101) } },
    {
      name: "description over 2000 characters",
      payload: { description: "D".repeat(2001) },
    },
  ];
  for (const scenario of invalidCreates) {
    test(
      "rejects creation with " + scenario.name,
      async ({ teamData, teams }) => {
        const payload = { ...teamData.payload(), ...scenario.payload };
        if (scenario.name === "missing name") delete payload.name;
        await assertTeamError(
          await teamData.create(payload),
          400,
          "VALIDATION_ERROR",
          collection,
        );
        expect(
          (await assertTeamPage(await teams.list({ search: teamData.marker })))
            .totalElements,
        ).toBe(0);
      },
    );
  }

  for (const variant of ["same", "case", "spaces"] as const) {
    test(
      "rejects a duplicate owner name using " + variant + " matching",
      async ({ teamData, teams }) => {
        const created = await teamData.createTeam();
        const name =
          variant === "case"
            ? created.name.toUpperCase()
            : variant === "spaces"
              ? "  " + created.name + " "
              : created.name;
        await assertTeamError(
          await teamData.create({ name }),
          409,
          "CONFLICT",
          collection,
        );
        expect(
          (await assertTeamPage(await teams.list({ search: teamData.marker })))
            .totalElements,
        ).toBe(1);
      },
    );
  }

  test("different owners may use the same team name", async ({
    teamData,
    teamActors,
  }) => {
    const payload = teamData.payload();
    const first = await teamData.createTeam(payload);
    const second = await teamData.createTeam(
      payload,
      teamActors.SUPER_ADMIN.client,
    );
    expect(first.key).not.toBe(second.key);
    expect(first.name).toBe(second.name);
    expect(first.owner.userId).not.toBe(second.owner.userId);
  });

  test("partial updates persist, trim values, and retain ownership and key @smoke", async ({
    teamData,
    teams,
  }) => {
    const created = await teamData.createTeam();
    const name = teamData.name("Renamed");
    const renamed = await assertTeam(
      await teams.update(created.key, { name: "  " + name + "  " }),
    );
    expect(renamed).toMatchObject({
      key: created.key,
      name,
      description: created.description,
      owner: created.owner,
    });
    const described = await assertTeam(
      await teams.update(created.key, { description: "  Updated purpose  " }),
    );
    expect(described).toMatchObject({ name, description: "Updated purpose" });
    expect(
      (await assertTeam(await teams.getTeam(created.key))).description,
    ).toBe("Updated purpose");
  });

  test("empty description clears it while null and omitted updates leave values unchanged", async ({
    teamData,
    teams,
  }) => {
    const created = await teamData.createTeam();
    const noop = await assertTeam(await teams.update(created.key, {}));
    expect(noop).toMatchObject({
      name: created.name,
      description: created.description,
    });
    const nulls = await assertTeam(
      await teams.update(created.key, { name: null, description: null }),
    );
    expect(nulls).toMatchObject({
      name: created.name,
      description: created.description,
    });
    expect(
      (await assertTeam(await teams.update(created.key, { description: "" })))
        .description,
    ).toBe("");
  });

  const invalidUpdates: Array<{
    name: string;
    payload: TeamPayload;
    error: string;
  }> = [
    { name: "empty name", payload: { name: "" }, error: "BAD_REQUEST" },
    { name: "blank name", payload: { name: "   " }, error: "BAD_REQUEST" },
    {
      name: "oversized name",
      payload: { name: "N".repeat(101) },
      error: "VALIDATION_ERROR",
    },
    {
      name: "oversized description",
      payload: { description: "D".repeat(2001) },
      error: "VALIDATION_ERROR",
    },
  ];
  for (const scenario of invalidUpdates) {
    test(
      "rejects an update with " + scenario.name + " without changing the team",
      async ({ teamData, teams }) => {
        const created = await teamData.createTeam();
        await assertTeamError(
          await teams.update(created.key, scenario.payload),
          400,
          scenario.error,
          path(created.key),
        );
        const current = await assertTeam(await teams.getTeam(created.key));
        expect(current).toMatchObject({
          name: created.name,
          description: created.description,
        });
      },
    );
  }

  test("duplicate renaming fails while case-only renaming of the same team succeeds", async ({
    teamData,
    teams,
  }) => {
    const first = await teamData.createTeam();
    const second = await teamData.createTeam();
    await assertTeamError(
      await teams.update(second.key, { name: first.name.toUpperCase() }),
      409,
      "CONFLICT",
      path(second.key),
    );
    expect((await assertTeam(await teams.getTeam(second.key))).name).toBe(
      second.name,
    );
    expect(
      (
        await assertTeam(
          await teams.update(first.key, { name: first.name.toUpperCase() }),
        )
      ).name,
    ).toBe(first.name.toUpperCase());
  });

  test("archive retains readable history, excludes active results, and blocks further writes @smoke", async ({
    teamData,
    teams,
  }) => {
    const created = await teamData.createTeam();
    await assertArchived(await teams.archive(created.key));
    const archived = await assertTeam(await teams.getTeam(created.key));
    expect(archived).toMatchObject({
      name: created.name,
      isDeleted: true,
      deletedBy: created.owner,
    });
    expect(archived.deletedAt).not.toBeNull();
    expect(
      (await assertTeamPage(await teams.list({ search: teamData.marker })))
        .totalElements,
    ).toBe(0);
    for (const deletedFilter of ["DELETED", "ALL"] as const)
      expect(
        (
          await assertTeamPage(
            await teams.list({ search: teamData.marker, deletedFilter }),
          )
        ).content.map((entry) => entry.key),
      ).toEqual([created.key]);
    await assertTeamError(
      await teams.update(created.key, { name: teamData.name() }),
      404,
      "NOT_FOUND",
      path(created.key),
    );
    await assertTeamError(
      await teams.archive(created.key),
      404,
      "NOT_FOUND",
      path(created.key),
    );
  });

  test("an archived team name can be reused by its owner", async ({
    teamData,
    teams,
  }) => {
    const first = await teamData.createTeam();
    await assertArchived(await teams.archive(first.key));
    const replacement = await teamData.createTeam({ name: first.name });
    expect(replacement.key).not.toBe(first.key);
    expect(replacement.isDeleted).toBe(false);
  });

  test("search, owner/member filters, sorting, and pagination return only matching teams", async ({
    teamData,
    teams,
    teamActors,
  }) => {
    const created = [];
    for (const label of ["Alpha", "Beta", "Gamma"])
      created.push(
        await teamData.createTeam({
          name: teamData.name(label),
          description: "Query " + teamData.marker,
        }),
      );
    const query = {
      search: teamData.marker,
      ownerId: teamActors.ADMIN.identity.user.userId,
      memberId: teamActors.ADMIN.identity.user.userId,
      sort: "name,asc",
      size: 2,
    };
    const first = await assertTeamPage(await teams.list({ ...query, page: 0 }));
    const second = await assertTeamPage(
      await teams.list({ ...query, page: 1 }),
    );
    expect(first).toMatchObject({
      page: 0,
      size: 2,
      totalElements: 3,
      totalPages: 2,
      first: true,
      last: false,
    });
    expect(second).toMatchObject({
      page: 1,
      totalElements: 3,
      first: false,
      last: true,
    });
    expect(
      [...first.content, ...second.content].map((entry) => entry.key),
    ).toEqual(created.map((entry) => entry.key));
    expect(
      (
        await assertTeamPage(
          await teams.list({
            search: ("query " + teamData.marker).toUpperCase(),
          }),
        )
      ).totalElements,
    ).toBe(3);
    expect(
      (
        await assertTeamPage(
          await teams.list({
            ...query,
            ownerId: teamActors.SUPER_ADMIN.identity.user.userId,
          }),
        )
      ).totalElements,
    ).toBe(0);
    expect(
      (
        await assertTeamPage(
          await teams.list({
            ...query,
            memberId: teamActors.USER.identity.user.userId,
          }),
        )
      ).totalElements,
    ).toBe(0);
  });

  test("rejects unsupported sort fields", async ({ teams }) => {
    await assertTeamError(
      await teams.list({ sort: "notAField,asc" }),
      400,
      "BAD_REQUEST",
      collection,
    );
  });

  test("a nonmember USER cannot create, discover, edit, or archive the team", async ({
    teamData,
    teams,
    teamActors,
  }) => {
    const created = await teamData.createTeam();
    const outsider = teamActors.USER.client;
    await assertTeamError(
      await teamData.create(teamData.payload(), outsider),
      403,
      "FORBIDDEN",
      collection,
    );
    expect(
      (await assertTeamPage(await outsider.list({ search: teamData.marker })))
        .totalElements,
    ).toBe(0);
    await assertTeamError(
      await outsider.getTeam(created.key),
      404,
      "NOT_FOUND",
      path(created.key),
    );
    await assertTeamError(
      await outsider.update(created.key, { name: teamData.name() }),
      403,
      "FORBIDDEN",
      path(created.key),
    );
    await assertTeamError(
      await outsider.archive(created.key),
      403,
      "FORBIDDEN",
      path(created.key),
    );
    expect((await assertTeam(await teams.getTeam(created.key))).name).toBe(
      created.name,
    );
  });

  test("global administrator read access does not grant owner writes", async ({
    teamData,
    teams,
    teamActors,
  }) => {
    const created = await teamData.createTeam();
    const observer = teamActors.SUPER_ADMIN.client;
    expect((await assertTeam(await observer.getTeam(created.key))).key).toBe(
      created.key,
    );
    const me = await observer.getMyRole(created.key);
    expect(me.status()).toBe(200);
    expect(await me.json()).toEqual({
      userId: teamActors.SUPER_ADMIN.identity.user.userId,
      role: null,
    });
    await assertTeamError(
      await observer.update(created.key, { description: "Forbidden edit" }),
      403,
      "FORBIDDEN",
      path(created.key),
    );
    await assertTeamError(
      await observer.archive(created.key),
      403,
      "FORBIDDEN",
      path(created.key),
    );
    expect(
      (await assertTeam(await teams.getTeam(created.key))).description,
    ).toBe(created.description);
  });

  test("unauthenticated CRUD requests fail and leave the existing team unchanged", async ({
    teamData,
    teams,
    request,
  }) => {
    const created = await teamData.createTeam();
    const guest = new TeamsClient(request);
    for (const [response, expectedPath] of [
      [await guest.list(), collection],
      [await guest.getTeam(created.key), path(created.key)],
      [await guest.create(teamData.payload()), collection],
      [
        await guest.update(created.key, { description: "Guest edit" }),
        path(created.key),
      ],
      [await guest.archive(created.key), path(created.key)],
    ] as const)
      await assertTeamError(response, 401, "UNAUTHORIZED", expectedPath);
    expect(
      (await assertTeam(await teams.getTeam(created.key))).description,
    ).toBe(created.description);
  });

  test("unknown team keys return a precise not-found response", async ({
    teams,
  }) => {
    const missing =
      "MISSINGTEAM" + crypto.randomUUID().replaceAll("-", "").toUpperCase();
    await assertTeamError(
      await teams.getTeam(missing),
      404,
      "NOT_FOUND",
      path(missing),
    );
    await assertTeamError(
      await teams.update(missing, { description: "Missing" }),
      404,
      "NOT_FOUND",
      path(missing),
    );
    await assertTeamError(
      await teams.archive(missing),
      404,
      "NOT_FOUND",
      path(missing),
    );
  });
});
