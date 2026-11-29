import type { Locator, Page } from "@playwright/test";
import { TaskViewPage } from "./TaskViewPage";
import type { TaskStatus } from "../models/tasks/Task";

export class TaskStatusPage {
  readonly view: TaskViewPage;
  readonly status: Locator;
  readonly feedback: Locator;
  constructor(private readonly page: Page) {
    this.view = new TaskViewPage(page);
    this.status = this.view.metadata.getByRole("combobox", {
      name: "Task status",
      exact: true,
    });
    this.feedback = page.locator("[data-task-movement-feedback]");
  }
  async choose(label: string): Promise<void> {
    await this.status.click();
    await this.page.getByRole("option", { name: label, exact: true }).click();
    await this.page.getByRole("listbox").waitFor({ state: "hidden" });
  }
  async board(team: string, project: string): Promise<void> {
    await this.view.open(team, project);
    await this.view.show("Board");
    // Columns load independently; measure keyboard destinations after skeletons resolve.
    await this.view.board
      .locator(".animate-pulse")
      .first()
      .waitFor({ state: "hidden" });
  }
  column(status: TaskStatus): Locator {
    return this.view.board.locator('[data-board-status="' + status + '"]');
  }
  handle(number: number): Locator {
    return this.view.board.locator('[data-task-handle="' + number + '"]');
  }
  async pickUp(number: number): Promise<void> {
    const handle = this.handle(number);
    await handle.scrollIntoViewIfNeeded();
    await handle.press("Space");
    await this.page
      .locator('[data-task-handle="' + number + '"][aria-pressed="true"]')
      .waitFor();
    // Activation renders before the sensor's deferred keyboard listener is attached.
    // Playwright waits for stable layout here, after pickup, before the next key.
    await handle.scrollIntoViewIfNeeded();
  }
  async keyboardMove(number: number): Promise<void> {
    await this.pickUp(number);
    await this.page
      .getByText("Current status To Do.", { exact: true })
      .waitFor();
    await this.page.keyboard.press("ArrowRight");
    await this.page
      .getByText("Move to In Progress.", { exact: true })
      .waitFor();
    await this.page.keyboard.press("Space");
  }
  async pointerMove(number: number, target: TaskStatus): Promise<void> {
    const handle = this.handle(number);
    const column = this.column(target);
    await handle.scrollIntoViewIfNeeded();
    const source = await handle.boundingBox();
    await column.scrollIntoViewIfNeeded();
    const destination = await column.boundingBox();
    if (!source || !destination)
      throw new Error("Board movement requires visible geometry.");
    await this.page.mouse.move(
      source.x + source.width / 2,
      source.y + source.height / 2,
    );
    await this.page.mouse.down();
    await this.page.mouse.move(
      source.x + source.width / 2 + 10,
      source.y + source.height / 2,
      { steps: 3 },
    );
    await this.page.mouse.move(
      destination.x + destination.width / 2,
      destination.y + 65,
      { steps: 15 },
    );
    await this.page.mouse.up();
  }
}
