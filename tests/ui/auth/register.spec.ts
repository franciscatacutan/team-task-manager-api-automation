import { test, expect } from "../../../src/fixtures/registrationFixtures";
import { assertRegisterResponse } from "../../../src/assertions/apiAssertions";
import { assertRefreshCookie } from "../../../src/assertions/authSessionAssertions";
import type { RegisterRequest } from "../../../src/models/auth/RegisterRequest";

const messages = {
  email: "Enter a valid email address",
  password: "Password does not meet the requirements",
  confirmation: "Confirm your password",
  mismatch: "Passwords do not match",
  firstName: "First name is required",
  lastName: "Last name is required",
  firstNameCharacters:
    "First name may contain letters, spaces, periods, apostrophes and hyphens",
};

test.describe("UI registration", () => {
  test.beforeEach(async ({ registrationPage }) => {
    await registrationPage.open();
  });

  test("creates an account and opens team selection @smoke", async ({
    registrationPage,
    registrationData,
    page,
    context,
  }) => {
    const payload = registrationData.create();
    await registrationPage.register({
      ...payload,
      email: payload.email.toUpperCase(),
      firstName: "  Automation  ",
      lastName: "  Registration  ",
    });
    await expect(page).toHaveURL(/\/teams\/?$/);
    await expect(
      page.getByRole("heading", { name: "Choose a team", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", {
        name: "Open user menu for Automation Registration",
        exact: true,
      })
      .click();
    await expect(page.getByText(payload.email, { exact: true })).toBeVisible();
    await assertRefreshCookie(context.request);
  });

  test("shows an actionable duplicate-email error", async ({
    registrationPage,
    registrationClient,
    registrationData,
    page,
  }) => {
    const payload = registrationData.create();
    await assertRegisterResponse(await registrationClient.register(payload));
    await registrationPage.register({
      ...payload,
      email: payload.email.toUpperCase(),
    });
    await expect(registrationPage.alerts).toHaveText(
      "An account with this email already exists. Try signing in.",
    );
    await expect(page).toHaveURL(/\/login\/?$/);
    await expect(registrationPage.submitButton).toBeEnabled();
  });

  test("shows all required-field errors", async ({ registrationPage }) => {
    await registrationPage.submit();
    await expect(registrationPage.alerts).toHaveText([
      messages.firstName,
      messages.lastName,
      messages.email,
      messages.password,
      messages.confirmation,
    ]);
    for (const control of [
      registrationPage.firstName,
      registrationPage.lastName,
      registrationPage.email,
      registrationPage.password,
      registrationPage.confirmation,
    ]) {
      await expect(control).toHaveAttribute("aria-invalid", "true");
    }
  });

  const invalidCases: Array<{
    name: string;
    change: (data: RegisterRequest) => RegisterRequest;
    message: string;
  }> = [
    {
      name: "malformed email",
      change: (data) => ({ ...data, email: data.email.replace("@", "-") }),
      message: messages.email,
    },
    {
      name: "whitespace first name",
      change: (data) => ({ ...data, firstName: "   " }),
      message: messages.firstName,
    },
    {
      name: "whitespace last name",
      change: (data) => ({ ...data, lastName: "   " }),
      message: messages.lastName,
    },
    {
      name: "script markup in first name",
      change: (data) => ({ ...data, firstName: "<script>alert(1)</script>" }),
      message: messages.firstNameCharacters,
    },
    {
      name: "weak password",
      change: (data) => ({
        ...data,
        password: "weak",
        confirmPassword: "weak",
      }),
      message: messages.password,
    },
    {
      name: "mismatched passwords",
      change: (data) => ({ ...data, confirmPassword: "DifferentStrong123!" }),
      message: messages.mismatch,
    },
  ];
  for (const scenario of invalidCases) {
    test(
      "validates " + scenario.name + " in the form",
      async ({ registrationPage, registrationData, page }) => {
        const payload = scenario.change(registrationData.create());
        registrationData.rememberEmail(payload.email);
        await registrationPage.register(payload);
        await expect(registrationPage.alerts).toHaveText(scenario.message);
        await expect(page).toHaveURL(/\/login\/?$/);
      },
    );
  }

  test("enforces email and name input length limits", async ({
    registrationPage,
  }) => {
    await expect(registrationPage.firstName).toHaveAttribute(
      "maxlength",
      "100",
    );
    await expect(registrationPage.lastName).toHaveAttribute("maxlength", "100");
    await expect(registrationPage.email).toHaveAttribute("maxlength", "150");
  });

  test("can reveal and hide each password independently", async ({
    registrationPage,
    registrationData,
  }) => {
    await registrationPage.fill(registrationData.create());
    await registrationPage.passwordToggle.click();
    await expect(registrationPage.password).toHaveAttribute("type", "text");
    await expect(registrationPage.confirmation).toHaveAttribute(
      "type",
      "password",
    );
    await registrationPage.confirmationToggle.click();
    await expect(registrationPage.confirmation).toHaveAttribute("type", "text");
    await registrationPage.passwordToggle.click();
    await registrationPage.confirmationToggle.click();
    await expect(registrationPage.password).toHaveAttribute("type", "password");
    await expect(registrationPage.confirmation).toHaveAttribute(
      "type",
      "password",
    );
  });

  test("returns to sign-in with the email retained and password cleared", async ({
    registrationPage,
    registrationData,
  }) => {
    const payload = registrationData.create();
    await registrationPage.fill(payload);
    const loginPage = await registrationPage.openSignIn();
    await expect(loginPage.form).toBeVisible();
    await expect(loginPage.email).toHaveValue(payload.email);
    await expect(loginPage.password).toHaveValue("");
  });
});
