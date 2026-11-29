import {
  uiTest as test,
  expect,
} from "../../../src/fixtures/memberRoleFixtures";
import {
  assertMember,
  assertMembers,
  assertMembersAdded,
} from "../../../src/assertions/membershipAssertions";

const targetName = "MemberOne Automation";
test.describe("UI team member roles", () => {
  test("owner promotes and demotes an existing member, preserving the result after reload @smoke", async ({
    membersPage,
    membershipTeam: team,
    roleTarget,
    members,
    page,
  }) => {
    const role = membersPage.role(roleTarget.email, targetName);
    await expect(role).toHaveText("Member");
    await membersPage.changeRole(roleTarget.email, targetName, "Admin");
    await expect(role).toHaveText("Admin");
    expect(
      (await assertMembers(await members.list(team.key))).content.find(
        (entry) => entry.id === roleTarget.id,
      )?.teamRole,
    ).toBe("ADMIN");
    await page.reload();
    await expect(role).toHaveText("Admin");
    await membersPage.changeRole(roleTarget.email, targetName, "Member");
    await expect(role).toHaveText("Member");
    await page.reload();
    await expect(role).toHaveText("Member");
    expect(
      (await assertMembers(await members.list(team.key))).content.find(
        (entry) => entry.id === roleTarget.id,
      )?.teamRole,
    ).toBe("MEMBER");
  });

  test("owner protection and selectable roles prevent ownership changes or redundant requests", async ({
    membersPage,
    membershipTeam: team,
    roleTarget,
    members,
    page,
  }) => {
    await expect(
      membersPage.row(team.owner.email).getByRole("combobox"),
    ).toHaveCount(0);
    const role = membersPage.role(roleTarget.email, targetName);
    let patches = 0;
    page.on("request", (request) => {
      if (
        request.method() === "PATCH" &&
        new URL(request.url()).pathname.endsWith("/role")
      )
        patches++;
    });
    await role.click();
    await expect(
      page.getByRole("option", { name: "Owner", exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("option", { name: "Admin", exact: true }),
    ).toBeVisible();
    await page.getByRole("option", { name: "Member", exact: true }).click();
    await expect(role).toHaveAttribute("aria-expanded", "false");
    expect(
      (await assertMembers(await members.list(team.key))).content.find(
        (entry) => entry.id === roleTarget.id,
      )?.teamRole,
    ).toBe("MEMBER");
    expect(
      patches,
      "Selecting the already confirmed role must not issue a mutation",
    ).toBe(0);
  });

  test("temporary role-change failure keeps the confirmed role and supports a real retry", async ({
    membersPage,
    membershipTeam: team,
    roleTarget,
    members,
    page,
  }) => {
    let failed = false;
    const endpoint =
      "/api/teams/" + team.key + "/members/" + roleTarget.id + "/role";
    await page.route(
      (url) => url.pathname === endpoint,
      async (route) => {
        if (!failed && route.request().method() === "PATCH") {
          failed = true;
          await route.fulfill({
            status: 503,
            json: { message: "Simulated temporary role-change failure" },
          });
        } else await route.continue();
      },
    );
    await membersPage.changeRole(roleTarget.email, targetName, "Admin");
    const row = membersPage.row(roleTarget.email);
    await expect(row.getByRole("alert")).toContainText("Could not confirm");
    await expect(membersPage.role(roleTarget.email, targetName)).toHaveText(
      "Member",
    );
    expect(
      (await assertMembers(await members.list(team.key))).content.find(
        (entry) => entry.id === roleTarget.id,
      )?.teamRole,
    ).toBe("MEMBER");
    await row
      .getByRole("button", {
        name: "Retry changing team role for MemberOne Automation to Admin",
        exact: true,
      })
      .click();
    await expect(membersPage.role(roleTarget.email, targetName)).toHaveText(
      "Admin",
    );
    await expect(row.getByRole("alert")).toHaveCount(0);
    expect(
      (await assertMembers(await members.list(team.key))).content.find(
        (entry) => entry.id === roleTarget.id,
      )?.teamRole,
    ).toBe("ADMIN");
  });

  test("in-flight role changes keep confirmed values and lock other role controls", async ({
    membersPage,
    membershipTeam: team,
    roleTarget,
    members,
    memberActors,
    page,
  }) => {
    const second = memberActors.second;
    expect(
      (
        await assertMembersAdded(
          await members.add(team.key, {
            members: [{ userId: second.identity.user.userId }],
          }),
        )
      ).failed,
    ).toEqual([]);
    await page.reload();
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let intercepted = false;
    const endpoint =
      "/api/teams/" + team.key + "/members/" + roleTarget.id + "/role";
    await page.route(
      (url) => url.pathname === endpoint,
      async (route) => {
        if (route.request().method() === "PATCH") {
          intercepted = true;
          await gate;
        }
        await route.continue();
      },
    );
    const role = membersPage.role(roleTarget.email, targetName);
    try {
      await membersPage.changeRole(roleTarget.email, targetName, "Admin");
      await expect.poll(() => intercepted).toBe(true);
      await expect(role).toBeDisabled();
      await expect(role).toHaveAttribute("aria-busy", "true");
      await expect(role).toHaveText("Member");
      await expect(
        membersPage.role(second.identity.user.email, "MemberTwo Automation"),
      ).toBeDisabled();
      expect(
        (await assertMembers(await members.list(team.key))).content.find(
          (entry) => entry.id === roleTarget.id,
        )?.teamRole,
      ).toBe("MEMBER");
    } finally {
      release();
    }
    await expect(role).toHaveText("Admin");
    await expect(
      membersPage.role(second.identity.user.email, "MemberTwo Automation"),
    ).toBeEnabled();
  });

  test("archived team directories retain roles without editable role controls", async ({
    membersPage,
    membershipTeam: team,
    roleTarget,
    teams,
    page,
  }) => {
    expect((await teams.archive(team.key)).status()).toBe(204);
    await page.reload();
    await expect(membersPage.row(roleTarget.email)).toBeVisible();
    await expect(
      page.getByRole("combobox", { name: /^Team role for / }),
    ).toHaveCount(0);
    await expect(membersPage.addButton).toHaveCount(0);
    await expect(membersPage.removeButton).toHaveCount(0);
    await expect(
      membersPage.row(roleTarget.email).getByText("Member", { exact: true }),
    ).toBeVisible();
  });

  test.describe("Team administrator", () => {
    test.use({ membershipViewer: "manager" });
    test("can manage regular members but cannot change team roles", async ({
      membersPage,
      roleTarget,
      memberActors,
      page,
    }) => {
      await expect(membersPage.addButton).toBeVisible();
      await expect(membersPage.removeButton).toBeVisible();
      await expect(membersPage.row(roleTarget.email)).toBeVisible();
      await expect(
        membersPage.row(memberActors.manager.identity.user.email),
      ).toBeVisible();
      await expect(
        page.getByRole("combobox", { name: /^Team role for / }),
      ).toHaveCount(0);
    });
  });

  test.describe("Regular member", () => {
    test.use({ membershipViewer: "member" });
    test("role promotion and demotion update management controls without another login", async ({
      membersPage,
      membershipTeam: team,
      roleTarget,
      members,
      page,
    }) => {
      await expect(membersPage.row(roleTarget.email)).toBeVisible();
      await expect(membersPage.addButton).toHaveCount(0);
      expect(
        (
          await assertMember(
            await members.changeRole(team.key, roleTarget.id, {
              role: "ADMIN",
            }),
          )
        ).teamRole,
      ).toBe("ADMIN");
      await page.reload();
      await expect(membersPage.addButton).toBeVisible();
      await expect(membersPage.removeButton).toBeVisible();
      await expect(
        page.getByRole("combobox", { name: /^Team role for / }),
      ).toHaveCount(0);
      expect(
        (
          await assertMember(
            await members.changeRole(team.key, roleTarget.id, {
              role: "MEMBER",
            }),
          )
        ).teamRole,
      ).toBe("MEMBER");
      await page.reload();
      await expect(
        membersPage.row(roleTarget.email).getByText("Member", { exact: true }),
      ).toBeVisible();
      await expect(membersPage.addButton).toHaveCount(0);
      await expect(membersPage.removeButton).toHaveCount(0);
    });
  });

  test.describe("Super-admin recovery", () => {
    test.use({ superAdminViewer: true });
    test("a nonmember super admin can recover roles while membership-management controls remain hidden", async ({
      membersPage,
      membershipTeam: team,
      roleTarget,
      members,
    }) => {
      await expect(membersPage.addButton).toHaveCount(0);
      await expect(membersPage.removeButton).toHaveCount(0);
      await membersPage.changeRole(roleTarget.email, targetName, "Admin");
      await expect(membersPage.role(roleTarget.email, targetName)).toHaveText(
        "Admin",
      );
      expect(
        (await assertMembers(await members.list(team.key))).content.find(
          (entry) => entry.id === roleTarget.id,
        )?.teamRole,
      ).toBe("ADMIN");
      await membersPage.changeRole(roleTarget.email, targetName, "Member");
      await expect(membersPage.role(roleTarget.email, targetName)).toHaveText(
        "Member",
      );
    });
  });
});
