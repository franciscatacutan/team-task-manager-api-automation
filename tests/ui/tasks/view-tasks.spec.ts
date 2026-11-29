import { randomUUID } from "node:crypto";
import { uiTest as test, expect } from "../../../src/fixtures/taskViewFixtures";

test.describe("UI task viewing", () => {
  test("list and status board show persisted tasks and open reloadable details @smoke", async ({
    taskViewPage: ui,
    taskCatalog: c,
    taskData: data,
    page,
  }) => {
    for (const task of c) {
      await expect(ui.row(task)).toBeVisible();
      await expect(ui.row(task)).toContainText(task.description!);
    }
    const ordered = [...c]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((t) => t.name);
    const names = ui.table.locator("tbody").getByRole("link");
    const sort = ui.table.getByRole("button", {
      name: "Sort by Name",
      exact: true,
    });
    await sort.click();
    await expect(names).toHaveText([...ordered].reverse());
    await sort.click();
    await expect(names).toHaveText(ordered);
    await ui.show("Board");
    for (const task of c)
      await expect(
        ui.board
          .locator('[data-board-status="' + task.status + '"]')
          .getByRole("button", {
            name: "Open task #" + task.taskNumber + ": " + task.name,
            exact: true,
          }),
      ).toBeVisible();
    await ui.card(c[0]!).click();
    const modal = page.getByRole("dialog", {
      name: "Task #" + c[0]!.taskNumber,
      exact: true,
    });
    await expect(
      modal.getByRole("button", { name: "Edit name", exact: true }),
    ).toHaveText(c[0]!.name);
    await expect(
      modal.getByRole("button", { name: "Edit description", exact: true }),
    ).toHaveText(c[0]!.description!);
    await page.keyboard.press("Escape");
    await expect(modal).toBeHidden();
    await ui.show("List");
    await ui.row(c[1]!).getByRole("link").click();
    await expect(page).toHaveURL(
      new RegExp(
        "/teams/" +
          data.teamKey +
          "/projects/" +
          data.projectKey +
          "/tasks/" +
          c[1]!.taskNumber +
          "$",
      ),
    );
    await expect(ui.detailName).toHaveText(c[1]!.name);
    await expect(ui.detailDescription).toHaveText(c[1]!.description!);
    await page.reload();
    await expect(ui.detailName).toHaveText(c[1]!.name);
  });
  test("search, populated filters and assignee selection preserve the matching task set", async ({
    taskViewPage: ui,
    taskCatalog: c,
    memberActors,
    page,
  }) => {
    const links = ui.table.locator("tbody").getByRole("link");
    await ui.filter("In Progress");
    await expect(links).toHaveText([c[1]!.name]);
    await ui.filter("Done");
    await expect(links).toHaveCount(2);
    await expect(ui.row(c[2]!)).toBeVisible();
    await ui.filter("High");
    await expect(links).toHaveText([c[1]!.name]);
    await ui.reset();
    await expect(links).toHaveCount(4);
    await ui.chooseAssignee(memberActors.first.credentials.email);
    await expect(links).toHaveCount(2);
    await expect(ui.row(c[0]!)).toBeVisible();
    await expect(ui.row(c[2]!)).toBeVisible();
    await page.reload();
    await expect(links).toHaveCount(2);
    await expect(ui.assignee).toContainText("MemberOne");
    // Assignee selection is separate from the popover's active-option chips.
    await ui.assignee.click();
    await page
      .getByRole("option", { name: "All assignees", exact: true })
      .click();
    await page
      .getByPlaceholder("Search user...", { exact: true })
      .waitFor({ state: "hidden" });
    await expect(links).toHaveCount(4);
    await ui.filter("Overdue only");
    await expect(links).toHaveText([c[1]!.name]);
    await ui.reset();
    await expect(links).toHaveCount(4);
    await ui.search.fill("  NEBULA  ");
    await expect(links).toHaveText([c[1]!.name]);
    await ui.search.fill("MISSING-" + randomUUID());
    await expect(
      page.getByRole("heading", { name: "No matching tasks", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Clear filters", exact: true })
      .click();
    await expect(ui.search).toHaveValue("");
    await expect(links).toHaveCount(4);
  });
  test.describe("Pagination", () => {
    test.use({ taskSeedCount: 15 });
    test("list pages, page size, search reset and board incremental loading preserve all identities", async ({
      taskViewPage: ui,
      taskCatalog: c,
      page,
    }) => {
      const links = ui.table.locator("tbody").getByRole("link");
      await expect(links).toHaveCount(10);
      await expect(ui.previous).toBeDisabled();
      const first = await links.allTextContents();
      await ui.next.click();
      await expect(links).toHaveCount(5);
      const second = await links.allTextContents();
      expect([...first, ...second].sort()).toEqual(c.map((t) => t.name).sort());
      expect(new Set([...first, ...second]).size).toBe(15);
      await expect(ui.next).toBeDisabled();
      await ui.search.fill(c[0]!.name);
      await expect(links).toHaveText([c[0]!.name]);
      await ui.search.fill("");
      await expect(links).toHaveCount(10);
      await expect(ui.previous).toBeDisabled();
      await page
        .getByRole("combobox", { name: "Rows per page", exact: true })
        .click();
      await page.getByRole("option", { name: "20", exact: true }).click();
      await expect(links).toHaveCount(15);
      await ui.show("Board");
      const todo = ui.board.locator('[data-board-status="TODO"]');
      const cards = todo.getByRole("button", { name: /^Open task #/ });
      await expect(cards).toHaveCount(10);
      // Focusing may scroll the column and start automatic loading; Enter also supports explicit loading.
      await todo
        .getByRole("button", { name: "Load more tasks", exact: true })
        .focus();
      await page.keyboard.press("Enter");
      await expect(cards).toHaveCount(12);
      expect((await cards.allTextContents()).sort()).toEqual(
        c
          .filter((t) => t.status === "TODO")
          .map((t) => t.name)
          .sort(),
      );
      await expect(
        todo.getByRole("button", { name: "Load more tasks", exact: true }),
      ).toHaveCount(0);
    });
  });
  test.describe("Empty project", () => {
    test.use({ taskSeedCount: 0 });
    test("distinguishes an empty list and empty board columns without pagination", async ({
      taskViewPage: ui,
      page,
    }) => {
      await expect(
        page.getByRole("heading", { name: "No tasks yet", exact: true }),
      ).toBeVisible();
      await expect(ui.next).toHaveCount(0);
      await ui.show("Board");
      await expect(
        ui.board.getByText("No tasks in to do.", { exact: true }),
      ).toBeVisible();
      await expect(
        ui.board.getByRole("button", { name: /^Open task #/ }),
      ).toHaveCount(0);
      await expect(ui.next).toHaveCount(0);
    });
  });
  test("a simulated list failure shows recovery and retries against the real API", async ({
    taskViewPage: ui,
    taskCatalog: c,
    taskData: data,
    page,
  }) => {
    const endpoint = (url: URL) =>
      url.pathname ===
      "/api/teams/" + data.teamKey + "/projects/" + data.projectKey + "/tasks";
    let failures = 0;
    await page.route(endpoint, async (route) => {
      if (route.request().method() !== "GET") return route.continue();
      failures++;
      await route.fulfill({
        status: 503,
        json: { message: "Simulated task list failure" },
      });
    });
    await page.reload();
    const error = page
      .getByRole("alert")
      .filter({ hasText: "Unable to load tasks. Please try again." });
    await expect(error).toBeVisible({ timeout: 15_000 });
    await expect(
      page.getByRole("heading", { name: "No tasks yet", exact: true }),
    ).toHaveCount(0);
    expect(failures).toBeGreaterThan(0);
    await page.unroute(endpoint);
    await error.getByRole("button", { name: "Retry", exact: true }).click();
    for (const task of c) await expect(ui.row(task)).toBeVisible();
    await expect(error).toHaveCount(0);
  });
  test("invalid, missing and wrong-project details hide data; temporary detail errors can recover", async ({
    taskViewPage: ui,
    taskCatalog: c,
    taskData: data,
    projectData,
    teamData,
    page,
  }) => {
    // Three independent read-error cycles share this scenario's setup and cleanup.
    test.setTimeout(45_000);
    await ui.openDetail(data.teamKey, data.projectKey, 0);
    await expect(
      page.getByRole("heading", { name: "Invalid task", exact: true }),
    ).toBeVisible();
    await ui.openDetail(data.teamKey, data.projectKey, 999999);
    await expect(
      page.getByRole("heading", { name: "Task unavailable", exact: true }),
    ).toBeVisible({ timeout: 15_000 });
    await expect(ui.detailName).toHaveCount(0);
    const team = await teamData.createTeam();
    const foreign = await projectData.createProject(
      projectData.payload(),
      undefined,
      team.key,
    );
    await ui.openDetail(data.teamKey, foreign.key, c[0]!.taskNumber);
    await expect(
      page.getByRole("heading", { name: "Task unavailable", exact: true }),
    ).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(c[0]!.name, { exact: true })).toHaveCount(0);
    const endpoint = (url: URL) =>
      url.pathname ===
      "/api/teams/" +
        data.teamKey +
        "/projects/" +
        data.projectKey +
        "/tasks/" +
        c[0]!.taskNumber;
    await page.route(endpoint, (route) =>
      route.fulfill({
        status: 503,
        json: { message: "Simulated detail failure" },
      }),
    );
    await ui.openDetail(data.teamKey, data.projectKey, c[0]!.taskNumber);
    const error = page
      .getByRole("alert")
      .filter({ hasText: "Unable to load task. Please try again." });
    await expect(error).toBeVisible({ timeout: 15_000 });
    await expect(ui.detailName).toHaveCount(0);
    await page.unroute(endpoint);
    await error.getByRole("button", { name: "Retry", exact: true }).click();
    await expect(ui.detailName).toHaveText(c[0]!.name);
  });
  test("owner can browse archived history and reload read-only task details", async ({
    taskViewPage: ui,
    taskCatalog: c,
    taskData: data,
    tasks,
    page,
  }) => {
    const task = c[3]!;
    expect(
      (
        await tasks.archive(data.teamKey, data.projectKey, task.taskNumber)
      ).status(),
    ).toBe(204);
    await page.reload();
    await expect(ui.row(task)).toHaveCount(0);
    await ui.filter("Archived");
    await expect(ui.table.locator("tbody").getByRole("link")).toHaveText([
      task.name,
    ]);
    await ui.row(task).getByRole("link").click();
    await expect(ui.detailName).toHaveText(task.name);
    await expect(ui.detailName).toHaveAttribute("aria-disabled", "true");
    await expect(
      page.getByRole("button", { name: "Archive task", exact: true }),
    ).toHaveCount(0);
    await expect(ui.metadata.getByRole("combobox")).toHaveCount(0);
    await page.reload();
    await expect(ui.detailName).toHaveText(task.name);
    await expect(ui.detailName).toHaveAttribute("aria-disabled", "true");
  });
  test.describe("Team administrator", () => {
    test.use({ membershipViewer: "manager" });
    test("a global USER with team ADMIN membership can read active and archived tasks", async ({
      taskViewPage: ui,
      taskCatalog: c,
      taskData: data,
      tasks,
      page,
    }) => {
      await expect(ui.row(c[0]!)).toBeVisible();
      expect(
        (
          await tasks.archive(data.teamKey, data.projectKey, c[0]!.taskNumber)
        ).status(),
      ).toBe(204);
      await page.reload();
      await ui.filter("Archived");
      await expect(ui.row(c[0]!)).toBeVisible();
      await ui.row(c[0]!).getByRole("link").click();
      await expect(ui.detailName).toHaveText(c[0]!.name);
      await expect(ui.detailName).toHaveAttribute("aria-disabled", "true");
    });
  });
  test.describe("Regular member", () => {
    test.use({ membershipViewer: "member" });
    test("can read unassigned active tasks without management controls and cannot open archived history", async ({
      taskViewPage: ui,
      taskCatalog: c,
      taskData: data,
      tasks,
      page,
    }) => {
      await expect(ui.row(c[3]!)).toBeVisible();
      await ui.filters.click();
      await expect(
        page.getByRole("button", { name: "Visibility", exact: true }),
      ).toHaveCount(0);
      await page.keyboard.press("Escape");
      await page
        .locator('[data-slot="popover-content"]')
        .waitFor({ state: "hidden" });
      await ui.row(c[3]!).getByRole("link").click();
      await expect(ui.detailName).toHaveText(c[3]!.name);
      await expect(ui.detailName).toHaveAttribute("aria-disabled", "true");
      await expect(
        page.getByRole("button", { name: "Archive task", exact: true }),
      ).toHaveCount(0);
      expect(
        (
          await tasks.archive(data.teamKey, data.projectKey, c[3]!.taskNumber)
        ).status(),
      ).toBe(204);
      await page.reload();
      await expect(
        page.getByRole("heading", { name: "Task unavailable", exact: true }),
      ).toBeVisible({ timeout: 15_000 });
      await expect(ui.detailName).toHaveCount(0);
    });
  });
  test.describe("Global observer", () => {
    test.use({ superAdminViewer: true });
    test("can read another team's active and archived tasks without mutation controls", async ({
      taskViewPage: ui,
      taskCatalog: c,
      taskData: data,
      tasks,
      page,
    }) => {
      await expect(ui.row(c[0]!)).toBeVisible();
      await ui.row(c[0]!).getByRole("link").click();
      await expect(ui.detailName).toHaveText(c[0]!.name);
      await expect(ui.detailName).toHaveAttribute("aria-disabled", "true");
      expect(
        (
          await tasks.archive(data.teamKey, data.projectKey, c[0]!.taskNumber)
        ).status(),
      ).toBe(204);
      await page.reload();
      await expect(ui.detailName).toHaveText(c[0]!.name);
      await expect(
        page.getByRole("button", { name: "Archive task", exact: true }),
      ).toHaveCount(0);
      await expect(ui.metadata.getByRole("combobox")).toHaveCount(0);
    });
  });
});
