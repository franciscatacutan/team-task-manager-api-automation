import type { Locator, Page } from "@playwright/test";
import type { Task } from "../models/tasks/Task";

export class TaskViewPage {
  readonly search: Locator;
  readonly list: Locator;
  readonly board: Locator;
  readonly table: Locator;
  readonly filters: Locator;
  readonly next: Locator;
  readonly previous: Locator;
  readonly detailName: Locator;
  readonly detailDescription: Locator;
  readonly assignee: Locator;
  readonly metadata: Locator;
  constructor(private readonly page: Page) {
    this.metadata = page
      .getByRole("heading", { name: "Details", exact: true })
      .locator("xpath=ancestor::section[1]");
    this.search = page.getByRole("textbox", {
      name: "Search tasks",
      exact: true,
    });
    this.list = page.getByRole("tabpanel", { name: "List", exact: true });
    this.board = page.getByRole("tabpanel", { name: "Board", exact: true });
    this.table = this.list.getByRole("table");
    this.filters = page.getByRole("button", { name: /^Filters(?: \d+)?$/ });
    this.next = page.getByRole("button", { name: "Next page", exact: true });
    this.previous = page.getByRole("button", {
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
    this.assignee = page.getByRole("combobox", {
      name: "Filter by assignee",
      exact: true,
    });
  }
  async open(teamKey: string, projectKey: string): Promise<void> {
    await this.page.goto(
      "/teams/" +
        encodeURIComponent(teamKey) +
        "/projects/" +
        encodeURIComponent(projectKey) +
        "?view=list",
    );
  }
  async openDetail(
    teamKey: string,
    projectKey: string,
    number: number,
  ): Promise<void> {
    await this.page.goto(
      "/teams/" +
        encodeURIComponent(teamKey) +
        "/projects/" +
        encodeURIComponent(projectKey) +
        "/tasks/" +
        number,
    );
    await this.page
      .getByRole("button", { name: /^Open user menu for / })
      .waitFor({ state: "visible" });
  }
  async show(view: "Board" | "List"): Promise<void> {
    await this.page.getByRole("tab", { name: view, exact: true }).click();
  }
  row(task: Pick<Task, "name">): Locator {
    return this.list.getByRole("row").filter({
      has: this.page.getByRole("link", { name: task.name, exact: true }),
    });
  }
  card(task: Pick<Task, "name" | "taskNumber">): Locator {
    return this.board.getByRole("button", {
      name: "Open task #" + task.taskNumber + ": " + task.name,
      exact: true,
    });
  }
  async filter(label: string): Promise<void> {
    await this.filters.click();
    await this.page.getByRole("button", { name: label, exact: true }).click();
    await this.page.keyboard.press("Escape");
    await this.page
      .locator('[data-slot="popover-content"]')
      .waitFor({ state: "hidden" });
  }
  async reset(): Promise<void> {
    await this.filters.click();
    await this.page.getByRole("button", { name: "Reset", exact: true }).click();
    await this.page.keyboard.press("Escape");
    await this.page
      .locator('[data-slot="popover-content"]')
      .waitFor({ state: "hidden" });
  }
  async chooseAssignee(email: string): Promise<void> {
    await this.assignee.click();
    const input = this.page.getByPlaceholder("Search user...", { exact: true });
    await input.fill(email);
    await this.page.getByRole("option").filter({ hasText: email }).click();
    await input.waitFor({ state: "hidden" });
  }
}
