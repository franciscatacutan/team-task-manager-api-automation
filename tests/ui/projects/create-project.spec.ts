import {
  uiTest as test,
  expect,
} from "../../../src/fixtures/projectCreationFixtures";
import { assertProjects } from "../../../src/assertions/projectAssertions";
test.describe("UI project creation", () => {
  test("owner creates a project with a calendar due date and it persists after reload @smoke", async ({
    projectPage: ui,
    projectData: data,
    projects,
    page,
  }) => {
    const payload = data.payload();
    await ui.openCreate();
    await ui.fill(payload.name, payload.description);
    await ui.chooseFifteenth();
    await ui.submit.click();
    await expect(ui.dialog).toBeHidden();
    await expect(ui.card(payload.name)).toBeVisible();
    await page.reload();
    await expect(ui.card(payload.name)).toBeVisible();
    const stored = await assertProjects(
      await projects.list(data.teamKey, { search: data.marker }),
    );
    expect(stored.totalElements).toBe(1);
    expect(stored.content[0]).toMatchObject({
      name: payload.name,
      description: payload.description,
      status: "ACTIVE",
      deleted: false,
      readOnly: false,
    });
    expect(stored.content[0]?.plannedDueDay?.endsWith("-15")).toBe(true);
  });
  test("required/short names and input limits are enforced while blank-name server errors remain visible", async ({
    projectPage: ui,
    projectData: data,
    projects,
    page,
  }) => {
    await ui.openCreate();
    await expect(ui.submit).toBeDisabled();
    await ui.name.fill("ab");
    await expect(
      ui.form.getByText("Project name must be at least 3 characters", {
        exact: true,
      }),
    ).toBeVisible();
    await expect(ui.submit).toBeDisabled();
    await expect(ui.name).toHaveAttribute("maxlength", "100");
    await expect(ui.description).toHaveAttribute("maxlength", "2000");
    await ui.name.fill("N".repeat(101));
    await expect(ui.name).toHaveValue("N".repeat(100));
    await ui.description.fill("D".repeat(2001));
    await expect(ui.description).toHaveValue("D".repeat(2000));
    await ui.name.fill("   ");
    const rejected = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname ===
          "/api/teams/" + data.teamKey + "/projects" &&
        response.request().method() === "POST",
    );
    await ui.submit.click();
    expect((await rejected).status()).toBe(400);
    await expect(ui.form.getByRole("alert")).toBeVisible();
    expect(
      (await assertProjects(await projects.list(data.teamKey))).totalElements,
    ).toBe(0);
  });
  test("a duplicate-name error preserves the draft without creating another project", async ({
    projectPage: ui,
    projectData: data,
    projects,
  }) => {
    const first = await data.createProject();
    await ui.openCreate();
    await ui.fill(first.name.toUpperCase(), "Retained project draft");
    await ui.submit.click();
    await expect(ui.form.getByRole("alert")).toContainText(
      "Project name already exists in this team",
    );
    await expect(ui.name).toHaveValue(first.name.toUpperCase());
    await expect(ui.description).toHaveValue("Retained project draft");
    expect(
      (await assertProjects(await projects.list(data.teamKey))).totalElements,
    ).toBe(1);
  });
  test("canceling creation leaves no project and resets all fields on reopen", async ({
    projectPage: ui,
    projectData: data,
    projects,
  }) => {
    await ui.openCreate();
    await ui.fill(data.name(), "Canceled draft");
    await ui.chooseFifteenth();
    await ui.form.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(ui.dialog).toBeHidden();
    expect(
      (await assertProjects(await projects.list(data.teamKey))).totalElements,
    ).toBe(0);
    await ui.openCreate();
    await expect(ui.name).toHaveValue("");
    await expect(ui.description).toHaveValue("");
    await expect(ui.dueDate).toContainText("No due date");
  });
  test("a selected due date can be cleared before creating an unscheduled project", async ({
    projectPage: ui,
    projectData: data,
    projects,
  }) => {
    const payload = data.payload();
    await ui.openCreate();
    await ui.fill(payload.name, payload.description);
    await ui.chooseFifteenth();
    await ui.form
      .getByRole("button", { name: "Clear due date", exact: true })
      .click();
    await expect(ui.dueDate).toContainText("No due date");
    await ui.submit.click();
    await expect(ui.dialog).toBeHidden();
    const stored = await assertProjects(
      await projects.list(data.teamKey, { search: data.marker }),
    );
    expect(stored.totalElements).toBe(1);
    expect(stored.content[0]).toMatchObject({
      plannedDueDate: null,
      plannedDueDay: null,
    });
  });
  test("a simulated temporary create failure retains the draft and can retry against the real server", async ({
    projectPage: ui,
    projectData: data,
    projects,
    page,
  }) => {
    let failed = false;
    await page.route(
      (url) => url.pathname === "/api/teams/" + data.teamKey + "/projects",
      async (route) => {
        if (!failed && route.request().method() === "POST") {
          failed = true;
          await route.fulfill({
            status: 503,
            json: { message: "Simulated project creation failure" },
          });
        } else await route.continue();
      },
    );
    const payload = data.payload();
    await ui.openCreate();
    await ui.fill(payload.name, payload.description);
    await ui.submit.click();
    await expect(ui.form.getByRole("alert")).toBeVisible();
    await expect(ui.name).toHaveValue(payload.name);
    await expect(ui.description).toHaveValue(payload.description);
    expect(
      (await assertProjects(await projects.list(data.teamKey))).totalElements,
    ).toBe(0);
    await ui.submit.click();
    await expect(ui.dialog).toBeHidden();
    await expect(ui.card(payload.name)).toBeVisible();
    expect(
      (await assertProjects(await projects.list(data.teamKey))).totalElements,
    ).toBe(1);
  });
  test.describe("Team administrator", () => {
    test.use({ membershipViewer: "manager" });
    test("a global USER with team ADMIN membership can create projects", async ({
      projectPage: ui,
      projectData: data,
      projects,
      memberActors,
    }) => {
      const payload = data.payload();
      await ui.create(payload.name, payload.description);
      await expect(ui.card(payload.name)).toBeVisible();
      const stored = await assertProjects(
        await projects.list(data.teamKey, { search: data.marker }),
      );
      expect(stored.content[0]).toMatchObject({
        owner: { id: memberActors.manager.identity.user.userId },
        createdBy: { id: memberActors.manager.identity.user.userId },
      });
    });
  });
  test.describe("Regular member", () => {
    test.use({ membershipViewer: "member" });
    test("project creation controls remain hidden", async ({
      projectPage: ui,
    }) => {
      await expect(ui.heading).toBeVisible();
      await expect(ui.createButton).toHaveCount(0);
    });
  });
  test.describe("Global observer", () => {
    test.use({ superAdminViewer: true });
    test("global administration alone does not expose project creation", async ({
      projectPage: ui,
    }) => {
      await expect(ui.heading).toBeVisible();
      await expect(ui.createButton).toHaveCount(0);
    });
  });
});
