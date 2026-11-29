import type { Locator, Page } from "@playwright/test";
import type { LoginRequest } from "../models/auth/LoginRequest";

/** Login-form controls and actions; scenario assertions belong in specs. */
export class LoginPage {
  readonly form: Locator;
  readonly email: Locator;
  readonly password: Locator;
  readonly submitButton: Locator;
  readonly passwordToggle: Locator;
  readonly alerts: Locator;

  constructor(private readonly page: Page) {
    this.form = page.getByRole("form", { name: "Sign in", exact: true });
    this.email = this.form.getByRole("textbox", { name: "Email", exact: true });
    this.password = this.form.getByLabel(/^Password\s*\*?$/);
    this.submitButton = this.form.getByRole("button", {
      name: "Sign in",
      exact: true,
    });
    this.passwordToggle = this.form.getByRole("button", {
      name: /^(Show|Hide) password$/,
    });
    this.alerts = this.form.getByRole("alert");
  }

  async open(): Promise<void> {
    await this.page.goto("/login");
    await this.form.waitFor({ state: "visible" });
  }

  async fill(credentials: LoginRequest): Promise<void> {
    await this.email.fill(credentials.email);
    await this.password.fill(credentials.password);
  }

  async submit(): Promise<void> {
    await this.submitButton.click();
  }

  async login(credentials: LoginRequest): Promise<void> {
    await this.fill(credentials);
    await this.submit();
  }
}
