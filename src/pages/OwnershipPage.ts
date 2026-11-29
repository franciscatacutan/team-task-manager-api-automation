import type { Page, Locator } from "@playwright/test";
export class OwnershipPage {
  readonly button: Locator;
  readonly dialog: Locator;
  readonly successor: Locator;
  readonly confirmation: Locator;
  readonly submit: Locator;
  constructor(private readonly page: Page) {
    this.button = page.getByRole("button", {
      name: "Transfer ownership",
      exact: true,
    });
    this.dialog = page.getByRole("dialog").filter({
      has: page.getByRole("form", {
        name: "Transfer team ownership",
        exact: true,
      }),
    });
    this.successor = this.dialog.getByRole("combobox", {
      name: "New owner",
      exact: true,
    });
    this.confirmation = this.dialog.getByRole("textbox", {
      name: "Type TRANSFER to confirm",
      exact: true,
    });
    this.submit = this.dialog.getByRole("button", {
      name: "Transfer ownership",
      exact: true,
    });
  }
  async open(): Promise<void> {
    await this.button.click();
  }
  async choose(email: string): Promise<void> {
    await this.successor.click();
    await this.page
      .getByPlaceholder("Search user...", { exact: true })
      .fill(email);
    await this.page.getByRole("option").filter({ hasText: email }).click();
  }
  async transfer(email: string): Promise<void> {
    await this.open();
    await this.choose(email);
    await this.confirmation.fill("TRANSFER");
    await this.submit.click();
  }
}
