import type { Page } from "@playwright/test";
import {
  uiTest as test,
  expect,
} from "../../../src/fixtures/taskArchiveFixtures";
import {
  assertTask,
  assertTaskArchived,
} from "../../../src/assertions/taskAssertions";
import type { TaskArchivePage } from "../../../src/pages/TaskArchivePage";
import type { Task } from "../../../src/models/tasks/Task";
import type { TasksClient } from "../../../src/api/TasksClient";
import type { TaskData } from "../../../src/data/TaskData";

const read = async (tasks: TasksClient, data: TaskData, task: Task) =>
  assertTask(
    await tasks.getTask(data.teamKey, data.projectKey, task.taskNumber),
  );
const endpoint = (data: TaskData, task: Task) =>
  `/api/teams/${data.teamKey}/projects/${data.projectKey}/tasks/${task.taskNumber}`;
async function readOnly(
  ui: TaskArchivePage,
  page: Page,
  task: Task,
): Promise<void> {
  await expect(ui.view.detailName).toHaveText(task.name);
  await expect(ui.header).toContainText("Archived");
  await expect(ui.view.detailName).toHaveAttribute("aria-disabled", "true");
  await expect(ui.view.detailDescription).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  await expect(ui.archive).toHaveCount(0);
  await expect(ui.view.metadata.getByRole("combobox")).toHaveCount(0);
  await expect(ui.view.metadata.getByRole("button")).toHaveCount(0);
  await expect(
    page.getByPlaceholder("Write a comment...", { exact: true }),
  ).toHaveCount(0);
}
test.describe("UI task archival", () => {
  test("confirmation can be cancelled, then archives and redirects to persistent read-only history @smoke", async ({
    taskArchivePage: ui,
    statusTask: before,
    taskData: data,
    tasks,
    browserAdmin,
    page,
  }) => {
    await ui.openConfirmation();
    await expect(ui.dialog).toContainText(before.name);
    await expect(ui.dialog).toContainText(
      "workflow status and history will be preserved",
    );
    await ui.cancel.click();
    await expect(ui.dialog).toBeHidden();
    expect(await read(tasks, data, before)).toEqual(before);
    const response = page.waitForResponse(
      (r) =>
        r.request().method() === "DELETE" &&
        new URL(r.url()).pathname === endpoint(data, before),
    );
    await ui.confirmArchive();
    await assertTaskArchived(await response);
    // Preserve the navigation assertion while still checking retained history if it fails.
    await expect
      .soft(page)
      .toHaveURL(
        (url) => url.pathname === ui.projectPath(data.teamKey, data.projectKey),
      );
    await ui.view.open(data.teamKey, data.projectKey);
    await expect(ui.view.row(before)).toHaveCount(0);
    await ui.view.filter("Archived");
    await expect(ui.view.row(before)).toContainText("Archived");
    await ui.view.row(before).getByRole("link").click();
    await readOnly(ui, page, before);
    expect(await read(tasks, data, before)).toMatchObject({
      status: "TODO",
      deletedAt: expect.any(String),
      readOnly: true,
      deletedBy: { id: browserAdmin.identity.user.userId },
    });
    await page.reload();
    await readOnly(ui, page, before);
  });
  test("archiving from a board modal closes it and refreshes active and archived views", async ({
    taskArchivePage: ui,
    statusTask: before,
    taskData: data,
    tasks,
    page,
  }) => {
    const other = await data.createTask();
    await ui.view.open(data.teamKey, data.projectKey);
    await ui.view.show("Board");
    await ui.view.card(before).click();
    const modal = page.getByRole("dialog", {
      name: `Task #${before.taskNumber}`,
      exact: true,
    });
    await expect(modal).toBeVisible();
    await ui.confirmArchive();
    await expect.soft(modal).toBeHidden();
    await expect
      .soft(page)
      .toHaveURL(
        (url) =>
          url.pathname === ui.projectPath(data.teamKey, data.projectKey) &&
          url.searchParams.get("view") === "board",
      );
    await expect(ui.view.card(before)).toHaveCount(0);
    await expect(ui.view.card(other)).toBeVisible();
    await ui.view.filter("Archived");
    const card = ui.view.board.locator(
      '[data-board-status="TODO"] [data-task-number="' +
        before.taskNumber +
        '"]',
    );
    await expect(card).toContainText("Archived");
    await expect(card.locator("[data-task-handle]")).toBeDisabled();
    await ui.view.card(before).click();
    await readOnly(ui, page, before);
    await page.keyboard.press("Escape");
    await expect(modal).toBeHidden();
    await ui.view.show("List");
    await expect(ui.view.row(before)).toContainText("Archived");
    expect((await read(tasks, data, other)).deletedAt).toBeNull();
  });
  test("failure retains confirmation; a real pending retry prevents dismissal and duplicate requests", async ({
    taskArchivePage: ui,
    statusTask: before,
    taskData: data,
    tasks,
    page,
  }) => {
    let attempts = 0;
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(
      (url) => url.pathname === endpoint(data, before),
      async (route) => {
        if (route.request().method() !== "DELETE") return route.continue();
        attempts++;
        if (attempts === 1)
          return route.fulfill({
            status: 503,
            json: { message: "Simulated task archive failure" },
          });
        await gate;
        await route.continue();
      },
    );
    try {
      await ui.confirmArchive();
      await expect(ui.dialog.getByRole("alert")).toContainText(
        "Simulated task archive failure",
      );
      expect(await read(tasks, data, before)).toEqual(before);
      await ui.confirm.click();
      await expect.poll(() => attempts).toBe(2);
      const pending = ui.dialog.getByRole("button", {
        name: "Archiving...",
        exact: true,
      });
      await expect(pending).toBeDisabled();
      await expect(ui.cancel).toBeDisabled();
      await page.keyboard.press("Escape");
      await expect(ui.dialog).toBeVisible();
      await pending.press("Enter");
      expect(attempts).toBe(2);
      expect(await read(tasks, data, before)).toEqual(before);
    } finally {
      release();
    }
    await expect(page).toHaveURL(
      (url) => url.pathname === ui.projectPath(data.teamKey, data.projectKey),
    );
    await expect(ui.dialog).toBeHidden();
    expect((await read(tasks, data, before)).deletedAt).not.toBeNull();
    expect(attempts).toBe(2);
  });
  for (const [state, label] of [
    ["DONE", "Done"],
    ["CANCELLED", "Cancelled"],
  ] as const)
    test.describe("from " + state, () => {
      test.use({ initialTaskStatus: state });
      test("retains workflow and lifecycle dates in archived history after reload", async ({
        taskArchivePage: ui,
        statusTask: before,
        taskData: data,
        tasks,
        page,
      }) => {
        await expect(ui.header).toContainText(label);
        await ui.confirmArchive();
        await expect(page).toHaveURL(
          (url) =>
            url.pathname === ui.projectPath(data.teamKey, data.projectKey),
        );
        await ui.view.open(data.teamKey, data.projectKey);
        await ui.view.filter("Archived");
        await expect(ui.view.row(before)).toContainText(label);
        await ui.view.row(before).getByRole("link").click();
        await readOnly(ui, page, before);
        await expect(ui.header).toContainText(label);
        expect(await read(tasks, data, before)).toMatchObject({
          status: state,
          actualStartDate: before.actualStartDate,
          actualCompletionDate: before.actualCompletionDate,
        });
        await page.reload();
        await readOnly(ui, page, before);
        await expect(ui.header).toContainText(label);
      });
    });
  test.describe("team administrator", () => {
    test.use({ membershipViewer: "manager" });
    test("a global USER team ADMIN archives and can reopen retained history", async ({
      taskArchivePage: ui,
      statusTask: before,
      taskData: data,
      tasks,
      memberActors,
      page,
    }) => {
      await ui.confirmArchive();
      await expect(page).toHaveURL(
        (url) => url.pathname === ui.projectPath(data.teamKey, data.projectKey),
      );
      expect((await read(tasks, data, before)).deletedBy?.id).toBe(
        memberActors.manager.identity.user.userId,
      );
      await ui.view.open(data.teamKey, data.projectKey);
      await ui.view.filter("Archived");
      await ui.view.row(before).getByRole("link").click();
      await readOnly(ui, page, before);
    });
  });
  for (const persona of ["assignee", "support"] as const)
    test.describe(persona, () => {
      test.use(
        persona === "assignee"
          ? { membershipViewer: "member" }
          : { statusAsSupport: true },
      );
      test("has no archive control and cannot expose history after owner archival", async ({
        taskArchivePage: ui,
        statusTask: before,
        taskData: data,
        tasks,
        page,
      }) => {
        await expect(ui.archive).toHaveCount(0);
        await assertTaskArchived(
          await tasks.archive(data.teamKey, data.projectKey, before.taskNumber),
        );
        await page.reload();
        await expect(
          page.getByRole("heading", { name: "Task unavailable", exact: true }),
        ).toBeVisible({ timeout: 15_000 });
        await expect(ui.view.detailName).toHaveCount(0);
        await expect(ui.archive).toHaveCount(0);
        await ui.view.open(data.teamKey, data.projectKey);
        await expect(ui.view.row(before)).toHaveCount(0);
        await ui.view.filters.click();
        await expect(
          page.getByRole("button", { name: "Visibility", exact: true }),
        ).toHaveCount(0);
        await page.keyboard.press("Escape");
      });
    });
  test.describe("global observer", () => {
    test.use({ superAdminViewer: true });
    test("can read archived history without permission to archive active tasks", async ({
      taskArchivePage: ui,
      statusTask: before,
      taskData: data,
      tasks,
      page,
    }) => {
      await expect(ui.archive).toHaveCount(0);
      await assertTaskArchived(
        await tasks.archive(data.teamKey, data.projectKey, before.taskNumber),
      );
      await page.reload();
      await readOnly(ui, page, before);
      await ui.view.open(data.teamKey, data.projectKey);
      await ui.view.filter("Archived");
      await expect(ui.view.row(before)).toContainText("Archived");
    });
  });
});
