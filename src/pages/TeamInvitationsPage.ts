import type { Locator, Page } from "@playwright/test";
export class TeamInvitationsPage {
  readonly inviteButton: Locator;
  readonly pendingButton: Locator;
  readonly dialog: Locator;
  readonly form: Locator;
  readonly email: Locator;
  readonly submit: Locator;
  readonly link: Locator;
  readonly pending: Locator;
  constructor(private readonly page: Page) {
    this.inviteButton = page.getByRole("button", {
      name: "Invite new member",
      exact: true,
    });
    this.pendingButton = page.getByRole("button", {
      name: "Pending invites",
      exact: true,
    });
    this.dialog = page.getByRole("dialog", {
      name: "Invite new member",
      exact: true,
    });
    this.form = this.dialog.getByRole("form", {
      name: "Create invite",
      exact: true,
    });
    this.email = this.form.getByRole("textbox", { name: "Email", exact: true });
    this.submit = this.form.getByRole("button", {
      name: "Create invite",
      exact: true,
    });
    this.link = this.dialog.getByRole("textbox", {
      name: "Invite link",
      exact: true,
    });
    this.pending = page.getByRole("dialog", {
      name: "Pending invites",
      exact: true,
    });
  }
  async invite(email: string): Promise<void> {
    await this.inviteButton.click();
    await this.email.fill(email);
    await this.submit.click();
    await this.link.waitFor({ state: "visible" });
  }
  async done(): Promise<void> {
    await this.dialog
      .getByRole("button", { name: "Done", exact: true })
      .click();
  }
  row(email: string): Locator {
    return this.pending.getByRole("listitem").filter({ hasText: email });
  }
  async selectRevoke(email: string): Promise<void> {
    await this.row(email)
      .getByRole("button", { name: "Revoke invite for " + email, exact: true })
      .click();
  }
  async confirmRevoke(): Promise<void> {
    await this.pending
      .getByRole("button", { name: "Revoke invite", exact: true })
      .click();
  }
}
