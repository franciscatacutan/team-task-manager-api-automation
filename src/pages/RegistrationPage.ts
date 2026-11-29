import type { Locator, Page } from "@playwright/test";
import type { RegisterRequest } from "../models/auth/RegisterRequest";
import { LoginPage } from "./LoginPage";

export class RegistrationPage {
  readonly form: Locator;
  readonly firstName: Locator;
  readonly lastName: Locator;
  readonly email: Locator;
  readonly password: Locator;
  readonly confirmation: Locator;
  readonly submitButton: Locator;
  readonly alerts: Locator;
  readonly passwordToggle: Locator;
  readonly confirmationToggle: Locator;

  constructor(private readonly page: Page) {
    this.form = page.getByRole("form", { name: "Create account", exact: true });
    this.firstName = this.form.getByRole("textbox", {
      name: "First name",
      exact: true,
    });
    this.lastName = this.form.getByRole("textbox", {
      name: "Last name",
      exact: true,
    });
    this.email = this.form.getByRole("textbox", { name: "Email", exact: true });
    this.password = this.form.getByLabel(/^Password\s*\*?$/);
    this.confirmation = this.form.getByLabel(/^Confirm password\s*\*?$/);
    this.submitButton = this.form.getByRole("button", {
      name: "Create account",
      exact: true,
    });
    this.alerts = this.form.getByRole("alert");
    this.passwordToggle = this.form.getByRole("button", {
      name: /^(Show|Hide) password$/,
    });
    this.confirmationToggle = this.form.getByRole("button", {
      name: /^(Show|Hide) confirmation password$/,
    });
  }

  async open(): Promise<void> {
    await this.page.goto("/login");
    await this.page
      .getByRole("button", { name: "Create account", exact: true })
      .click();
    await this.form.waitFor({ state: "visible" });
  }

  async openInvitation(token: string): Promise<void> {
    await this.page.goto("/login#invite=" + encodeURIComponent(token));
    await this.form.waitFor({ state: "visible" });
  }

  async fill(data: RegisterRequest): Promise<void> {
    await this.firstName.fill(data.firstName);
    await this.lastName.fill(data.lastName);
    await this.email.fill(data.email);
    await this.password.fill(data.password);
    await this.confirmation.fill(data.confirmPassword);
  }

  async submit(): Promise<void> {
    await this.submitButton.click();
  }

  async register(data: RegisterRequest): Promise<void> {
    await this.fill(data);
    await this.submit();
  }

  async openSignIn(): Promise<LoginPage> {
    await this.page
      .getByRole("button", { name: "Sign in", exact: true })
      .click();
    return new LoginPage(this.page);
  }
}
