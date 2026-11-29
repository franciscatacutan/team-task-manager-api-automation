import {
  uiTest as test,
  expect,
} from "../../../src/fixtures/projectUpdateFixtures";
import {
  assertProject,
  assertProjects,
} from "../../../src/assertions/projectAssertions";
import { ProjectViewPage } from "../../../src/pages/ProjectViewPage";

test.describe("UI project updates", () => {
  test("owner edits name/description, clears description and sees persisted changes in details/list @smoke", async ({
    updatePage: ui,
    editableProject: before,
    projectData: data,
    projects,
    page,
  }) => {
    const name = data.name("Renamed project");
    await ui.edit("name", "  " + name + "  ");
    await expect(ui.name).toHaveText(name);
    await ui.edit("description", "  Updated project purpose  ");
    await expect(ui.description).toHaveText("Updated project purpose");
    await ui.edit("description", "   ");
    expect(
      (await assertProject(await projects.getProject(data.teamKey, before.key)))
        .description,
    ).toBe("");
    await ui.edit("description", "Final project purpose");
    await page.reload();
    await expect(ui.name).toHaveText(name);
    await expect(ui.description).toHaveText("Final project purpose");
    const stored = await assertProject(
      await projects.getProject(data.teamKey, before.key),
    );
    expect(stored).toMatchObject({
      owner: before.owner,
      createdBy: before.createdBy,
      name,
      description: "Final project purpose",
    });
    const list = new ProjectViewPage(page);
    await list.open(data.teamKey);
    await expect(list.card(before.key)).toContainText(name);
    await expect(list.card(before.key)).toContainText("Final project purpose");
  });

  test("inline validation, length limits, cancellation and duplicate feedback preserve data until saved", async ({
    updatePage: ui,
    editableProject: before,
    projectData: data,
    projects,
  }) => {
    const input = await ui.beginEdit("name");
    await input.fill("   ");
    await expect(
      ui.header.getByRole("button", { name: "Save", exact: true }),
    ).toBeDisabled();
    await expect(input).toHaveAttribute("maxlength", "100");
    await input.fill("N".repeat(101));
    await expect(input).toHaveValue("N".repeat(100));
    await ui.header
      .getByRole("button", { name: "Cancel", exact: true })
      .click();
    await expect(ui.name).toHaveText(before.name);
    const description = await ui.beginEdit("description");
    await expect(description).toHaveAttribute("maxlength", "2000");
    await description.fill("D".repeat(2001));
    await expect(description).toHaveValue("D".repeat(2000));
    await description.press("Escape");
    await expect(ui.description).toHaveText(before.description!);
    const duplicate = await data.createProject();
    await (await ui.beginEdit("name")).fill(duplicate.name.toUpperCase());
    await ui.saveField();
    await expect(ui.header.getByRole("alert")).toContainText(
      "Project name already exists in this team",
    );
    await expect(ui.nameInput()).toHaveValue(duplicate.name.toUpperCase());
    expect(
      (await assertProject(await projects.getProject(data.teamKey, before.key)))
        .name,
    ).toBe(before.name);
    // Inline editing accepts any trimmed, nonblank name; creation's three-character rule is separate.
    await ui.nameInput().fill("X");
    await ui.header
      .getByRole("button", { name: "Retry save", exact: true })
      .click();
    await expect(ui.name).toHaveText("X");
    expect(
      (await assertProject(await projects.getProject(data.teamKey, before.key)))
        .name,
    ).toBe("X");
  });

  test("due-date changes support cancellation/reset, editing and explicit clearing", async ({
    updatePage: ui,
    editableProject: before,
    projectData: data,
    projects,
    page,
  }) => {
    await ui.openDueDate();
    await expect(ui.saveDueDate).toBeDisabled();
    await ui.chooseDay(15);
    await ui.saveDueDate.click();
    await expect(ui.dueDialog).toBeHidden();
    expect(
      (
        await assertProject(await projects.getProject(data.teamKey, before.key))
      ).plannedDueDay?.endsWith("-15"),
    ).toBe(true);
    await ui.openDueDate();
    await ui.chooseDay(16);
    await ui.dueDialog
      .getByRole("button", { name: "Cancel", exact: true })
      .click();
    await ui.openDueDate();
    await expect(ui.saveDueDate).toBeDisabled();
    await ui.chooseDay(16);
    await ui.saveDueDate.click();
    await expect(ui.dueDialog).toBeHidden();
    expect(
      (
        await assertProject(await projects.getProject(data.teamKey, before.key))
      ).plannedDueDay?.endsWith("-16"),
    ).toBe(true);
    await page.reload();
    await ui.openDueDate();
    await ui.dueDialog
      .getByRole("button", { name: "Clear due date", exact: true })
      .click();
    await ui.saveDueDate.click();
    await expect(ui.dueDialog).toBeHidden();
    expect(
      await assertProject(await projects.getProject(data.teamKey, before.key)),
    ).toMatchObject({ plannedDueDate: null, plannedDueDay: null });
    await page.reload();
    await expect(
      ui.header.getByRole("button", { name: "Set due date", exact: true }),
    ).toBeVisible();
  });

  test("status transitions persist, reset completion metadata on reopening and refresh populated filters", async ({
    updatePage: ui,
    editableProject: before,
    projectData: data,
    projects,
    page,
  }) => {
    for (const [label, status] of [
      ["On Hold", "ON_HOLD"],
      ["Completed", "COMPLETED"],
      ["Active", "ACTIVE"],
      ["Completed", "COMPLETED"],
      ["On Hold", "ON_HOLD"],
      ["Active", "ACTIVE"],
    ] as const) {
      await ui.changeStatus(label);
      await expect(ui.status).toContainText(label);
      const stored = await assertProject(
        await projects.getProject(data.teamKey, before.key),
      );
      expect(stored.status).toBe(status);
      if (status === "COMPLETED") {
        expect(stored.completedBy?.id).toBe(before.owner.id);
        expect(stored.actualCompletionDate).not.toBeNull();
        await expect(
          page.getByRole("alertdialog", {
            name: "Complete project?",
            exact: true,
          }),
        ).toHaveCount(0);
      } else
        expect(stored).toMatchObject({
          completedBy: null,
          actualCompletionDate: null,
        });
      expect(
        (
          await assertProjects(
            await projects.list(data.teamKey, { status: [status] }),
          )
        ).content.map((p) => p.key),
      ).toEqual([before.key]);
    }
    await ui.changeStatus("On Hold");
    await expect(ui.status).toContainText("On Hold");
    const list = new ProjectViewPage(page);
    await list.open(data.teamKey);
    await list.selectFilter("On Hold");
    await expect(list.card(before.key)).toBeVisible();
    await list.resetFilters();
    await list.selectFilter("Completed");
    await expect(
      page.getByRole("heading", { name: "No matching projects", exact: true }),
    ).toBeVisible();
    await ui.open(data.teamKey, before.key);
    await ui.changeStatus("Completed");
    await expect(ui.status).toContainText("Completed");
    await list.open(data.teamKey);
    await list.selectFilter("Completed");
    await expect(list.card(before.key)).toBeVisible();
    await page.reload();
    // Wait for authentication/data bootstrap before client-side navigation after a full reload.
    await expect(list.card(before.key)).toBeVisible();
    await list.card(before.key).click();
    await expect(ui.status).toContainText("Completed");
  });

  test("a simulated inline save failure retains its draft and the real retry blocks duplicate submission", async ({
    updatePage: ui,
    editableProject: before,
    projectData: data,
    projects,
    page,
  }) => {
    const name = data.name("Retry edit");
    let attempts = 0,
      release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(
      (url) =>
        url.pathname ===
        "/api/teams/" + data.teamKey + "/projects/" + before.key,
      async (route) => {
        if (route.request().method() !== "PATCH") return route.continue();
        attempts++;
        if (attempts === 1)
          return route.fulfill({
            status: 503,
            json: { message: "Simulated project edit failure" },
          });
        await gate;
        await route.continue();
      },
    );
    try {
      await (await ui.beginEdit("name")).fill(name);
      await ui.saveField();
      await expect(ui.header.getByRole("alert")).toBeVisible();
      await expect(ui.nameInput()).toHaveValue(name);
      expect(
        (
          await assertProject(
            await projects.getProject(data.teamKey, before.key),
          )
        ).name,
      ).toBe(before.name);
      await ui.header
        .getByRole("button", { name: "Retry save", exact: true })
        .click();
      await expect.poll(() => attempts).toBe(2);
      await expect(ui.nameInput()).toBeDisabled();
      await expect(
        ui.header.getByRole("button", { name: "Saving...", exact: true }),
      ).toBeDisabled();
      await expect(
        ui.header.getByRole("button", { name: "Cancel", exact: true }),
      ).toBeDisabled();
      release();
      await expect(ui.name).toHaveText(name);
      expect(attempts).toBe(2);
      expect(
        (
          await assertProject(
            await projects.getProject(data.teamKey, before.key),
          )
        ).name,
      ).toBe(name);
    } finally {
      release();
    }
  });

  test("temporary due-date and status failures retain state and retry against the real server", async ({
    updatePage: ui,
    editableProject: before,
    projectData: data,
    projects,
    page,
  }) => {
    let dueFailed = false,
      statusFailed = false;
    const endpoint = "/api/teams/" + data.teamKey + "/projects/" + before.key;
    await page.route(
      (url) =>
        url.pathname === endpoint || url.pathname === endpoint + "/status",
      async (route) => {
        if (route.request().method() !== "PATCH") return route.continue();
        const status = new URL(route.request().url()).pathname.endsWith(
          "/status",
        );
        if ((status && !statusFailed) || (!status && !dueFailed)) {
          if (status) statusFailed = true;
          else dueFailed = true;
          return route.fulfill({
            status: 503,
            json: { message: "Simulated project update failure" },
          });
        }
        await route.continue();
      },
    );
    await ui.openDueDate();
    await ui.chooseDay(15);
    await ui.saveDueDate.click();
    await expect(ui.dueDialog.getByRole("alert")).toBeVisible();
    await expect(ui.dueDate).not.toContainText("No due date");
    expect(
      (await assertProject(await projects.getProject(data.teamKey, before.key)))
        .plannedDueDate,
    ).toBeNull();
    await ui.saveDueDate.click();
    await expect(ui.dueDialog).toBeHidden();
    expect(
      (
        await assertProject(await projects.getProject(data.teamKey, before.key))
      ).plannedDueDay?.endsWith("-15"),
    ).toBe(true);
    await ui.changeStatus("On Hold");
    await expect(ui.header.getByRole("alert")).toBeVisible();
    await expect(ui.status).toContainText("Active");
    expect(
      (await assertProject(await projects.getProject(data.teamKey, before.key)))
        .status,
    ).toBe("ACTIVE");
    await ui.changeStatus("On Hold");
    await expect(ui.status).toContainText("On Hold");
    expect(
      (await assertProject(await projects.getProject(data.teamKey, before.key)))
        .status,
    ).toBe("ON_HOLD");
  });

  test.describe("Team administrator", () => {
    test.use({ membershipViewer: "manager" });
    test("a global USER with team ADMIN membership updates details/due/status while ownership stays intact", async ({
      updatePage: ui,
      editableProject: before,
      projectData: data,
      projects,
      memberActors,
    }) => {
      const name = data.name("Manager edited");
      await ui.edit("name", name);
      await ui.openDueDate();
      await ui.chooseDay(15);
      await ui.saveDueDate.click();
      await expect(ui.dueDialog).toBeHidden();
      await ui.changeStatus("Completed");
      await expect(ui.status).toContainText("Completed");
      expect(
        await assertProject(
          await projects.getProject(data.teamKey, before.key),
        ),
      ).toMatchObject({
        name,
        status: "COMPLETED",
        owner: before.owner,
        createdBy: before.createdBy,
        completedBy: { id: memberActors.manager.identity.user.userId },
      });
    });
  });

  for (const viewer of ["member", "observer"] as const) {
    test.describe(viewer, () => {
      test.use(
        viewer === "member"
          ? { membershipViewer: "member" }
          : { superAdminViewer: true },
      );
      test("can read but cannot access edit, due-date or status controls", async ({
        updatePage: ui,
        editableProject: before,
      }) => {
        await expect(ui.name).toHaveText(before.name);
        await expect(ui.name).toHaveAttribute("aria-disabled", "true");
        await expect(ui.description).toHaveAttribute("aria-disabled", "true");
        await expect(ui.status).toHaveCount(0);
        await expect(
          ui.header.getByRole("button", { name: /^(Set|Edit) due date$/ }),
        ).toHaveCount(0);
      });
    });
  }
});
