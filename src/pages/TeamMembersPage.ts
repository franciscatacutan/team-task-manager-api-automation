import type { Locator, Page } from "@playwright/test";

export class TeamMembersPage {
  readonly heading: Locator;
  readonly addButton: Locator;
  readonly removeButton: Locator;
  readonly addDialog: Locator;
  readonly removeDialog: Locator;
  readonly singleRemoveDialog: Locator;
  readonly search: Locator;
  constructor(private readonly page: Page) {
    this.heading = page.getByRole("heading", { name: "Members", exact: true });
    this.addButton = page.getByRole("button", {
      name: "Add members",
      exact: true,
    });
    this.removeButton = page.getByRole("button", {
      name: "Remove members",
      exact: true,
    });
    this.addDialog = page.getByRole("dialog", {
      name: "Add member",
      exact: true,
    });
    this.removeDialog = page.getByRole("dialog", {
      name: "Remove members",
      exact: true,
    });
    this.singleRemoveDialog = page.getByRole("dialog", {
      name: "Remove Member",
      exact: true,
    });
    this.search = page.getByRole("textbox", {
      name: "Search members",
      exact: true,
    });
  }
  async open(key: string): Promise<void> {
    await this.page.goto("/teams/" + encodeURIComponent(key) + "/members");
  }
  row(email: string): Locator {
    return this.page.getByRole("row").filter({
      has: this.page.getByRole("cell", { name: email, exact: true }),
    });
  }
  role(email: string, fullName: string): Locator {
    return this.row(email).getByRole("combobox", {
      name: "Team role for " + fullName,
      exact: true,
    });
  }
  async changeRole(
    email: string,
    fullName: string,
    role: "Admin" | "Member",
  ): Promise<void> {
    await this.role(email, fullName).click();
    await this.page.getByRole("option", { name: role, exact: true }).click();
  }
  async choose(
    dialog: Locator,
    email: string,
    label: "Users" | "Members",
  ): Promise<void> {
    await dialog.getByRole("combobox", { name: label, exact: true }).click();
    const search = this.page.getByRole("combobox", {
      name: "Search users",
      exact: true,
    });
    await search.fill(email);
    await this.page.getByRole("option").filter({ hasText: email }).click();
    await search.press("Escape");
  }
  async assign(fullName: string, role: "Admin" | "Member"): Promise<void> {
    await this.addDialog
      .getByRole("combobox", { name: "Role for " + fullName, exact: true })
      .click();
    await this.page.getByRole("option", { name: role, exact: true }).click();
  }
  async submitAdd(count: number): Promise<void> {
    await this.addDialog
      .getByRole("button", {
        name: "Add " + count + " member" + (count === 1 ? "" : "s"),
        exact: true,
      })
      .click();
  }
  async submitRemove(count: number): Promise<void> {
    await this.removeDialog
      .getByRole("button", {
        name: "Remove " + count + " member" + (count === 1 ? "" : "s"),
        exact: true,
      })
      .click();
  }
  async openSingleRemove(email: string, fullName: string): Promise<void> {
    await this.row(email)
      .getByRole("button", { name: "Actions for " + fullName, exact: true })
      .click();
    await this.page
      .getByRole("menuitem", { name: "Remove Member", exact: true })
      .click();
  }
}
