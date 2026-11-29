import {
  uiTest as test,
  expect,
} from "../../../src/fixtures/ownershipFixtures";
import { assertTeam } from "../../../src/assertions/teamAssertions";
import { assertMembers } from "../../../src/assertions/membershipAssertions";
test.describe("UI team ownership", () => {
  test("explicit confirmation is required, cancellation resets it, and a confirmed handoff persists @smoke", async ({
    ownershipPage: ui,
    ownershipTeam: team,
    memberActors,
    teams,
    members,
    page,
  }) => {
    const actor = memberActors.first;
    await ui.open();
    await expect(ui.submit).toBeDisabled();
    await ui.choose(actor.identity.user.email);
    await ui.confirmation.fill("transfer");
    await expect(ui.submit).toBeDisabled();
    await ui.confirmation.fill("TRANSFER");
    await expect(ui.submit).toBeEnabled();
    await ui.dialog
      .getByRole("button", { name: "Cancel", exact: true })
      .click();
    expect((await assertTeam(await teams.getTeam(team.key))).owner).toEqual(
      team.owner,
    );
    await ui.open();
    await expect(ui.confirmation).toHaveValue("");
    await expect(ui.submit).toBeDisabled();
    await ui.choose(actor.identity.user.email);
    await ui.confirmation.fill("TRANSFER");
    await ui.submit.click();
    await expect(ui.dialog).toBeHidden();
    await expect(ui.button).toHaveCount(0);
    expect((await assertTeam(await teams.getTeam(team.key))).owner.userId).toBe(
      actor.identity.user.userId,
    );
    expect(
      (await assertMembers(await members.list(team.key))).content.find(
        (m) => m.id === team.owner.userId,
      )?.teamRole,
    ).toBe("ADMIN");
    await page.reload();
    await expect(ui.button).toHaveCount(0);
  });
  test("a temporary transfer failure retains the selection and supports a real retry", async ({
    ownershipPage: ui,
    ownershipTeam: team,
    memberActors,
    teams,
    page,
  }) => {
    let failed = false;
    await page.route(
      (url) =>
        url.pathname ===
        "/api/teams/" +
          team.key +
          "/transfer/" +
          memberActors.second.identity.user.userId,
      async (route) => {
        if (!failed) {
          failed = true;
          await route.fulfill({
            status: 503,
            json: { message: "Simulated transfer failure" },
          });
        } else await route.continue();
      },
    );
    await ui.transfer(memberActors.second.identity.user.email);
    await expect(ui.dialog.getByRole("alert")).toBeVisible();
    await expect(ui.confirmation).toHaveValue("TRANSFER");
    expect((await assertTeam(await teams.getTeam(team.key))).owner).toEqual(
      team.owner,
    );
    await ui.submit.click();
    await expect(ui.dialog).toBeHidden();
    expect((await assertTeam(await teams.getTeam(team.key))).owner.userId).toBe(
      memberActors.second.identity.user.userId,
    );
  });
  test("archived workspaces expose no ownership handoff control", async ({
    ownershipPage: ui,
    ownershipTeam: team,
    teams,
    page,
  }) => {
    expect((await teams.archive(team.key)).status()).toBe(204);
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Members", exact: true }),
    ).toBeVisible();
    await expect(ui.button).toHaveCount(0);
  });
  test.describe("Team manager", () => {
    test.use({ membershipViewer: "manager" });
    test("management membership does not expose ownership recovery", async ({
      ownershipPage: ui,
    }) => {
      await expect(ui.button).toHaveCount(0);
    });
  });
  test.describe("Regular member", () => {
    test.use({ membershipViewer: "member" });
    test("ordinary membership does not expose ownership recovery", async ({
      ownershipPage: ui,
    }) => {
      await expect(ui.button).toHaveCount(0);
    });
  });
});

test.describe("Super-admin ownership recovery", () => {
  test.use({ superAdminViewer: true });
  test("a nonmember super admin can recover ownership through the explicit confirmation flow", async ({
    ownershipPage: ui,
    ownershipTeam: team,
    memberActors,
    teams,
    members,
  }) => {
    await ui.transfer(memberActors.first.identity.user.email);
    await expect(ui.dialog).toBeHidden();
    expect((await assertTeam(await teams.getTeam(team.key))).owner.userId).toBe(
      memberActors.first.identity.user.userId,
    );
    expect(
      (await assertMembers(await members.list(team.key))).content
        .filter((m) => m.teamRole === "OWNER")
        .map((m) => m.id),
    ).toEqual([memberActors.first.identity.user.userId]);
  });
});
