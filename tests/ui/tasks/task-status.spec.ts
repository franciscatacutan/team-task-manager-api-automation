import {
  uiTest as test,
  expect,
} from "../../../src/fixtures/taskStatusFixtures";
import { assertTask } from "../../../src/assertions/taskAssertions";
import type { Task, TaskStatus } from "../../../src/models/tasks/Task";
import type { TasksClient } from "../../../src/api/TasksClient";
import type { TaskData } from "../../../src/data/TaskData";

const read = async (tasks: TasksClient, data: TaskData, task: Task) =>
  assertTask(
    await tasks.getTask(data.teamKey, data.projectKey, task.taskNumber),
  );
const endpoint = (data: TaskData, task: Task) =>
  `/api/teams/${data.teamKey}/projects/${data.projectKey}/tasks/${task.taskNumber}/status`;
const labels: Partial<Record<TaskStatus, string>> = {
  TODO: "To Do",
  IN_PROGRESS: "In Progress",
  IN_REVIEW: "In Review",
  ON_HOLD: "On Hold",
  DONE: "Done",
  CANCELLED: "Cancelled",
};
test.describe("UI task status", () => {
  test("dropdown enforces workflow, persists dates and supports reopening before terminal cancellation @smoke", async ({
    taskStatusPage: ui,
    statusTask: before,
    taskData: data,
    tasks,
    page,
  }) => {
    await ui.status.click();
    await expect(page.getByRole("option")).toHaveText([
      "To Do",
      "In Progress",
      "In Review",
      "On Hold",
      "Done",
      "Cancelled",
    ]);
    await page.keyboard.press("Escape");
    await page.getByRole("listbox").waitFor({ state: "hidden" });
    let start: string | null = null;
    for (const state of [
      "IN_PROGRESS",
      "IN_REVIEW",
      "DONE",
      "ON_HOLD",
      "IN_PROGRESS",
      "DONE",
      "IN_REVIEW",
      "CANCELLED",
    ] as const) {
      await ui.choose(labels[state]!);
      await expect(ui.status).toHaveText(labels[state]!);
      const stored = await read(tasks, data, before);
      expect(stored.status).toBe(state);
      if (!start) {
        start = stored.actualStartDate;
        expect(start).not.toBeNull();
      }
      expect(stored.actualStartDate).toBe(start);
      if (state === "DONE") {
        expect(stored.actualCompletionDate).not.toBeNull();
        await ui.status.click();
        await expect(page.getByRole("option")).toHaveText([
          "Done",
          "In Review",
          "On Hold",
        ]);
        await page.keyboard.press("Escape");
        await page.getByRole("listbox").waitFor({ state: "hidden" });
      } else expect(stored.actualCompletionDate).toBeNull();
    }
    await expect(ui.status).toBeDisabled();
    await page.reload();
    await expect(ui.status).toHaveText("Cancelled");
    await expect(ui.status).toBeDisabled();
    expect((await read(tasks, data, before)).actualStartDate).toBe(start);
  });
  test("keyboard board movement can be cancelled then confirmed with persisted status", async ({
    taskStatusPage: ui,
    statusTask: before,
    taskData: data,
    tasks,
    page,
  }) => {
    await ui.board(data.teamKey, data.projectKey);
    const handle = ui.handle(before.taskNumber);
    await handle.scrollIntoViewIfNeeded();
    await handle.focus();
    await page.keyboard.press("Space");
    await expect(handle).toHaveAttribute("aria-pressed", "true");
    await expect(
      page.getByText("Current status To Do.", { exact: true }),
    ).toBeVisible();
    await page.keyboard.press("ArrowRight");

    await expect(
      page.getByText("Move to In Progress.", { exact: true }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(handle).not.toHaveAttribute("aria-pressed", "true");
    expect(await read(tasks, data, before)).toEqual(before);
    await ui.keyboardMove(before.taskNumber);
    await expect(
      ui.column("IN_PROGRESS").getByRole("button", {
        name: `Open task #${before.taskNumber}: ${before.name}`,
        exact: true,
      }),
    ).toBeVisible();
    expect((await read(tasks, data, before)).status).toBe("IN_PROGRESS");
    await page.reload();
    await expect(
      ui.column("IN_PROGRESS").getByRole("button", {
        name: `Open task #${before.taskNumber}: ${before.name}`,
        exact: true,
      }),
    ).toBeVisible();
  });
  test("pointer dragging moves a task between allowed board columns", async ({
    taskStatusPage: ui,
    statusTask: before,
    taskData: data,
    tasks,
    page,
  }) => {
    await ui.board(data.teamKey, data.projectKey);
    await expect(ui.handle(before.taskNumber)).toBeEnabled();
    await ui.pointerMove(before.taskNumber, "IN_PROGRESS");
    const card = ui.column("IN_PROGRESS").getByRole("button", {
      name: `Open task #${before.taskNumber}: ${before.name}`,
      exact: true,
    });
    await expect(card).toBeVisible();
    expect((await read(tasks, data, before)).status).toBe("IN_PROGRESS");
    await page.reload();
    await expect(card).toBeVisible();
  });
  test("a modal status change refreshes the filtered board and list without changing another task", async ({
    taskStatusPage: ui,
    statusTask: before,
    taskData: data,
    tasks,
    page,
  }) => {
    const other = await data.createTask();
    await ui.board(data.teamKey, data.projectKey);
    await ui.view.filter("To Do");
    await ui.view.card(before).click();
    await expect(
      page.getByRole("dialog", {
        name: `Task #${before.taskNumber}`,
        exact: true,
      }),
    ).toBeVisible();
    await ui.choose("In Progress");
    await expect(ui.status).toHaveText("In Progress");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(ui.view.card(before)).toHaveCount(0);
    await expect(ui.view.card(other)).toBeVisible();
    await ui.view.reset();
    await ui.view.filter("In Progress");
    await expect(ui.view.card(before)).toBeVisible();
    await expect(ui.view.card(other)).toHaveCount(0);
    await ui.view.show("List");
    await expect(ui.view.row(before)).toContainText("In Progress");
    expect((await read(tasks, data, other)).status).toBe("TODO");
  });
  test("a failed board request keeps persisted state and offers a real retry", async ({
    taskStatusPage: ui,
    statusTask: before,
    taskData: data,
    tasks,
    page,
  }) => {
    let requests = 0;
    await page.route(
      (url) => url.pathname === endpoint(data, before),
      async (route) => {
        if (route.request().method() === "PATCH" && ++requests === 1)
          await route.fulfill({
            status: 503,
            contentType: "application/json",
            body: JSON.stringify({ message: "Simulated status failure" }),
          });
        else await route.continue();
      },
    );
    await ui.board(data.teamKey, data.projectKey);
    await ui.pointerMove(before.taskNumber, "IN_PROGRESS");
    await expect(ui.feedback.getByRole("alert")).toContainText(
      "Simulated status failure",
    );
    expect(await read(tasks, data, before)).toEqual(before);
    await expect(
      ui.column("TODO").getByRole("button", {
        name: `Open task #${before.taskNumber}: ${before.name}`,
        exact: true,
      }),
    ).toBeVisible();
    await ui.feedback
      .getByRole("button", {
        name: `Retry moving task #${before.taskNumber} to In Progress`,
        exact: true,
      })
      .click();
    await expect(
      ui.column("IN_PROGRESS").getByRole("button", {
        name: `Open task #${before.taskNumber}: ${before.name}`,
        exact: true,
      }),
    ).toBeVisible();
    expect((await read(tasks, data, before)).status).toBe("IN_PROGRESS");
    expect(requests).toBe(2);
  });
  test("pending board saves lock movement and send only one request", async ({
    taskStatusPage: ui,
    statusTask: before,
    taskData: data,
    tasks,
    page,
  }) => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let requests = 0;
    await page.route(
      (url) => url.pathname === endpoint(data, before),
      async (route) => {
        if (route.request().method() === "PATCH") {
          requests++;
          await gate;
        }
        await route.continue();
      },
    );
    await ui.board(data.teamKey, data.projectKey);
    try {
      await ui.pointerMove(before.taskNumber, "IN_PROGRESS");
      await expect(ui.feedback).toContainText(
        `Moving task #${before.taskNumber} to In Progress`,
      );
      await expect(ui.handle(before.taskNumber)).toBeDisabled();
      // Pending UI renders before the deferred movement callback reaches the route.
      await expect.poll(() => requests).toBe(1);
      await page.keyboard.press("Space");
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("Space");
      expect(requests).toBe(1);
      expect((await read(tasks, data, before)).status).toBe("TODO");
    } finally {
      release();
    }
    await expect(
      ui.column("IN_PROGRESS").getByRole("button", {
        name: `Open task #${before.taskNumber}: ${before.name}`,
        exact: true,
      }),
    ).toBeVisible();
    expect((await read(tasks, data, before)).status).toBe("IN_PROGRESS");
    expect(requests).toBe(1);
  });
  test("archived task history exposes no status editor", async ({
    taskStatusPage: ui,
    statusTask: before,
    taskData: data,
    tasks,
    page,
  }) => {
    expect(
      (
        await tasks.archive(data.teamKey, data.projectKey, before.taskNumber)
      ).status(),
    ).toBe(204);
    const snapshot = await read(tasks, data, before);
    await page.reload();
    await expect(ui.view.detailName).toHaveText(before.name);
    await expect(ui.view.detailName).toHaveAttribute("aria-disabled", "true");
    await expect(ui.status).toHaveCount(0);
    expect(await read(tasks, data, before)).toEqual(snapshot);
  });
  test.describe("team administrator", () => {
    test.use({ membershipViewer: "manager" });
    test("a global USER team ADMIN can change status", async ({
      taskStatusPage: ui,
      statusTask: before,
      taskData: data,
      tasks,
    }) => {
      await ui.choose("Done");
      await expect(ui.status).toHaveText("Done");
      expect((await read(tasks, data, before)).status).toBe("DONE");
    });
  });
  test.describe("assignee", () => {
    test.use({ membershipViewer: "member" });
    test("an assignee changes status then loses the editor after reassignment", async ({
      taskStatusPage: ui,
      statusTask: before,
      taskData: data,
      tasks,
      browserAdmin,
      page,
    }) => {
      await ui.choose("In Progress");
      await expect(ui.status).toHaveText("In Progress");
      expect((await read(tasks, data, before)).status).toBe("IN_PROGRESS");
      await assertTask(
        await tasks.changeAssignee(
          data.teamKey,
          data.projectKey,
          before.taskNumber,
          browserAdmin.identity.user.userId,
        ),
      );
      await page.reload();
      await expect(ui.view.detailName).toHaveText(before.name);
      await expect(ui.status).toHaveCount(0);
      await ui.board(data.teamKey, data.projectKey);
      await expect(ui.handle(before.taskNumber)).toBeDisabled();
    });
  });
  test.describe("support", () => {
    test.use({ statusAsSupport: true });
    test("support can change status without management permissions", async ({
      taskStatusPage: ui,
      statusTask: before,
      taskData: data,
      tasks,
    }) => {
      await ui.choose("On Hold");
      await expect(ui.status).toHaveText("On Hold");
      expect((await read(tasks, data, before)).status).toBe("ON_HOLD");
      await expect(ui.view.detailName).toHaveAttribute("aria-disabled", "true");
    });
  });
  test.describe("global observer", () => {
    test.use({ superAdminViewer: true });
    test("global SUPER_ADMIN observation grants no status editor or board movement", async ({
      taskStatusPage: ui,
      statusTask: before,
      taskData: data,
      tasks,
    }) => {
      await expect(ui.status).toHaveCount(0);
      await ui.board(data.teamKey, data.projectKey);
      await expect(ui.view.card(before)).toBeVisible();
      await expect(ui.handle(before.taskNumber)).toBeDisabled();
      expect(await read(tasks, data, before)).toEqual(before);
    });
  });
});
