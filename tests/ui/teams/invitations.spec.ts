import {
  uiTest as test,
  expect,
} from "../../../src/fixtures/invitationFixtures";
import {
  assertPendingInvitations,
  assertInvitationRevoked,
} from "../../../src/assertions/invitationAssertions";
import { assertMembers } from "../../../src/assertions/membershipAssertions";
import { RegistrationPage } from "../../../src/pages/RegistrationPage";
import { TeamMembersPage } from "../../../src/pages/TeamMembersPage";
import { env } from "../../../src/config/env";
test.describe("UI team invitations", () => {
  test("owner creates a private link, sees its pending entry, and can cancel then confirm revocation @smoke", async ({
    invitationPage: ui,
    invitationData: data,
    invitations,
  }) => {
    const payload = data.candidate();
    await ui.invite(payload.email);
    const value = await ui.link.inputValue(),
      url = new URL(value);
    expect(url.origin).toBe(env.appBaseUrl);
    expect(url.pathname).toBe("/login");
    expect(url.search).toBe("");
    expect(
      /^[A-Za-z0-9_-]{43}$/.test(
        new URLSearchParams(url.hash.slice(1)).get("invite") || "",
      ),
      "Invitation must be carried in the URL fragment",
    ).toBe(true);
    await ui.done();
    await ui.pendingButton.click();
    await expect(ui.row(payload.email)).toBeVisible();
    await ui.selectRevoke(payload.email);
    await ui.pending
      .getByRole("button", { name: "Cancel", exact: true })
      .click();
    expect(
      (await assertPendingInvitations(await invitations.list(data.teamKey)))
        .totalElements,
    ).toBe(1);
    await ui.selectRevoke(payload.email);
    await ui.confirmRevoke();
    await expect(ui.row(payload.email)).toHaveCount(0);
    expect(
      (await assertPendingInvitations(await invitations.list(data.teamKey)))
        .totalElements,
    ).toBe(0);
  });
  test("invalid and existing emails show feedback without losing the draft", async ({
    invitationPage: ui,
    memberActors,
    invitationData: data,
    invitations,
  }) => {
    await ui.inviteButton.click();
    await expect(ui.submit).toBeDisabled();
    await expect(ui.email).toHaveAttribute("maxlength", "150");
    await ui.email.fill("invalid");
    await ui.submit.click();
    await expect(ui.form.getByText(/valid email/i)).toBeVisible();
    await ui.email.fill(memberActors.first.identity.user.email);
    await ui.submit.click();
    await expect(ui.form.getByRole("alert")).toContainText("already exists");
    await expect(ui.email).toHaveValue(memberActors.first.identity.user.email);
    expect(
      (await assertPendingInvitations(await invitations.list(data.teamKey)))
        .totalElements,
    ).toBe(0);
  });
  test("temporary invitation failure preserves the draft and retry uses the real server", async ({
    invitationPage: ui,
    invitationData: data,
    page,
  }) => {
    let failed = false;
    await page.route(
      (url) => url.pathname === "/api/teams/" + data.teamKey + "/invitations",
      async (route) => {
        if (!failed && route.request().method() === "POST") {
          failed = true;
          await route.fulfill({
            status: 503,
            json: { message: "Simulated temporary invite failure" },
          });
        } else await route.continue();
      },
    );
    const email = data.candidate().email;
    await ui.inviteButton.click();
    await ui.email.fill(email);
    await ui.submit.click();
    await expect(ui.form.getByRole("alert")).toBeVisible();
    await expect(ui.email).toHaveValue(email);
    await ui.submit.click();
    await expect(ui.link).toBeVisible();
  });
  test("pending-list pagination returns to the previous page after revoking its last entry", async ({
    invitationPage: ui,
    invitationData: data,
  }) => {
    const emails = [];
    for (let i = 0; i < 11; i++) {
      const email = data.candidate().email;
      emails.push(email);
      await data.issue(email);
    }
    await ui.pendingButton.click();
    await ui.pending.getByRole("button", { name: "Next", exact: true }).click();
    const last = emails[10];
    if (!last) throw new Error("Missing last invite.");
    await expect(ui.row(last)).toBeVisible();
    await ui.selectRevoke(last);
    await ui.confirmRevoke();
    await expect(ui.row(emails[0] || "")).toBeVisible();
    await expect(ui.row(last)).toHaveCount(0);
  });
  test("recipient redeems a real link and receives MEMBER access to that team @smoke", async ({
    invitationData: data,
    browser,
    members,
  }) => {
    const payload = data.candidate(),
      invite = await data.issue(payload.email),
      context = await browser.newContext({ baseURL: env.appBaseUrl });
    try {
      const page = await context.newPage(),
        registration = new RegistrationPage(page);
      await registration.openInvitation(invite.token);
      await registration.register(payload);
      await expect(
        page.getByRole("heading", { name: "Choose a team", exact: true }),
      ).toBeVisible();
      const view = new TeamMembersPage(page);
      await view.open(data.teamKey);
      await expect(view.row(payload.email)).toBeVisible();
      await expect(view.addButton).toHaveCount(0);
      expect(
        (await assertMembers(await members.list(data.teamKey))).content.find(
          (m) => m.email === payload.email,
        )?.teamRole,
      ).toBe("MEMBER");
    } finally {
      await context.close();
    }
  });
  test("revoked links cannot complete signup", async ({
    invitationData: data,
    invitations,
    browser,
    members,
  }) => {
    const payload = data.candidate(),
      invite = await data.issue(payload.email),
      entry = (
        await assertPendingInvitations(await invitations.list(data.teamKey))
      ).content[0];
    if (!entry) throw new Error("Missing pending invite.");
    await assertInvitationRevoked(
      await invitations.revoke(data.teamKey, entry.id),
    );
    const context = await browser.newContext({ baseURL: env.appBaseUrl });
    try {
      const page = await context.newPage(),
        registration = new RegistrationPage(page);
      await registration.openInvitation(invite.token);
      await registration.register(payload);
      await expect(registration.alerts).toContainText("Invite is unavailable");
      expect(
        (await assertMembers(await members.list(data.teamKey))).totalElements,
      ).toBe(1);
    } finally {
      await context.close();
    }
  });
  test.describe("Team manager", () => {
    test.use({ membershipViewer: "manager" });
    test("can create and revoke invitations", async ({
      invitationPage: ui,
      invitationData: data,
    }) => {
      const email = data.candidate().email;
      await ui.invite(email);
      await ui.done();
      await ui.pendingButton.click();
      await expect(ui.row(email)).toBeVisible();
      await ui.selectRevoke(email);
      await ui.confirmRevoke();
      await expect(ui.row(email)).toHaveCount(0);
    });
  });
  test.describe("Regular member", () => {
    test.use({ membershipViewer: "member" });
    test("cannot see invitation management controls", async ({
      invitationPage: ui,
    }) => {
      await expect(ui.inviteButton).toHaveCount(0);
      await expect(ui.pendingButton).toHaveCount(0);
    });
  });
});
