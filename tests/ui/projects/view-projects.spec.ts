import { randomUUID } from "node:crypto";
import {
  uiTest as test,
  expect,
} from "../../../src/fixtures/projectViewFixtures";

test.describe("UI project viewing", () => {
  test("board and list show persisted projects, sort by name and open reloadable details @smoke", async ({
    viewPage: ui,
    viewCatalog,
    projectData: data,
    page,
  }) => {
    for (const project of viewCatalog) {
      await expect(ui.card(project.key)).toBeVisible();
      await expect(ui.card(project.key).getByRole("heading")).toHaveText(
        project.name,
      );
      await expect(ui.card(project.key)).toContainText(project.description!);
      await expect(ui.card(project.key)).toContainText("Active");
    }
    await ui.show("List");
    for (const project of viewCatalog)
      await expect(ui.projectLink(project.name)).toBeVisible();
    const sort = ui.table.getByRole("button", {
      name: "Sort by Name",
      exact: true,
    });
    await sort.click();
    await expect(ui.table.locator("tbody").getByRole("link")).toHaveText(
      viewCatalog.map((p) => p.name).reverse(),
    );
    await expect(
      ui.table.getByRole("columnheader", { name: "Sort by Name", exact: true }),
    ).toHaveAttribute("aria-sort", "descending");
    await sort.click();
    await expect(ui.table.locator("tbody").getByRole("link")).toHaveText(
      viewCatalog.map((p) => p.name),
    );
    await expect(
      ui.table.getByRole("columnheader", { name: "Sort by Name", exact: true }),
    ).toHaveAttribute("aria-sort", "ascending");
    const project = viewCatalog[0]!;
    await ui.projectLink(project.name).click();
    await expect(page).toHaveURL(
      new RegExp("/teams/" + data.teamKey + "/projects/" + project.key + "$"),
    );
    await expect(ui.detailName).toHaveText(project.name);
    await expect(ui.detailDescription).toHaveText(project.description!);
    const header = page.locator("header").filter({ has: ui.detailName });
    await expect(header).toContainText(
      project.owner.firstName + " " + project.owner.lastName,
    );
    await expect(header).toContainText("Active");
    await page.reload();
    await expect(ui.detailName).toHaveText(project.name);
    await expect(ui.detailDescription).toHaveText(project.description!);
  });

  test("search, status and visibility filters distinguish matching, archived and empty results", async ({
    viewPage: ui,
    viewCatalog,
    projectData: data,
    projects,
    page,
  }) => {
    const alpha = viewCatalog[0]!,
      beta = viewCatalog[1]!,
      archived = viewCatalog[2]!;
    // Prepare archived data only to verify read filters; the archive workflow is a later checkpoint.
    expect((await projects.archive(data.teamKey, archived.key)).status()).toBe(
      204,
    );
    await page.reload();
    await expect(ui.card(alpha.key)).toBeVisible();
    await expect(ui.card(archived.key)).toHaveCount(0);
    await ui.selectFilter("Archived");
    await expect(ui.card(archived.key)).toBeVisible();
    await expect(ui.card(alpha.key)).toHaveCount(0);
    await ui.selectFilter("All");
    for (const project of viewCatalog)
      await expect(ui.card(project.key)).toBeVisible();
    await ui.resetFilters();
    await expect(ui.card(archived.key)).toHaveCount(0);
    await ui.search.fill(alpha.name.toUpperCase());
    await expect(ui.card(alpha.key)).toBeVisible();
    await expect(ui.card(beta.key)).toHaveCount(0);
    await ui.search.fill("NEBULA");
    await expect(ui.card(beta.key)).toBeVisible();
    await expect(ui.card(alpha.key)).toHaveCount(0);
    await ui.search.fill("missing-" + randomUUID());
    await expect(
      page.getByRole("heading", { name: "No matching projects", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Clear filters", exact: true })
      .click();
    await expect(ui.search).toHaveValue("");
    await expect(ui.card(alpha.key)).toBeVisible();
    await expect(ui.card(beta.key)).toBeVisible();
    await ui.selectFilter("Completed");
    await expect(
      page.getByRole("heading", { name: "No matching projects", exact: true }),
    ).toBeVisible();
    await ui.resetFilters();
    await expect(ui.card(alpha.key)).toBeVisible();
  });

  test.describe("Pagination", () => {
    test.use({ viewSeedCount: 13 });
    test("board/list pagination, page size and searching from a later page preserve the right records", async ({
      viewPage: ui,
      viewCatalog,
      page,
    }) => {
      await expect(ui.board.getByRole("link")).toHaveCount(12);
      await expect(ui.previousPage).toBeDisabled();
      await expect(
        page.getByText("Showing 1–12 of 13", { exact: true }),
      ).toBeVisible();
      await ui.nextPage.click();
      await expect(ui.board.getByRole("link")).toHaveCount(1);
      await expect(ui.nextPage).toBeDisabled();
      await expect(
        page.getByText("Showing 13–13 of 13", { exact: true }),
      ).toBeVisible();
      await ui.previousPage.click();
      await expect(ui.board.getByRole("link")).toHaveCount(12);
      await ui.show("List");
      await expect(ui.table.locator("tbody").getByRole("link")).toHaveCount(10);
      await ui.nextPage.click();
      await expect(ui.table.locator("tbody").getByRole("link")).toHaveCount(3);
      const target = viewCatalog[0]!;
      await ui.search.fill(target.name);
      await expect(ui.projectLink(target.name)).toBeVisible();
      await expect(ui.table.locator("tbody").getByRole("link")).toHaveCount(1);
      await expect(ui.nextPage).toHaveCount(0);
      await ui.search.fill("");
      await expect(ui.table.locator("tbody").getByRole("link")).toHaveCount(10);
      await expect(
        page.getByText("Showing 1–10 of 13", { exact: true }),
      ).toBeVisible();
      await page
        .getByRole("combobox", { name: "Rows per page", exact: true })
        .click();
      await page.getByRole("option", { name: "20", exact: true }).click();
      await expect(ui.table.locator("tbody").getByRole("link")).toHaveCount(13);
      await expect(ui.nextPage).toHaveCount(0);
    });
  });

  test.describe("Empty workspace", () => {
    test.use({ viewSeedCount: 0 });
    test("board and list show the empty state without pagination", async ({
      viewPage: ui,
      page,
    }) => {
      for (const view of ["Board", "List"] as const) {
        await ui.show(view);
        await expect(
          page.getByRole("heading", { name: "No projects yet", exact: true }),
        ).toBeVisible();
        await expect(ui.nextPage).toHaveCount(0);
        await expect(
          page.getByRole("heading", {
            name: "No matching projects",
            exact: true,
          }),
        ).toHaveCount(0);
      }
    });
  });

  test("a simulated list failure displays recovery and retries against the real server", async ({
    viewPage: ui,
    viewCatalog,
    projectData: data,
    page,
  }) => {
    const endpoint = (url: URL) =>
      url.pathname === "/api/teams/" + data.teamKey + "/projects";
    let failures = 0;
    await page.route(endpoint, async (route) => {
      if (route.request().method() !== "GET") return route.continue();
      failures++;
      await route.fulfill({
        status: 503,
        json: { message: "Simulated project list failure" },
      });
    });
    await page.reload();
    // The application retries failed reads itself before showing its recovery state.
    await expect(
      page.getByRole("heading", {
        name: "Projects could not be loaded",
        exact: true,
      }),
    ).toBeVisible({ timeout: 15_000 });
    expect(failures).toBeGreaterThan(0);
    await expect(
      page.getByRole("heading", { name: "No projects yet", exact: true }),
    ).toHaveCount(0);
    await page.unroute(endpoint);
    await page.getByRole("button", { name: "Retry", exact: true }).click();
    for (const project of viewCatalog)
      await expect(ui.card(project.key)).toBeVisible();
    await expect(
      page.getByRole("heading", {
        name: "Projects could not be loaded",
        exact: true,
      }),
    ).toHaveCount(0);
  });

  test("unknown and wrong-team project URLs display unavailable state without exposing details", async ({
    viewPage: ui,
    projectData: data,
    teamData,
    page,
  }) => {
    await ui.openDetail(
      data.teamKey,
      "MISSING" + randomUUID().replaceAll("-", ""),
    );
    await expect(
      page.getByRole("heading", { name: "Project not found", exact: true }),
    ).toBeVisible({ timeout: 15_000 });
    await expect(ui.detailName).toHaveCount(0);
    const other = await teamData.createTeam();
    const foreign = await data.createProject(
      data.payload(),
      undefined,
      other.key,
    );
    await ui.openDetail(data.teamKey, foreign.key);
    await expect(
      page.getByRole("heading", { name: "Project not found", exact: true }),
    ).toBeVisible({ timeout: 15_000 });
    await expect(ui.detailName).toHaveCount(0);
    await expect(page.getByText(foreign.name, { exact: true })).toHaveCount(0);
  });

  test.describe("Team administrator", () => {
    test.use({ membershipViewer: "manager" });
    test("a global USER with team ADMIN membership can browse and read project metadata", async ({
      viewPage: ui,
      viewCatalog,
      projectData: data,
    }) => {
      const project = viewCatalog[0]!;
      await expect(ui.card(project.key)).toBeVisible();
      await ui.show("List");
      await expect(ui.projectLink(project.name)).toBeVisible();
      await ui.openDetail(data.teamKey, project.key);
      await expect(ui.detailName).toHaveText(project.name);
      await expect(ui.detailDescription).toHaveText(project.description!);
    });
  });

  test.describe("Regular member", () => {
    test.use({ membershipViewer: "member" });
    test("can browse and read active details without management controls", async ({
      viewPage: ui,
      viewCatalog,
      page,
    }) => {
      const project = viewCatalog[0]!;
      await expect(ui.card(project.key)).toBeVisible();
      await ui.filters.click();
      await expect(
        page.getByRole("button", { name: "Visibility", exact: true }),
      ).toHaveCount(0);
      await page.keyboard.press("Escape");
      await ui.card(project.key).click();
      await expect(ui.detailName).toHaveText(project.name);
      await expect(ui.detailName).toHaveAttribute("aria-disabled", "true");
      await expect(ui.detailDescription).toHaveAttribute(
        "aria-disabled",
        "true",
      );
      await expect(
        page.getByRole("button", { name: "Archive project", exact: true }),
      ).toHaveCount(0);
      await page.reload();
      await expect(ui.detailName).toHaveText(project.name);
    });
  });

  test.describe("Global observer", () => {
    test.use({ superAdminViewer: true });
    test("can browse and directly read another team's projects without membership", async ({
      viewPage: ui,
      viewCatalog,
      projectData: data,
    }) => {
      const project = viewCatalog[0]!;
      await expect(ui.card(project.key)).toBeVisible();
      await ui.show("List");
      await expect(ui.projectLink(project.name)).toBeVisible();
      await ui.openDetail(data.teamKey, project.key);
      await expect(ui.detailName).toHaveText(project.name);
      await expect(ui.detailDescription).toHaveText(project.description!);
    });
  });
});
