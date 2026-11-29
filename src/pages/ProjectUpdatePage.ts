import type { Locator, Page } from "@playwright/test";

export class ProjectUpdatePage {
  readonly name: Locator;
  readonly description: Locator;
  readonly header: Locator;
  readonly status: Locator;
  readonly dueDialog: Locator;
  readonly dueDate: Locator;
  readonly saveDueDate: Locator;

  constructor(private readonly page: Page) {
    this.name = page.getByRole("button", { name: "Edit name", exact: true });
    this.description = page.getByRole("button", {
      name: "Edit description",
      exact: true,
    });
    this.header = page
      .locator("header")
      .filter({ has: page.getByText("Execution dates", { exact: true }) });
    this.status = this.header.getByRole("combobox", {
      name: "Project status",
      exact: true,
    });
    this.dueDialog = page.getByRole("dialog", {
      name: "Project due date",
      exact: true,
    });
    this.dueDate = this.dueDialog.getByRole("button", {
      name: "Due date",
      exact: true,
    });
    this.saveDueDate = this.dueDialog.getByRole("button", {
      name: "Save due date",
      exact: true,
    });
  }

  async open(teamKey: string, projectKey: string): Promise<void> {
    await this.page.goto(
      "/teams/" +
        encodeURIComponent(teamKey) +
        "/projects/" +
        encodeURIComponent(projectKey),
    );
  }

  nameInput(): Locator {
    return this.header.getByRole("textbox", { name: "Edit name", exact: true });
  }

  descriptionInput(): Locator {
    return this.header.getByRole("textbox");
  }

  async beginEdit(field: "name" | "description"): Promise<Locator> {
    await this[field].click();
    return field === "name" ? this.nameInput() : this.descriptionInput();
  }

  async saveField(): Promise<void> {
    await this.header
      .getByRole("button", { name: "Save", exact: true })
      .click();
  }

  async edit(field: "name" | "description", value: string): Promise<void> {
    await (await this.beginEdit(field)).fill(value);
    await this.saveField();
    await this[field].waitFor({ state: "visible" });
  }

  async openDueDate(): Promise<void> {
    await this.header
      .getByRole("button", { name: /^(Set|Edit) due date$/ })
      .click();
  }

  async chooseDay(day: 15 | 16): Promise<void> {
    await this.dueDate.click();
    await this.page
      .getByRole("grid")
      .getByRole("button")
      .filter({ hasText: new RegExp("^" + day + "$") })
      .click();
    await this.page.keyboard.press("Escape");
  }

  async changeStatus(label: "Active" | "On Hold" | "Completed"): Promise<void> {
    await this.status.click();
    await this.page.getByRole("option", { name: label, exact: true }).click();
  }
}
