import {
  uiTest as test,
  expect,
} from "../../../src/fixtures/taskCreationFixtures";
import { assertTasks } from "../../../src/assertions/taskAssertions";

test.describe("UI task creation", () => {
  test("owner creates an assigned task with support and schedule, retained after reload @smoke", async ({
    taskPage: ui,
    taskData: data,
    tasks,
    memberActors,
    page,
  }) => {
    const payload = data.payload();
    await ui.openCreate();
    await ui.fill(
      payload.name,
      payload.description || "",
      memberActors.first.credentials.email,
    );
    await ui.chooseMember("support", memberActors.second.credentials.email);
    await expect(ui.submit).toBeEnabled();
    await ui.submit.click();
    await expect(ui.dialog).toBeHidden();
    await expect(ui.row(payload.name)).toContainText("To Do");
    await expect(ui.row(payload.name)).toContainText("High");
    await page.reload();
    await expect(ui.row(payload.name)).toBeVisible();
    const stored = await assertTasks(
      await tasks.list(data.teamKey, data.projectKey),
    );
    expect(stored.totalElements).toBe(1);
    expect(stored.content[0]).toMatchObject({
      name: payload.name,
      description: payload.description,
      taskNumber: 1,
      status: "TODO",
      priority: "HIGH",
      assignedUser: { id: data.assigneeId },
      supportUser: { id: memberActors.second.identity.user.userId },
      actualStartDate: null,
      actualCompletionDate: null,
      deletedAt: null,
      readOnly: false,
    });
    expect(stored.content[0]?.plannedStartDay.endsWith("-15")).toBe(true);
    expect(stored.content[0]?.plannedDueDay).toBe(
      stored.content[0]?.plannedStartDay,
    );
  });
  test("a trimmed one-character name and empty description can create without support", async ({
    taskPage: ui,
    taskData: data,
    tasks,
    memberActors,
  }) => {
    await ui.openCreate();
    await ui.fill("  A  ", "", memberActors.first.credentials.email);
    await ui.submit.click();
    await expect(ui.dialog).toBeHidden();
    await expect(ui.row("A")).toBeVisible();
    const stored = await assertTasks(
      await tasks.list(data.teamKey, data.projectKey),
    );
    expect(stored.totalElements).toBe(1);
    expect(stored.content[0]).toMatchObject({
      name: "A",
      description: "",
      supportUser: null,
    });
  });
  test("required fields, trimmed blank names and input limits prevent invalid submission", async ({
    taskPage: ui,
    taskData: data,
    tasks,
    memberActors,
    page,
  }) => {
    let submissions = 0;
    page.on("request", (request) => {
      if (
        request.method() === "POST" &&
        new URL(request.url()).pathname.endsWith("/tasks")
      )
        submissions++;
    });
    await ui.openCreate();
    await expect(ui.submit).toBeDisabled();
    await ui.name.fill(data.name());
    await expect(ui.submit).toBeDisabled();
    await ui.choosePriority("LOW");
    await expect(ui.submit).toBeDisabled();
    await ui.chooseMember("assignee", memberActors.first.credentials.email);
    await expect(ui.submit).toBeDisabled();
    await ui.chooseDay("start", 15);
    await expect(ui.submit).toBeDisabled();
    await ui.chooseDay("due", 15);
    await expect(ui.submit).toBeEnabled();
    await ui.name.fill("   ");
    await expect(
      ui.form.getByText("Name is required", { exact: true }),
    ).toBeVisible();
    await expect(ui.submit).toBeDisabled();
    await expect(ui.name).toHaveAttribute("maxlength", "100");
    await expect(ui.description).toHaveAttribute("maxlength", "2000");
    await ui.name.fill("N".repeat(101));
    await expect(ui.name).toHaveValue("N".repeat(100));
    await ui.description.fill("D".repeat(2001));
    await expect(ui.description).toHaveValue("D".repeat(2000));
    expect(submissions).toBe(0);
    expect(
      (await assertTasks(await tasks.list(data.teamKey, data.projectKey)))
        .totalElements,
    ).toBe(0);
  });
  test("assignee and support selectors exclude one another and optional support can be cleared", async ({
    taskPage: ui,
    taskData: data,
    tasks,
    memberActors,
    page,
  }) => {
    await ui.openCreate();
    const payload = data.payload();
    await ui.fill(
      payload.name,
      payload.description || "",
      memberActors.first.credentials.email,
    );
    await ui.support.click();
    await page
      .getByPlaceholder("Search user...", { exact: true })
      .fill(memberActors.first.credentials.email);
    await expect(
      page.getByText("Loading members...", { exact: true }),
    ).toHaveCount(0);
    await expect(
      page
        .getByRole("option")
        .filter({ hasText: memberActors.first.credentials.email }),
    ).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page
      .getByPlaceholder("Search user...", { exact: true })
      .waitFor({ state: "hidden" });
    await ui.chooseMember("support", memberActors.second.credentials.email);
    await ui.assignee.click();
    await page
      .getByPlaceholder("Search user...", { exact: true })
      .fill(memberActors.second.credentials.email);
    await expect(
      page.getByText("Loading members...", { exact: true }),
    ).toHaveCount(0);
    await expect(
      page
        .getByRole("option")
        .filter({ hasText: memberActors.second.credentials.email }),
    ).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page
      .getByPlaceholder("Search user...", { exact: true })
      .waitFor({ state: "hidden" });
    await ui.support.click();
    await page.getByRole("option", { name: "None", exact: true }).click();
    await expect(ui.support).toContainText("Select support");
    await ui.submit.click();
    await expect(ui.dialog).toBeHidden();
    expect(
      (await assertTasks(await tasks.list(data.teamKey, data.projectKey)))
        .content[0]?.supportUser,
    ).toBeNull();
  });
  test("schedule controls enforce ordering and adjust the due day when the start moves later", async ({
    taskPage: ui,
    taskData: data,
    tasks,
    memberActors,
    page,
  }) => {
    const payload = data.payload();
    await ui.openCreate();
    await ui.fill(
      payload.name,
      "Schedule boundary",
      memberActors.first.credentials.email,
    );
    await ui.chooseDay("start", 20);
    await expect(ui.due).toContainText("20");
    await ui.due.click();
    await expect(
      page.getByRole("grid").getByRole("button").filter({ hasText: /^15$/ }),
    ).toBeDisabled();
    await page.keyboard.press("Escape");
    await page
      .getByPlaceholder("Search user...", { exact: true })
      .waitFor({ state: "hidden" });
    await ui.submit.click();
    await expect(ui.dialog).toBeHidden();
    const stored = (
      await assertTasks(await tasks.list(data.teamKey, data.projectKey))
    ).content[0];
    expect(stored?.plannedStartDay.endsWith("-20")).toBe(true);
    expect(stored?.plannedDueDay).toBe(stored?.plannedStartDay);
  });
  test("cancel discards the complete draft and reopens with empty required fields", async ({
    taskPage: ui,
    taskData: data,
    tasks,
    memberActors,
  }) => {
    await ui.openCreate();
    await ui.fill(
      data.name(),
      "Canceled draft",
      memberActors.first.credentials.email,
    );
    await ui.chooseMember("support", memberActors.second.credentials.email);
    await ui.cancel.click();
    await expect(ui.dialog).toBeHidden();
    expect(
      (await assertTasks(await tasks.list(data.teamKey, data.projectKey)))
        .totalElements,
    ).toBe(0);
    await ui.openCreate();
    await expect(ui.name).toHaveValue("");
    await expect(ui.description).toHaveValue("");
    await expect(ui.priority).toContainText("Select priority");
    await expect(ui.assignee).toContainText("Select assignee");
    await expect(ui.support).toContainText("Select support");
    await expect(ui.start).toContainText("Pick a date");
    await expect(ui.due).toContainText("Pick a date");
    await expect(ui.submit).toBeDisabled();
  });
  test("a simulated create failure preserves the full draft and retries against the real API", async ({
    taskPage: ui,
    taskData: data,
    tasks,
    memberActors,
    page,
  }) => {
    const endpoint =
      "/api/teams/" + data.teamKey + "/projects/" + data.projectKey + "/tasks";
    let rejected = false;
    await page.route(
      (url) => url.pathname === endpoint,
      async (route) => {
        if (!rejected && route.request().method() === "POST") {
          rejected = true;
          await route.fulfill({
            status: 503,
            json: { message: "Simulated task creation failure" },
          });
        } else await route.continue();
      },
    );
    const payload = data.payload();
    await ui.openCreate();
    await ui.fill(
      payload.name,
      payload.description || "",
      memberActors.first.credentials.email,
    );
    await ui.chooseMember("support", memberActors.second.credentials.email);
    const start = await ui.start.textContent(),
      due = await ui.due.textContent();
    await ui.submit.click();
    await expect(ui.form.getByRole("alert")).toContainText(
      "Simulated task creation failure",
    );
    await expect(ui.name).toHaveValue(payload.name);
    await expect(ui.description).toHaveValue(payload.description || "");
    await expect(ui.priority).toContainText("High");
    await expect(ui.assignee).toContainText("MemberOne");
    await expect(ui.support).toContainText("MemberTwo");
    await expect(ui.start).toHaveText(start || "");
    await expect(ui.due).toHaveText(due || "");
    expect(
      (await assertTasks(await tasks.list(data.teamKey, data.projectKey)))
        .totalElements,
    ).toBe(0);
    await ui.submit.click();
    await expect(ui.dialog).toBeHidden();
    await expect(ui.row(payload.name)).toBeVisible();
    expect(
      (await assertTasks(await tasks.list(data.teamKey, data.projectKey)))
        .totalElements,
    ).toBe(1);
  });
  test("pending creation locks controls and dismissal and prevents duplicate submission", async ({
    taskPage: ui,
    taskData: data,
    tasks,
    memberActors,
    page,
  }) => {
    const endpoint =
      "/api/teams/" + data.teamKey + "/projects/" + data.projectKey + "/tasks";
    let release: () => void = () => {};
    let entered: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const blocked = new Promise<void>((resolve) => {
      entered = resolve;
    });
    let submissions = 0;
    await page.route(
      (url) => url.pathname === endpoint,
      async (route) => {
        if (route.request().method() === "POST") {
          submissions++;
          entered();
          await gate;
        }
        await route.continue();
      },
    );
    const payload = data.payload();
    await ui.openCreate();
    await ui.fill(
      payload.name,
      "Pending draft",
      memberActors.first.credentials.email,
    );
    try {
      await ui.submit.click();
      await blocked;
      await expect(ui.form).toHaveAttribute("aria-busy", "true");
      for (const control of [
        ui.name,
        ui.description,
        ui.priority,
        ui.assignee,
        ui.support,
        ui.start,
        ui.due,
        ui.submit,
        ui.cancel,
      ])
        await expect(control).toBeDisabled();
      await page.keyboard.press("Escape");
      await expect(ui.dialog).toBeVisible();
      await ui.form.dispatchEvent("submit");
      expect(submissions).toBe(1);
    } finally {
      release();
    }
    await expect(ui.dialog).toBeHidden();
    await expect(ui.row(payload.name)).toBeVisible();
    expect(
      (await assertTasks(await tasks.list(data.teamKey, data.projectKey)))
        .totalElements,
    ).toBe(1);
    expect(submissions).toBe(1);
  });
  test.describe("Team administrator", () => {
    test.use({ membershipViewer: "manager" });
    test("a global USER with team ADMIN membership creates a task", async ({
      taskPage: ui,
      taskData: data,
      tasks,
      memberActors,
    }) => {
      const payload = data.payload();
      await ui.openCreate();
      await ui.fill(
        payload.name,
        "Team administrator creation",
        memberActors.first.credentials.email,
      );
      await ui.submit.click();
      await expect(ui.dialog).toBeHidden();
      await expect(ui.row(payload.name)).toBeVisible();
      expect(
        (await assertTasks(await tasks.list(data.teamKey, data.projectKey)))
          .totalElements,
      ).toBe(1);
    });
  });
  test.describe("Regular member", () => {
    test.use({ membershipViewer: "member" });
    test("task creation controls are hidden for regular members", async ({
      taskPage: ui,
      page,
    }) => {
      await expect(ui.listTab).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Create task", exact: true }),
      ).toHaveCount(0);
    });
  });
  test.describe("Global observer", () => {
    test.use({ superAdminViewer: true });
    test("global administration alone does not expose task creation", async ({
      taskPage: ui,
      page,
    }) => {
      await expect(ui.listTab).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Create task", exact: true }),
      ).toHaveCount(0);
    });
  });
  test("archived project history does not expose task creation controls", async ({
    taskPage: ui,
    taskData: data,
    projects,
    page,
  }) => {
    expect(
      (await projects.archive(data.teamKey, data.projectKey)).status(),
    ).toBe(204);
    await page.reload();
    await expect(ui.listTab).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Create task", exact: true }),
    ).toHaveCount(0);
  });
});
