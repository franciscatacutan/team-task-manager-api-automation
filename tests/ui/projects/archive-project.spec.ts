import type { Page } from "@playwright/test";
import {
  uiTest as test,
  expect,
} from "../../../src/fixtures/projectArchiveFixtures";
import {
  assertProject,
  assertProjectArchived,
} from "../../../src/assertions/projectAssertions";
import { ProjectViewPage } from "../../../src/pages/ProjectViewPage";
import type { ProjectUpdatePage } from "../../../src/pages/ProjectUpdatePage";
import type { ProjectArchivePage } from "../../../src/pages/ProjectArchivePage";

async function expectReadOnly(
  details: ProjectUpdatePage,
  archive: ProjectArchivePage,
  page: Page,
): Promise<void> {
  await expect(details.header).toContainText("Archived");
  await expect(details.name).toHaveAttribute("aria-disabled", "true");
  await expect(details.description).toHaveAttribute("aria-disabled", "true");
  await expect(details.status).toHaveCount(0);
  await expect(
    details.header.getByRole("button", { name: /^(Set|Edit) due date$/ }),
  ).toHaveCount(0);
  await expect(archive.archiveButton).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Create task", exact: true }),
  ).toHaveCount(0);
}

test.describe("UI project archival", () => {
  test("confirmation can be canceled, then archives and redirects with persistent read-only history @smoke", async ({
    archivePage: archive,
    updatePage: details,
    editableProject: before,
    projectData: data,
    projects,
    page,
  }) => {
    await archive.openConfirmation();
    await expect(archive.dialog).toContainText(before.name);
    await expect(archive.dialog).toContainText("read-only");
    await archive.cancel.click();
    await expect(archive.dialog).toBeHidden();
    expect(
      (await assertProject(await projects.getProject(data.teamKey, before.key)))
        .deleted,
    ).toBe(false);
    await archive.openConfirmation();
    const response = page.waitForResponse(
      (r) =>
        r.request().method() === "DELETE" &&
        new URL(r.url()).pathname ===
          "/api/teams/" + data.teamKey + "/projects/" + before.key,
    );
    await archive.confirm.click();
    expect((await response).status()).toBe(204);
    await expect
      .soft(page)
      .toHaveURL((url) => url.pathname === archive.listPath(data.teamKey));
    const list = new ProjectViewPage(page);
    await list.open(data.teamKey);
    await expect(list.card(before.key)).toHaveCount(0);
    await list.selectFilter("Archived");
    await expect(list.card(before.key)).toContainText("Archived");
    await list.show("List");
    await expect(list.projectLink(before.name)).toBeVisible();
    await list.projectLink(before.name).click();
    await expect(details.name).toHaveText(before.name);
    await expectReadOnly(details, archive, page);
    expect(
      await assertProject(await projects.getProject(data.teamKey, before.key)),
    ).toMatchObject({
      deleted: true,
      readOnly: true,
      deletedBy: { id: before.owner.id },
    });
    await page.reload();
    await expect(details.name).toHaveText(before.name);
    await expectReadOnly(details, archive, page);
  });

  test("a simulated archive failure keeps confirmation open and the real pending retry prevents dismissal or duplicate submission", async ({
    archivePage: archive,
    editableProject: before,
    projectData: data,
    projects,
    page,
  }) => {
    let attempts = 0,
      release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(
      (url) =>
        url.pathname ===
        "/api/teams/" + data.teamKey + "/projects/" + before.key,
      async (route) => {
        if (route.request().method() !== "DELETE") return route.continue();
        attempts++;
        if (attempts === 1)
          return route.fulfill({
            status: 503,
            json: { message: "Simulated project archive failure" },
          });
        await gate;
        await route.continue();
      },
    );
    try {
      await archive.confirmArchive();
      await expect(archive.dialog.getByRole("alert")).toBeVisible();
      expect(
        (
          await assertProject(
            await projects.getProject(data.teamKey, before.key),
          )
        ).deleted,
      ).toBe(false);
      await archive.confirm.click();
      await expect.poll(() => attempts).toBe(2);
      await expect(
        archive.dialog.getByRole("button", {
          name: "Archiving...",
          exact: true,
        }),
      ).toBeDisabled();
      await expect(archive.cancel).toBeDisabled();
      await page.keyboard.press("Escape");
      await expect(archive.dialog).toBeVisible();
      release();
      await expect(page).toHaveURL(
        (url) => url.pathname === archive.listPath(data.teamKey),
      );
      await expect(archive.dialog).toBeHidden();
      expect(attempts).toBe(2);
      expect(
        (
          await assertProject(
            await projects.getProject(data.teamKey, before.key),
          )
        ).deleted,
      ).toBe(true);
    } finally {
      release();
    }
  });

  for (const [status, label] of [
    ["ON_HOLD", "On Hold"],
    ["COMPLETED", "Completed"],
  ] as const)
    test(
      "archiving a " +
        status +
        " project retains its status and reloadable history",
      async ({
        archivePage: archive,
        updatePage: details,
        editableProject: initial,
        projectData: data,
        projects,
        page,
      }) => {
        await assertProject(
          await projects.changeStatus(data.teamKey, initial.key, { status }),
        );
        const before = await assertProject(
          await projects.getProject(data.teamKey, initial.key),
        );
        await page.reload();
        await expect(details.status).toContainText(label);
        await archive.confirmArchive();
        await expect(page).toHaveURL(
          (url) => url.pathname === archive.listPath(data.teamKey),
        );
        const list = new ProjectViewPage(page);
        await list.selectFilter("Archived");
        await expect(list.card(before.key)).toContainText("Archived");
        await expect(list.card(before.key)).toContainText(label);
        await list.card(before.key).click();
        await expectReadOnly(details, archive, page);
        await expect(details.header).toContainText(label);
        const stored = await assertProject(
          await projects.getProject(data.teamKey, before.key),
        );
        expect(stored).toMatchObject({
          status,
          completedBy: before.completedBy,
          actualCompletionDate: before.actualCompletionDate,
          readOnly: true,
        });
        await page.reload();
        await expectReadOnly(details, archive, page);
      },
    );

  test("parent-team archival makes the project and its list read-only after reload", async ({
    archivePage: archive,
    updatePage: details,
    editableProject: before,
    projectData: data,
    teams,
    page,
  }) => {
    expect((await teams.archive(data.teamKey)).status()).toBe(204);
    await page.reload();
    await expect(details.name).toHaveText(before.name);
    await expectReadOnly(details, archive, page);
    const list = new ProjectViewPage(page);
    await list.open(data.teamKey);
    await expect(list.card(before.key)).toContainText("Archived");
    await expect(
      page.getByRole("button", { name: "Create project", exact: true }),
    ).toHaveCount(0);
    await list.card(before.key).click();
    await expectReadOnly(details, archive, page);
  });

  test.describe("Team administrator", () => {
    test.use({ membershipViewer: "manager" });
    test("a global USER with team ADMIN membership can archive and view read-only history", async ({
      archivePage: archive,
      updatePage: details,
      editableProject: before,
      projectData: data,
      projects,
      memberActors,
      page,
    }) => {
      await archive.confirmArchive();
      await expect(page).toHaveURL(
        (url) => url.pathname === archive.listPath(data.teamKey),
      );
      expect(
        (
          await assertProject(
            await projects.getProject(data.teamKey, before.key),
          )
        ).deletedBy?.id,
      ).toBe(memberActors.manager.identity.user.userId);
      const list = new ProjectViewPage(page);
      await list.selectFilter("Archived");
      await expect(list.card(before.key)).toBeVisible();
      await list.card(before.key).click();
      await expectReadOnly(details, archive, page);
    });
  });

  test.describe("Regular member", () => {
    test.use({ membershipViewer: "member" });
    test("cannot archive active projects and cannot reopen history after owner archival", async ({
      archivePage: archive,
      editableProject: before,
      projectData: data,
      projects,
      page,
    }) => {
      await expect(archive.archiveButton).toHaveCount(0);
      await assertProjectArchived(
        await projects.archive(data.teamKey, before.key),
      );
      await page.reload();
      await expect(
        page.getByRole("heading", { name: "Project not found", exact: true }),
      ).toBeVisible({ timeout: 15_000 });
      const list = new ProjectViewPage(page);
      await list.open(data.teamKey);
      await expect(
        page.getByRole("heading", { name: "No projects yet", exact: true }),
      ).toBeVisible();
      await expect(list.card(before.key)).toHaveCount(0);
      await list.filters.click();
      await expect(
        page.getByRole("button", { name: "Visibility", exact: true }),
      ).toHaveCount(0);
    });
  });

  test.describe("Global observer", () => {
    test.use({ superAdminViewer: true });
    test("can read archived history but cannot archive an active project", async ({
      archivePage: archive,
      updatePage: details,
      editableProject: before,
      projectData: data,
      projects,
      page,
    }) => {
      await expect(archive.archiveButton).toHaveCount(0);
      await assertProjectArchived(
        await projects.archive(data.teamKey, before.key),
      );
      await page.reload();
      await expect(details.name).toHaveText(before.name);
      await expectReadOnly(details, archive, page);
      const list = new ProjectViewPage(page);
      await list.open(data.teamKey);
      await list.selectFilter("Archived");
      await expect(list.card(before.key)).toBeVisible();
    });
  });
});
