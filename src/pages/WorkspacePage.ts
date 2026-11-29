import type { Locator, Page } from "@playwright/test";

export class WorkspacePage {
  readonly heading: Locator;
  readonly userMenu: Locator;
  readonly logoutItem: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole("heading", {
      name: "Choose a team",
      exact: true,
    });
    this.userMenu = page.getByRole("button", { name: /^Open user menu for / });
    this.logoutItem = page.getByRole("menuitem", {
      name: "Logout",
      exact: true,
    });
  }

  async logout(): Promise<void> {
    await this.userMenu.click();
    await this.logoutItem.click();
  }
}
