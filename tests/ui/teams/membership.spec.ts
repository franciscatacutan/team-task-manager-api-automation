import {
  uiTest as test,
  expect,
} from "../../../src/fixtures/membershipFixtures";
import {
  assertMembers,
  assertMembersAdded,
  assertMembersRemoved,
} from "../../../src/assertions/membershipAssertions";

test.describe("UI team membership", () => {
  test("owner adds multiple users with MEMBER/ADMIN roles and persists them after reload @smoke", async ({
    membersPage,
    membershipTeam: team,
    members,
    memberActors,
    page,
  }) => {
    await membersPage.addButton.click();
    await membersPage.choose(
      membersPage.addDialog,
      memberActors.first.identity.user.email,
      "Users",
    );
    await membersPage.choose(
      membersPage.addDialog,
      memberActors.second.identity.user.email,
      "Users",
    );
    await membersPage.assign("MemberTwo Automation", "Admin");
    await membersPage.submitAdd(2);
    await expect(membersPage.addDialog).toBeHidden();
    await expect(
      membersPage.row(memberActors.first.identity.user.email),
    ).toBeVisible();
    await expect(
      membersPage.row(memberActors.second.identity.user.email),
    ).toBeVisible();
    await page.reload();
    await expect(
      membersPage.row(memberActors.first.identity.user.email),
    ).toBeVisible();
    const result = await assertMembers(await members.list(team.key));
    expect(result.totalElements).toBe(3);
    expect(
      result.content.find(
        (entry) => entry.id === memberActors.first.identity.user.userId,
      )?.teamRole,
    ).toBe("MEMBER");
    expect(
      result.content.find(
        (entry) => entry.id === memberActors.second.identity.user.userId,
      )?.teamRole,
    ).toBe("ADMIN");
  });

  test("empty and canceled add selections leave membership unchanged and reset on reopen", async ({
    membersPage,
    membershipTeam: team,
    members,
    memberActors,
  }) => {
    await membersPage.addButton.click();
    await expect(
      membersPage.addDialog.getByRole("button", {
        name: "Add members",
        exact: true,
      }),
    ).toBeDisabled();
    await membersPage.choose(
      membersPage.addDialog,
      memberActors.first.identity.user.email,
      "Users",
    );
    await membersPage.addDialog
      .getByRole("button", { name: "Cancel", exact: true })
      .click();
    await expect(membersPage.addDialog).toBeHidden();
    expect(
      (await assertMembers(await members.list(team.key))).totalElements,
    ).toBe(1);
    await membersPage.addButton.click();
    await expect(
      membersPage.addDialog.getByRole("button", {
        name: "Add members",
        exact: true,
      }),
    ).toBeDisabled();
    await expect(
      membersPage.addDialog.getByRole("button", {
        name: "Remove MemberOne Automation",
        exact: true,
      }),
    ).toHaveCount(0);
  });

  test("single removal can be canceled and then confirmed without removing the owner @smoke", async ({
    membersPage,
    membershipTeam: team,
    members,
    memberActors,
    page,
  }) => {
    const actor = memberActors.first,
      userId = actor.identity.user.userId;
    expect(
      (
        await assertMembersAdded(
          await members.add(team.key, { members: [{ userId }] }),
        )
      ).failed,
    ).toEqual([]);
    await page.reload();
    await expect(membersPage.row(actor.identity.user.email)).toBeVisible();
    await membersPage.openSingleRemove(
      actor.identity.user.email,
      "MemberOne Automation",
    );
    await membersPage.singleRemoveDialog
      .getByRole("button", { name: "Cancel", exact: true })
      .click();
    expect(
      (await assertMembers(await members.list(team.key))).totalElements,
    ).toBe(2);
    await membersPage.openSingleRemove(
      actor.identity.user.email,
      "MemberOne Automation",
    );
    await membersPage.singleRemoveDialog
      .getByRole("button", { name: "Remove", exact: true })
      .click();
    await expect(membersPage.singleRemoveDialog).toBeHidden();
    await expect(membersPage.row(actor.identity.user.email)).toHaveCount(0);
    expect(
      (await assertMembers(await members.list(team.key))).content.map(
        (entry) => entry.id,
      ),
    ).toEqual([team.owner.userId]);
    expect((await actor.teams.getTeam(team.key)).status()).toBe(404);
  });

  test("bulk removal excludes the owner and removes only selected members", async ({
    membersPage,
    membershipTeam: team,
    members,
    memberActors,
    page,
  }) => {
    const first = memberActors.first,
      second = memberActors.second;
    expect(
      (
        await assertMembersAdded(
          await members.add(team.key, {
            members: [
              { userId: first.identity.user.userId },
              { userId: second.identity.user.userId },
            ],
          }),
        )
      ).failed,
    ).toEqual([]);
    await page.reload();
    await membersPage.removeButton.click();
    await expect(
      membersPage.removeDialog.getByRole("button", {
        name: "Remove 0 members",
        exact: true,
      }),
    ).toBeDisabled();
    await membersPage.choose(
      membersPage.removeDialog,
      first.identity.user.email,
      "Members",
    );
    await membersPage.choose(
      membersPage.removeDialog,
      second.identity.user.email,
      "Members",
    );
    await membersPage.submitRemove(2);
    await expect(membersPage.removeDialog).toBeHidden();
    await expect(membersPage.row(first.identity.user.email)).toHaveCount(0);
    await expect(membersPage.row(second.identity.user.email)).toHaveCount(0);
    expect(
      (await assertMembers(await members.list(team.key))).content.map(
        (entry) => entry.id,
      ),
    ).toEqual([team.owner.userId]);
    await membersPage.removeButton.click();
    await membersPage.removeDialog
      .getByRole("combobox", { name: "Members", exact: true })
      .click();
    const search = page.getByRole("combobox", {
      name: "Search users",
      exact: true,
    });
    await search.fill(team.owner.email);
    await expect(
      page.getByRole("option").filter({ hasText: team.owner.email }),
    ).toHaveCount(0);
  });

  test("a real partial add keeps only the failed selection and can retry after the conflict is removed", async ({
    membersPage,
    membershipTeam: team,
    members,
    memberActors,
  }) => {
    const first = memberActors.first,
      second = memberActors.second;
    await membersPage.addButton.click();
    await membersPage.choose(
      membersPage.addDialog,
      first.identity.user.email,
      "Users",
    );
    await membersPage.choose(
      membersPage.addDialog,
      second.identity.user.email,
      "Users",
    );
    // Another real request makes the first selection stale before submitting this batch.
    expect(
      (
        await assertMembersAdded(
          await members.add(team.key, {
            members: [{ userId: first.identity.user.userId }],
          }),
        )
      ).failed,
    ).toEqual([]);
    await membersPage.submitAdd(2);
    await expect(membersPage.addDialog.getByRole("alert")).toContainText(
      "Added 1 member. 1 failed.",
    );
    await expect(membersPage.addDialog.getByRole("alert")).toContainText(
      "User is already a member",
    );
    await expect(
      membersPage.addDialog.getByRole("button", {
        name: "Remove MemberOne Automation",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      membersPage.addDialog.getByRole("button", {
        name: "Remove MemberTwo Automation",
        exact: true,
      }),
    ).toHaveCount(0);
    expect(
      (await assertMembers(await members.list(team.key))).totalElements,
    ).toBe(3);
    expect(
      (
        await assertMembersRemoved(
          await members.remove(team.key, {
            userIds: [first.identity.user.userId],
          }),
        )
      ).failed,
    ).toEqual([]);
    await membersPage.submitAdd(1);
    await expect(membersPage.addDialog).toBeHidden();
    expect(
      (await assertMembers(await members.list(team.key))).totalElements,
    ).toBe(3);
  });

  test("a real partial removal retains the stale selection and can retry after membership is restored", async ({
    membersPage,
    membershipTeam: team,
    members,
    memberActors,
    page,
  }) => {
    const first = memberActors.first,
      second = memberActors.second;
    expect(
      (
        await assertMembersAdded(
          await members.add(team.key, {
            members: [
              { userId: first.identity.user.userId },
              { userId: second.identity.user.userId },
            ],
          }),
        )
      ).failed,
    ).toEqual([]);
    await page.reload();
    await membersPage.removeButton.click();
    await membersPage.choose(
      membersPage.removeDialog,
      first.identity.user.email,
      "Members",
    );
    await membersPage.choose(
      membersPage.removeDialog,
      second.identity.user.email,
      "Members",
    );
    expect(
      (
        await assertMembersRemoved(
          await members.remove(team.key, {
            userIds: [first.identity.user.userId],
          }),
        )
      ).failed,
    ).toEqual([]);
    await membersPage.submitRemove(2);
    await expect(membersPage.removeDialog.getByRole("alert")).toContainText(
      "Removed 1 member. 1 failed.",
    );
    await expect(
      membersPage.removeDialog.getByRole("button", {
        name: "Remove MemberOne Automation",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      membersPage.removeDialog.getByRole("button", {
        name: "Remove MemberTwo Automation",
        exact: true,
      }),
    ).toHaveCount(0);
    expect(
      (await assertMembers(await members.list(team.key))).totalElements,
    ).toBe(1);
    expect(
      (
        await assertMembersAdded(
          await members.add(team.key, {
            members: [{ userId: first.identity.user.userId }],
          }),
        )
      ).failed,
    ).toEqual([]);
    await membersPage.submitRemove(1);
    await expect(membersPage.removeDialog).toBeHidden();
    expect(
      (await assertMembers(await members.list(team.key))).totalElements,
    ).toBe(1);
  });

  test("a simulated temporary add failure retains the draft and retry reaches the real server", async ({
    membersPage,
    membershipTeam: team,
    members,
    memberActors,
    page,
  }) => {
    let failed = false;
    await page.route(
      (url) => url.pathname === "/api/teams/" + team.key + "/members",
      async (route) => {
        if (!failed && route.request().method() === "POST") {
          failed = true;
          await route.fulfill({
            status: 503,
            json: { message: "Simulated temporary membership failure" },
          });
        } else await route.continue();
      },
    );
    await membersPage.addButton.click();
    await membersPage.choose(
      membersPage.addDialog,
      memberActors.first.identity.user.email,
      "Users",
    );
    await membersPage.submitAdd(1);
    await expect(membersPage.addDialog.getByRole("alert")).toBeVisible();
    await expect(
      membersPage.addDialog.getByRole("button", {
        name: "Remove MemberOne Automation",
        exact: true,
      }),
    ).toBeVisible();
    expect(
      (await assertMembers(await members.list(team.key))).totalElements,
    ).toBe(1);
    await membersPage.submitAdd(1);
    await expect(membersPage.addDialog).toBeHidden();
    expect(
      (await assertMembers(await members.list(team.key))).totalElements,
    ).toBe(2);
  });

  test.describe("Team administrator", () => {
    test.use({ membershipViewer: "manager" });
    test("can add/remove regular members while owner and administrator controls stay restricted", async ({
      membersPage,
      membershipTeam: team,
      members,
      memberActors,
      page,
    }) => {
      const first = memberActors.first,
        peer = memberActors.second;
      expect(
        (
          await assertMembersAdded(
            await members.add(team.key, {
              members: [{ userId: peer.identity.user.userId, role: "ADMIN" }],
            }),
          )
        ).failed,
      ).toEqual([]);
      await page.reload();
      await membersPage.addButton.click();
      await membersPage.choose(
        membersPage.addDialog,
        first.identity.user.email,
        "Users",
      );
      await expect(
        membersPage.addDialog.getByRole("combobox", {
          name: "Role for MemberOne Automation",
          exact: true,
        }),
      ).toHaveCount(0);
      await membersPage.submitAdd(1);
      await expect(membersPage.addDialog).toBeHidden();
      await expect(membersPage.row(first.identity.user.email)).toBeVisible();
      await expect(
        membersPage.row(peer.identity.user.email).getByRole("button", {
          name: "Actions for MemberTwo Automation",
          exact: true,
        }),
      ).toHaveCount(0);
      await expect(
        membersPage
          .row(memberActors.manager.identity.user.email)
          .getByRole("button", {
            name: "Actions for TeamManager Automation",
            exact: true,
          }),
      ).toHaveCount(0);
      await membersPage.openSingleRemove(
        first.identity.user.email,
        "MemberOne Automation",
      );
      await membersPage.singleRemoveDialog
        .getByRole("button", { name: "Remove", exact: true })
        .click();
      await expect(membersPage.singleRemoveDialog).toBeHidden();
      expect(
        (await assertMembers(await members.list(team.key))).content.some(
          (entry) => entry.id === first.identity.user.userId,
        ),
      ).toBe(false);
    });
  });

  test.describe("Regular team member", () => {
    test.use({ membershipViewer: "member" });
    test("can read members, has no management controls, and loses workspace access after removal", async ({
      membersPage,
      membershipTeam: team,
      members,
      memberActors,
      page,
    }) => {
      await expect(
        membersPage.row(memberActors.first.identity.user.email),
      ).toBeVisible();
      await expect(membersPage.addButton).toHaveCount(0);
      await expect(membersPage.removeButton).toHaveCount(0);
      await expect(
        membersPage.row(team.owner.email).getByRole("button"),
      ).toHaveCount(0);
      await expect(
        membersPage.row(team.owner.email).getByText("ADMIN", { exact: true }),
      ).toHaveCount(0);
      expect(
        (
          await assertMembersRemoved(
            await members.remove(team.key, {
              userIds: [memberActors.first.identity.user.userId],
            }),
          )
        ).failed,
      ).toEqual([]);
      const denied = page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname === "/api/teams/" + team.key &&
          response.request().method() === "GET",
      );
      await page.reload();
      expect((await denied).status()).toBe(404);
      // Existing client query retries take 1s + 2s + 4s before terminal feedback.
      await expect(
        page.getByRole("heading", {
          name: "Unable to access workspace",
          exact: true,
        }),
      ).toBeVisible({ timeout: 10_000 });
      await expect(membersPage.addButton).toHaveCount(0);
    });
  });
});
