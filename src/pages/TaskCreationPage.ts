import type { Locator, Page } from "@playwright/test";
import type { TaskPriority } from "../models/tasks/Task";

export class TaskCreationPage {
  readonly listTab: Locator;
  readonly createButton: Locator;
  readonly dialog: Locator;
  readonly form: Locator;
  readonly name: Locator;
  readonly description: Locator;
  readonly priority: Locator;
  readonly assignee: Locator;
  readonly support: Locator;
  readonly start: Locator;
  readonly due: Locator;
  readonly submit: Locator;
  readonly cancel: Locator;
  constructor(private readonly page: Page) {
    this.listTab = page.getByRole("tab", { name: "List", exact: true });
    this.createButton = page
      .locator("header")
      .getByRole("button", { name: "Create task", exact: true });
    this.dialog = page.getByRole("dialog", {
      name: "Create Task",
      exact: true,
    });
    this.form = this.dialog.getByRole("form", {
      name: "Create task",
      exact: true,
    });
    this.name = this.form.getByRole("textbox", { name: "Name", exact: true });
    this.description = this.form.getByRole("textbox", {
      name: "Description",
      exact: true,
    });
    this.priority = this.form.getByRole("combobox", {
      name: "Priority",
      exact: true,
    });
    this.assignee = this.form.getByRole("combobox", {
      name: "Assignee",
      exact: true,
    });
    this.support = this.form.getByRole("combobox", {
      name: "Support",
      exact: true,
    });
    this.start = this.form.getByRole("button", {
      name: "Planned Start",
      exact: true,
    });
    this.due = this.form.getByRole("button", {
      name: "Planned Due",
      exact: true,
    });
    this.submit = this.form.getByRole("button", {
      name: /^(Create task|Creating\.\.\.)$/,
    });
    this.cancel = this.form.getByRole("button", {
      name: "Cancel",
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
  async openCreate(): Promise<void> {
    await this.createButton.click();
  }
  async choosePriority(priority: TaskPriority): Promise<void> {
    await this.priority.click();
    const label = priority[0] + priority.slice(1).toLowerCase();
    await this.page.getByRole("option", { name: label, exact: true }).click();
  }
  async chooseMember(
    field: "assignee" | "support",
    email: string,
  ): Promise<void> {
    await this[field].click();
    await this.page
      .getByPlaceholder("Search user...", { exact: true })
      .fill(email);
    await this.page.getByRole("option").filter({ hasText: email }).click();
    await this.page
      .getByPlaceholder("Search user...", { exact: true })
      .waitFor({ state: "hidden" });
  }
  /** Uses the real picker in its displayed month, with no fixed clock or sleeps. */
  async chooseDay(field: "start" | "due", day: number): Promise<void> {
    await this[field].click();
    await this.page
      .getByRole("grid")
      .getByRole("button")
      .filter({ hasText: new RegExp("^" + day + "$") })
      .click();
    await this.page.keyboard.press("Escape");
    await this.page.getByRole("grid").waitFor({ state: "hidden" });
  }
  async fill(
    name: string,
    description: string,
    assigneeEmail: string,
  ): Promise<void> {
    await this.name.fill(name);
    await this.description.fill(description);
    await this.choosePriority("HIGH");
    await this.chooseMember("assignee", assigneeEmail);
    await this.chooseDay("start", 15);
    await this.chooseDay("due", 15);
  }
  row(name: string): Locator {
    return this.page
      .getByRole("row")
      .filter({ has: this.page.getByRole("link", { name, exact: true }) });
  }
}
