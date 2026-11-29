import {
  uiTest as test,
  expect,
} from "../../../src/fixtures/taskUpdateFixtures";
import { assertTask } from "../../../src/assertions/taskAssertions";
import { TaskViewPage } from "../../../src/pages/TaskViewPage";

test.describe("UI task updates", () => {
  test("owner edits and clears text, then reloads and finds the saved task in its list @smoke", async ({
    taskUpdatePage: ui,
    editableTask: before,
    taskData: data,
    tasks,
    page,
  }) => {
    const name = data.name("Renamed task");
    await ui.edit("name", "  " + name + "  ");
    await expect(ui.name).toHaveText(name);
    await ui.edit("description", "  Updated task purpose  ");
    await expect(ui.description).toHaveText("Updated task purpose");
    await ui.edit("description", "   ");
    expect(
      (
        await assertTask(
          await tasks.getTask(data.teamKey, data.projectKey, before.taskNumber),
        )
      ).description,
    ).toBe("");
    await ui.edit("description", "Final task purpose");
    await page.reload();
    await expect(ui.name).toHaveText(name);
    await expect(ui.description).toHaveText("Final task purpose");
    const stored = await assertTask(
      await tasks.getTask(data.teamKey, data.projectKey, before.taskNumber),
    );
    expect(stored).toMatchObject({
      taskNumber: before.taskNumber,
      status: before.status,
      assignedUser: before.assignedUser,
      supportUser: before.supportUser,
    });
    const view = new TaskViewPage(page);
    await view.open(data.teamKey, data.projectKey);
    await expect(view.row({ name })).toContainText("Final task purpose");
  });
  test("inline validation, input limits, cancellation and unchanged saves preserve persisted data", async ({
    taskUpdatePage: ui,
    editableTask: before,
    taskData: data,
    tasks,
  }) => {
    const name = await ui.beginEdit("name");
    await name.fill("   ");
    await expect(
      ui.editor("name").getByRole("button", { name: "Save", exact: true }),
    ).toBeDisabled();
    await expect(name).toHaveAttribute("maxlength", "100");
    await name.fill("N".repeat(101));
    await expect(name).toHaveValue("N".repeat(100));
    await ui
      .editor("name")
      .getByRole("button", { name: "Cancel", exact: true })
      .click();
    await expect(ui.name).toHaveText(before.name);
    const description = await ui.beginEdit("description");
    await expect(description).toHaveAttribute("maxlength", "2000");
    await description.fill("D".repeat(2001));
    await expect(description).toHaveValue("D".repeat(2000));
    await description.press("Escape");
    await expect(ui.description).toHaveText(before.description!);
    await ui.beginEdit("name");
    await ui.save("name");
    await expect(ui.name).toHaveText(before.name);
    expect(
      await assertTask(
        await tasks.getTask(data.teamKey, data.projectKey, before.taskNumber),
      ),
    ).toEqual(before);
    await ui.edit("name", "X");
    await expect(ui.name).toHaveText("X");
    expect(
      (
        await assertTask(
          await tasks.getTask(data.teamKey, data.projectKey, before.taskNumber),
        )
      ).name,
    ).toBe("X");
  });
  test("priority and schedule changes persist, keep status and enforce inclusive planning dates", async ({
    taskUpdatePage: ui,
    editableTask: before,
    taskData: data,
    tasks,
    page,
  }) => {
    await ui.choosePriority("CRITICAL");
    await expect(ui.priority).toContainText("Critical");
    await ui.chooseDay("start", 20);
    await expect
      .poll(async () => {
        const task = await assertTask(
          await tasks.getTask(data.teamKey, data.projectKey, before.taskNumber),
        );
        return [task.plannedStartDay, task.plannedDueDay];
      })
      .toEqual([
        before.plannedStartDay.slice(0, 8) + "20",
        before.plannedStartDay.slice(0, 8) + "20",
      ]);
    await expect(ui.date("start")).toContainText("20");
    await expect(ui.date("due")).toContainText("20");
    await ui.date("due").click();
    await expect(
      page.getByRole("grid").getByRole("button").filter({ hasText: /^15$/ }),
    ).toBeDisabled();
    await page.keyboard.press("Escape");
    await page.getByRole("grid").waitFor({ state: "hidden" });
    await ui.chooseDay("due", 25);
    await expect
      .poll(
        async () =>
          (
            await assertTask(
              await tasks.getTask(
                data.teamKey,
                data.projectKey,
                before.taskNumber,
              ),
            )
          ).plannedDueDay,
      )
      .toBe(before.plannedStartDay.slice(0, 8) + "25");
    await page.reload();
    await expect(ui.priority).toContainText("Critical");
    await expect(ui.date("start")).toContainText("20");
    await expect(ui.date("due")).toContainText("25");
    expect(
      (
        await assertTask(
          await tasks.getTask(data.teamKey, data.projectKey, before.taskNumber),
        )
      ).status,
    ).toBe(before.status);
  });
  test("assignment selectors exclude duplicates, clear support and persist new relationships", async ({
    taskUpdatePage: ui,
    editableTask: before,
    taskData: data,
    tasks,
    memberActors,
    page,
  }) => {
    for (const [field, email] of [
      ["assignee", memberActors.second.credentials.email],
      ["support", memberActors.first.credentials.email],
    ] as const) {
      await ui[field].click();
      await page
        .getByPlaceholder("Search user...", { exact: true })
        .fill(email);
      await expect(
        page.getByText("Loading members...", { exact: true }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("option").filter({ hasText: email }),
      ).toHaveCount(0);
      await page.keyboard.press("Escape");
      await page
        .getByPlaceholder("Search user...", { exact: true })
        .waitFor({ state: "hidden" });
    }
    await ui.clearSupport();
    await expect(ui.support).toContainText("Select support");
    await ui.chooseMember("assignee", memberActors.second.credentials.email);
    await expect(ui.assignee).toContainText("MemberTwo");
    await ui.chooseMember("support", memberActors.first.credentials.email);
    await expect(ui.support).toContainText("MemberOne");
    await page.reload();
    await expect(ui.assignee).toContainText("MemberTwo");
    await expect(ui.support).toContainText("MemberOne");
    expect(
      await assertTask(
        await tasks.getTask(data.teamKey, data.projectKey, before.taskNumber),
      ),
    ).toMatchObject({
      assignedUser: { id: memberActors.second.identity.user.userId },
      supportUser: { id: memberActors.first.identity.user.userId },
      status: before.status,
      taskNumber: before.taskNumber,
    });
  });
  test("a simulated details failure retains the draft and retries against the real server", async ({
    taskUpdatePage: ui,
    editableTask: before,
    taskData: data,
    tasks,
    page,
  }) => {
    const endpoint =
      "/api/teams/" +
      data.teamKey +
      "/projects/" +
      data.projectKey +
      "/tasks/" +
      before.taskNumber;
    let rejected = false;
    await page.route(
      (url) => url.pathname === endpoint,
      async (route) => {
        if (route.request().method() === "PATCH" && !rejected) {
          rejected = true;
          await route.fulfill({
            status: 503,
            json: { message: "Simulated task update failure" },
          });
        } else await route.continue();
      },
    );
    const name = data.name("Retained draft");
    await (await ui.beginEdit("name")).fill(name);
    await ui.save("name");
    await expect(ui.editor("name").getByRole("alert")).toContainText(
      "Simulated task update failure",
    );
    await expect(ui.input("name")).toHaveValue(name);
    expect(
      await assertTask(
        await tasks.getTask(data.teamKey, data.projectKey, before.taskNumber),
      ),
    ).toEqual(before);
    await ui.save("name");
    await expect(ui.name).toHaveText(name);
    expect(
      (
        await assertTask(
          await tasks.getTask(data.teamKey, data.projectKey, before.taskNumber),
        )
      ).name,
    ).toBe(name);
  });
  test("pending text saves disable the editor and prevent duplicate submissions or cancellation", async ({
    taskUpdatePage: ui,
    editableTask: before,
    taskData: data,
    tasks,
    page,
  }) => {
    const endpoint =
      "/api/teams/" +
      data.teamKey +
      "/projects/" +
      data.projectKey +
      "/tasks/" +
      before.taskNumber;
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let entered: () => void = () => {};
    const blocked = new Promise<void>((resolve) => {
      entered = resolve;
    });
    let requests = 0;
    await page.route(
      (url) => url.pathname === endpoint,
      async (route) => {
        if (route.request().method() === "PATCH") {
          requests++;
          entered();
          await gate;
        }
        await route.continue();
      },
    );
    const name = data.name("Pending edit");
    const input = await ui.beginEdit("name");
    await input.fill(name);
    try {
      await ui.save("name");
      await blocked;
      await expect(input).toBeDisabled();
      await expect(
        ui
          .editor("name")
          .getByRole("button", { name: "Saving...", exact: true }),
      ).toBeDisabled();
      await expect(
        ui.editor("name").getByRole("button", { name: "Cancel", exact: true }),
      ).toBeDisabled();
      await page.keyboard.press("Escape");
      await expect(input).toBeVisible();
      await page.keyboard.press("Enter");
      expect(requests).toBe(1);
    } finally {
      release();
    }
    await expect(ui.name).toHaveText(name);
    expect(
      (
        await assertTask(
          await tasks.getTask(data.teamKey, data.projectKey, before.taskNumber),
        )
      ).name,
    ).toBe(name);
    expect(requests).toBe(1);
  });
  test("archived task history exposes no detail, schedule or assignment editors", async ({
    taskUpdatePage: ui,
    editableTask: before,
    taskData: data,
    tasks,
    page,
  }) => {
    expect(
      (
        await tasks.archive(data.teamKey, data.projectKey, before.taskNumber)
      ).status(),
    ).toBe(204);
    await page.reload();
    await expect(ui.name).toHaveText(before.name);
    await expect(ui.name).toHaveAttribute("aria-disabled", "true");
    await expect(ui.description).toHaveAttribute("aria-disabled", "true");
    await expect(ui.metadata.getByRole("combobox")).toHaveCount(0);
    await expect(ui.metadata.getByRole("button")).toHaveCount(0);
  });
  test.describe("Team administrator", () => {
    test.use({ membershipViewer: "manager" });
    test("a global USER with team ADMIN membership edits details and assignments", async ({
      taskUpdatePage: ui,
      editableTask: before,
      taskData: data,
      tasks,
      browserAdmin,
    }) => {
      const name = data.name("Team administrator edit");
      await ui.edit("name", name);
      await ui.choosePriority("HIGH");
      await expect(ui.priority).toContainText("High");
      await ui.chooseMember("assignee", browserAdmin.credentials.email);
      await expect(ui.assignee).toContainText(
        browserAdmin.identity.user.firstName,
      );
      expect(
        await assertTask(
          await tasks.getTask(data.teamKey, data.projectKey, before.taskNumber),
        ),
      ).toMatchObject({
        name,
        priority: "HIGH",
        assignedUser: { id: browserAdmin.identity.user.userId },
        status: before.status,
      });
    });
  });
  test.describe("Regular assignee", () => {
    test.use({ membershipViewer: "member" });
    test("assignment does not grant access to management editors", async ({
      taskUpdatePage: ui,
      editableTask: before,
    }) => {
      await expect(ui.name).toHaveText(before.name);
      await expect(ui.name).toHaveAttribute("aria-disabled", "true");
      await expect(ui.description).toHaveAttribute("aria-disabled", "true");
      await expect(ui.priority).toHaveCount(0);
      await expect(ui.assignee).toHaveCount(0);
      await expect(ui.support).toHaveCount(0);
      await expect(ui.date("start")).toHaveCount(0);
      await expect(ui.date("due")).toHaveCount(0);
    });
  });
  test.describe("Global observer", () => {
    test.use({ superAdminViewer: true });
    test("global administration alone does not expose task editing controls", async ({
      taskUpdatePage: ui,
      editableTask: before,
    }) => {
      await expect(ui.name).toHaveText(before.name);
      await expect(ui.name).toHaveAttribute("aria-disabled", "true");
      await expect(ui.description).toHaveAttribute("aria-disabled", "true");
      await expect(ui.metadata.getByRole("combobox")).toHaveCount(0);
      await expect(ui.metadata.getByRole("button")).toHaveCount(0);
    });
  });
});
