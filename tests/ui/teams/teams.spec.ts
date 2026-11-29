import { uiTest as test, expect } from "../../../src/fixtures/teamFixtures";
import {
  assertTeam,
  assertTeamPage,
} from "../../../src/assertions/teamAssertions";
import { UserRole } from "../../../src/models/auth/UserRole";

test.describe("UI team lifecycle", () => {
  test("creates a team, opens it, and preserves it after reload @smoke", async ({
    teamsPage,
    teamData,
    teams,
    page,
  }) => {
    const name = teamData.name();
    await teamsPage.create(name, "UI-created workspace");
    await teamsPage.search(name);
    await expect(teamsPage.teamLink(name)).toBeVisible();
    await teamsPage.teamLink(name).click();
    await expect(teamsPage.editName).toHaveText(name);
    await expect(teamsPage.editDescription).toHaveText("UI-created workspace");
    await page.reload();
    await expect(teamsPage.editName).toHaveText(name);
    const result = await assertTeamPage(
      await teams.list({ search: teamData.marker }),
    );
    expect(result.totalElements).toBe(1);
    expect(result.content[0]).toMatchObject({
      name,
      description: "UI-created workspace",
      isDeleted: false,
    });
  });

  test("enforces required and short names, limits input lengths, and reports blank-name server validation", async ({
    teamsPage,
    teamData,
    teams,
    page,
  }) => {
    await teamsPage.openCreate();
    await expect(teamsPage.submitButton).toBeDisabled();
    await teamsPage.nameInput.fill("ab");
    await expect(
      teamsPage.form.getByText("Team name must be at least 3 characters", {
        exact: true,
      }),
    ).toBeVisible();
    await expect(teamsPage.submitButton).toBeDisabled();
    await expect(teamsPage.nameInput).toHaveAttribute("maxlength", "100");
    await expect(teamsPage.descriptionInput).toHaveAttribute(
      "maxlength",
      "2000",
    );
    await teamsPage.nameInput.fill("N".repeat(101));
    await expect(teamsPage.nameInput).toHaveValue("N".repeat(100));
    await teamsPage.nameInput.fill("   ");
    const rejected = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/teams" &&
        response.request().method() === "POST",
    );
    await teamsPage.submitButton.click();
    expect((await rejected).status()).toBe(400);
    await expect(teamsPage.form.getByRole("alert")).toBeVisible();
    expect(
      (await assertTeamPage(await teams.list({ search: teamData.marker })))
        .totalElements,
    ).toBe(0);
  });

  test("shows duplicate-name feedback and retains the form for correction", async ({
    teamsPage,
    teamData,
    teams,
    page,
  }) => {
    const created = await teamData.createTeam();
    await teamsPage.openCreate();
    await teamsPage.fill(created.name.toUpperCase(), "Retained draft");
    const duplicate = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/teams" &&
        response.request().method() === "POST",
    );
    await teamsPage.submitButton.click();
    expect((await duplicate).status()).toBe(409);
    await expect(teamsPage.form.getByRole("alert")).toContainText(
      "Team name already exists",
    );
    await expect(teamsPage.nameInput).toHaveValue(created.name.toUpperCase());
    await expect(teamsPage.descriptionInput).toHaveValue("Retained draft");
    expect(
      (await assertTeamPage(await teams.list({ search: teamData.marker })))
        .totalElements,
    ).toBe(1);
  });

  test("canceling creation leaves no team behind and clears the next form", async ({
    teamsPage,
    teamData,
    teams,
  }) => {
    await teamsPage.openCreate();
    await teamsPage.fill(teamData.name(), "Canceled draft");
    await teamsPage.form
      .getByRole("button", { name: "Cancel", exact: true })
      .click();
    await expect(teamsPage.dialog).toBeHidden();
    expect(
      (await assertTeamPage(await teams.list({ search: teamData.marker })))
        .totalElements,
    ).toBe(0);
    await teamsPage.openCreate();
    await expect(teamsPage.nameInput).toHaveValue("");
    await expect(teamsPage.descriptionInput).toHaveValue("");
  });

  test("owner edits persist while canceled and blank edits do not change the team", async ({
    teamsPage,
    teamData,
    teams,
    page,
  }) => {
    const created = await teamData.createTeam();
    await teamsPage.openTeam(created.key);
    await teamsPage.editName.click();
    const editor = page.getByRole("textbox", {
      name: "Edit name",
      exact: true,
    });
    await editor.fill(teamData.name("Canceled"));
    await editor.press("Escape");
    await expect(teamsPage.editName).toHaveText(created.name);
    await teamsPage.editName.click();
    await editor.fill("   ");
    await expect(
      page.getByRole("button", { name: "Save", exact: true }),
    ).toBeDisabled();
    await editor.press("Escape");
    const name = teamData.name("Renamed");
    await teamsPage.rename(name);
    await expect(teamsPage.editName).toHaveText(name);
    await teamsPage.describe("Updated UI purpose");
    await expect(teamsPage.editDescription).toHaveText("Updated UI purpose");
    await page.reload();
    await expect(teamsPage.editName).toHaveText(name);
    await expect(teamsPage.editDescription).toHaveText("Updated UI purpose");
    expect(await assertTeam(await teams.getTeam(created.key))).toMatchObject({
      name,
      description: "Updated UI purpose",
    });
  });

  test("archive confirmation can be canceled, then archives the team as read-only @smoke", async ({
    teamsPage,
    teamData,
    teams,
    page,
  }) => {
    const created = await teamData.createTeam();
    await teamsPage.openTeam(created.key);
    await teamsPage.archiveButton.click();
    await teamsPage.archiveDialog
      .getByRole("button", { name: "Cancel", exact: true })
      .click();
    expect((await assertTeam(await teams.getTeam(created.key))).isDeleted).toBe(
      false,
    );
    await teamsPage.archiveButton.click();
    await teamsPage.archiveDialog
      .getByRole("button", { name: "Archive", exact: true })
      .click();
    // Preserve the redirect regression while still checking archival side effects.
    await expect
      .soft(page, "Successful team archive must return to the team list")
      .toHaveURL(/\/teams\/?$/);
    await teamsPage.open();
    await expect(teamsPage.heading).toBeVisible();
    await teamsPage.search(created.name);
    await expect(teamsPage.teamLink(created.name)).toHaveCount(0);
    expect((await assertTeam(await teams.getTeam(created.key))).isDeleted).toBe(
      true,
    );
    await teamsPage.openTeam(created.key);
    await expect(teamsPage.editName).toHaveAttribute("aria-disabled", "true");
    await expect(teamsPage.editDescription).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await expect(teamsPage.archiveButton).toHaveCount(0);
    await page.reload();
    await expect(teamsPage.editName).toHaveAttribute("aria-disabled", "true");
  });

  test.describe("Regular user", () => {
    test.use({ accountRole: UserRole.USER });
    test("cannot create teams or open another team's workspace", async ({
      teamsPage,
      teamData,
      page,
    }) => {
      const created = await teamData.createTeam();
      await expect(teamsPage.createButton).toHaveCount(0);
      await teamsPage.search(created.name);
      await expect(teamsPage.teamLink(created.name)).toHaveCount(0);
      const denied = page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname === "/api/teams/" + created.key &&
          response.request().method() === "GET",
      );
      await teamsPage.openTeam(created.key);
      expect((await denied).status()).toBe(404);
      await expect(
        page.getByRole("heading", {
          name: "Unable to access workspace",
          exact: true,
        }),
        // The app currently uses the query client default retry delays (1s + 2s + 4s).
      ).toBeVisible({ timeout: 10_000 });
      await expect(teamsPage.archiveButton).toHaveCount(0);
    });
  });

  test.describe("Global observer", () => {
    test.use({ accountRole: UserRole.SUPER_ADMIN });
    test("can view another team's workspace with owner controls disabled", async ({
      teamsPage,
      teamData,
    }) => {
      const created = await teamData.createTeam();
      await teamsPage.openTeam(created.key);
      await expect(teamsPage.editName).toHaveText(created.name);
      await expect(teamsPage.editName).toHaveAttribute("aria-disabled", "true");
      await expect(teamsPage.editDescription).toHaveAttribute(
        "aria-disabled",
        "true",
      );
      await expect(teamsPage.archiveButton).toHaveCount(0);
    });
  });
});
