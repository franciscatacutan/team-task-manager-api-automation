import type { Locator, Page } from "@playwright/test";

export class TeamsPage {
  readonly heading: Locator;
  readonly createButton: Locator;
  readonly dialog: Locator;
  readonly form: Locator;
  readonly nameInput: Locator;
  readonly descriptionInput: Locator;
  readonly submitButton: Locator;
  readonly searchInput: Locator;
  readonly editName: Locator;
  readonly editDescription: Locator;
  readonly archiveButton: Locator;
  readonly archiveDialog: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole("heading", {
      name: "Choose a team",
      exact: true,
    });
    this.createButton = page
      .locator("section")
      .filter({ has: this.heading })
      .getByRole("button", { name: "Create team", exact: true });
    this.dialog = page.getByRole("dialog", {
      name: "Create Team",
      exact: true,
    });
    this.form = this.dialog.getByRole("form", {
      name: "Create team",
      exact: true,
    });
    this.nameInput = this.form.getByRole("textbox", {
      name: "Name",
      exact: true,
    });
    this.descriptionInput = this.form.getByRole("textbox", {
      name: "Description",
      exact: true,
    });
    this.submitButton = this.form.getByRole("button", {
      name: "Create team",
      exact: true,
    });
    this.searchInput = page.getByRole("textbox", {
      name: "Search teams",
      exact: true,
    });
    this.editName = page.getByRole("button", {
      name: "Edit name",
      exact: true,
    });
    this.editDescription = page.getByRole("button", {
      name: "Edit description",
      exact: true,
    });
    this.archiveButton = page.getByRole("button", {
      name: "Archive team",
      exact: true,
    });
    this.archiveDialog = page.getByRole("alertdialog", {
      name: "Archive team",
      exact: true,
    });
  }
  async open(): Promise<void> {
    await this.page.goto("/teams");
  }
  async openTeam(key: string): Promise<void> {
    await this.page.goto("/teams/" + encodeURIComponent(key));
  }
  async openCreate(): Promise<void> {
    await this.createButton.click();
  }
  async fill(name: string, description = ""): Promise<void> {
    await this.nameInput.fill(name);
    await this.descriptionInput.fill(description);
  }
  async create(name: string, description = ""): Promise<void> {
    await this.openCreate();
    await this.fill(name, description);
    await this.submitButton.click();
    await this.dialog.waitFor({ state: "hidden" });
  }
  teamLink(name: string): Locator {
    return this.page
      .getByRole("link")
      .filter({ has: this.page.getByRole("heading", { name, exact: true }) });
  }
  async search(value: string): Promise<void> {
    await this.searchInput.fill(value);
  }
  async rename(value: string): Promise<void> {
    await this.editName.click();
    await this.page
      .getByRole("textbox", { name: "Edit name", exact: true })
      .fill(value);
    await this.page.getByRole("button", { name: "Save", exact: true }).click();
  }
  async describe(value: string): Promise<void> {
    await this.editDescription.click();
    await this.page.locator("textarea").fill(value);
    await this.page.getByRole("button", { name: "Save", exact: true }).click();
  }
}
