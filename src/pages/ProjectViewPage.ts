import type { Locator, Page } from "@playwright/test";

export class ProjectViewPage {
  readonly heading: Locator;
  readonly search: Locator;
  readonly board: Locator;
  readonly list: Locator;
  readonly table: Locator;
  readonly nextPage: Locator;
  readonly previousPage: Locator;
  readonly detailName: Locator;
  readonly detailDescription: Locator;
  readonly filters: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole("heading", { name: "Projects", exact: true });
    this.search = page.getByRole("textbox", {
      name: "Search projects",
      exact: true,
    });
    this.board = page.getByRole("tabpanel", { name: "Board", exact: true });
    this.list = page.getByRole("tabpanel", { name: "List", exact: true });
    this.table = this.list.getByRole("table");
    this.nextPage = page.getByRole("button", {
      name: "Next page",
      exact: true,
    });
    this.previousPage = page.getByRole("button", {
      name: "Previous page",
      exact: true,
    });
    this.detailName = page.getByRole("button", {
      name: "Edit name",
      exact: true,
    });
    this.detailDescription = page.getByRole("button", {
      name: "Edit description",
      exact: true,
    });
    this.filters = page.getByRole("button", { name: /^Filters(?: \d+)?$/ });
  }

  async open(teamKey: string): Promise<void> {
    await this.page.goto("/teams/" + encodeURIComponent(teamKey) + "/projects");
  }

  async openDetail(teamKey: string, projectKey: string): Promise<void> {
    await this.page.goto(
      "/teams/" +
        encodeURIComponent(teamKey) +
        "/projects/" +
        encodeURIComponent(projectKey),
    );
  }

  async show(view: "Board" | "List"): Promise<void> {
    await this.page.getByRole("tab", { name: view, exact: true }).click();
  }

  card(key: string): Locator {
    // Archived cards append a badge to the heading; identify the resource by its public route.
    return this.board.locator(
      'a[href$="/projects/' + encodeURIComponent(key) + '"]',
    );
  }

  projectLink(name: string): Locator {
    return this.list.getByRole("link", { name, exact: true });
  }

  async selectFilter(label: string): Promise<void> {
    await this.filters.click();
    await this.page.getByRole("button", { name: label, exact: true }).click();
    await this.page.keyboard.press("Escape");
  }

  async resetFilters(): Promise<void> {
    await this.filters.click();
    await this.page.getByRole("button", { name: "Reset", exact: true }).click();
    await this.page.keyboard.press("Escape");
  }
}
