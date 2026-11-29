import type { Locator, Page } from "@playwright/test";

export class ProjectCreationPage {
  readonly heading: Locator;
  readonly createButton: Locator;
  readonly dialog: Locator;
  readonly form: Locator;
  readonly name: Locator;
  readonly description: Locator;
  readonly dueDate: Locator;
  readonly submit: Locator;
  constructor(private readonly page: Page) {
    this.heading = page.getByRole("heading", { name: "Projects", exact: true });
    // Use the nearest section so the enclosing workspace does not include the empty-state action.
    this.createButton = this.heading
      .locator("xpath=ancestor::section[1]")
      .getByRole("button", { name: "Create project", exact: true });
    this.dialog = page.getByRole("dialog", {
      name: "Create Project",
      exact: true,
    });
    this.form = this.dialog.getByRole("form", {
      name: "Create project",
      exact: true,
    });
    this.name = this.form.getByRole("textbox", { name: "Name", exact: true });
    this.description = this.form.getByRole("textbox", {
      name: "Description",
      exact: true,
    });
    this.dueDate = this.form.getByRole("button", {
      name: "Due date",
      exact: true,
    });
    this.submit = this.form.getByRole("button", {
      name: "Create project",
      exact: true,
    });
  }

  async open(teamKey: string): Promise<void> {
    await this.page.goto("/teams/" + encodeURIComponent(teamKey) + "/projects");
  }

  async openCreate(): Promise<void> {
    await this.createButton.click();
  }

  async fill(name: string, description = ""): Promise<void> {
    await this.name.fill(name);
    await this.description.fill(description);
  }

  async chooseFifteenth(): Promise<void> {
    await this.dueDate.click();
    await this.page
      .getByRole("grid")
      .getByRole("button")
      .filter({ hasText: /^15$/ })
      .click();
    // This picker deliberately stays open after selecting a date.
    await this.page.keyboard.press("Escape");
  }

  async create(name: string, description = ""): Promise<void> {
    await this.openCreate();
    await this.fill(name, description);
    await this.submit.click();
    await this.dialog.waitFor({ state: "hidden" });
  }
  card(name: string): Locator {
    return this.page
      .getByRole("link")
      .filter({ has: this.page.getByRole("heading", { name, exact: true }) });
  }
}
