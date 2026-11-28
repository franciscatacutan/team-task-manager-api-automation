import { randomUUID } from "node:crypto";
import { test, expect } from "../../../src/fixtures/loginFixtures";
import { assertRefreshCookie } from "../../../src/assertions/authSessionAssertions";

const messages = {
  credentials: "Email or password is incorrect.",
  email: "Enter a valid email address",
  password: "Password is required",
};

test.describe("UI login", () => {
  test.beforeEach(async ({ loginPage }) => {
    await loginPage.open();
  });

  test("signs in through the form and opens team selection @smoke", async ({
    loginPage,
    page,
    context,
    testAccount,
  }) => {
    await loginPage.login(testAccount.credentials);
    await expect(page).toHaveURL(/\/teams\/?$/);
    await expect(
      page.getByRole("heading", { name: "Choose a team", exact: true }),
    ).toBeVisible();
    await expect(loginPage.form).toHaveCount(0);
    await assertRefreshCookie(context.request);
  });

  test("shows a generic error for a correct email with the wrong password", async ({
    loginPage,
    page,
    testAccount,
  }) => {
    const password =
      testAccount.credentials.password === "wrong" ? "different" : "wrong";
    await loginPage.login({ email: testAccount.credentials.email, password });
    await expect(loginPage.alerts).toHaveText(messages.credentials);
    await expect(page).toHaveURL(/\/login\/?$/);
    await expect(loginPage.submitButton).toBeEnabled();
  });

  test("shows the same generic error for an unregistered email", async ({
    loginPage,
    page,
  }) => {
    await loginPage.login({
      email: "unknown-" + randomUUID() + "@example.test",
      password: "NotARealAccount123!",
    });
    await expect(loginPage.alerts).toHaveText(messages.credentials);
    await expect(page).toHaveURL(/\/login\/?$/);
    await expect(loginPage.submitButton).toBeEnabled();
  });

  const validationCases = [
    {
      name: "empty email",
      email: "",
      password: "ValidationOnly123!",
      errors: [messages.email],
      invalidEmail: true,
      invalidPassword: false,
    },
    {
      name: "empty password",
      email: "validation@example.test",
      password: "",
      errors: [messages.password],
      invalidEmail: false,
      invalidPassword: true,
    },
    {
      name: "both fields empty",
      email: "",
      password: "",
      errors: [messages.email, messages.password],
      invalidEmail: true,
      invalidPassword: true,
    },
    {
      name: "malformed email",
      email: "invalid-email",
      password: "ValidationOnly123!",
      errors: [messages.email],
      invalidEmail: true,
      invalidPassword: false,
    },
    {
      name: "whitespace email",
      email: "   ",
      password: "ValidationOnly123!",
      errors: [messages.email],
      invalidEmail: true,
      invalidPassword: false,
    },
    {
      name: "whitespace password",
      email: "validation@example.test",
      password: "   ",
      errors: [messages.password],
      invalidEmail: false,
      invalidPassword: true,
    },
  ];
  for (const scenario of validationCases) {
    test(
      "validates " + scenario.name + " in the form",
      async ({ loginPage, page }) => {
        await loginPage.login({
          email: scenario.email,
          password: scenario.password,
        });
        await expect(loginPage.alerts).toHaveText(scenario.errors);
        await expect(loginPage.email).toHaveAttribute(
          "aria-invalid",
          String(scenario.invalidEmail),
        );
        await expect(loginPage.password).toHaveAttribute(
          "aria-invalid",
          String(scenario.invalidPassword),
        );
        await expect(page).toHaveURL(/\/login\/?$/);
      },
    );
  }

  test("can reveal and hide the password without submitting", async ({
    loginPage,
  }) => {
    await loginPage.password.fill("VisibilityOnly123!");
    await expect(loginPage.password).toHaveAttribute("type", "password");
    await expect(loginPage.passwordToggle).toHaveAccessibleName(
      "Show password",
    );
    await loginPage.passwordToggle.click();
    await expect(loginPage.password).toHaveAttribute("type", "text");
    await expect(loginPage.passwordToggle).toHaveAccessibleName(
      "Hide password",
    );
    await loginPage.passwordToggle.click();
    await expect(loginPage.password).toHaveAttribute("type", "password");
    await expect(loginPage.password).toHaveValue("VisibilityOnly123!");
    await expect(loginPage.alerts).toHaveCount(0);
  });

  test("redirects an unauthenticated protected-page visit to login", async ({
    page,
    loginPage,
  }) => {
    await page.goto("/teams");
    await expect(page).toHaveURL(/\/login\/?$/);
    await expect(loginPage.form).toBeVisible();
  });
});
