import type { Locator, Page } from "@playwright/test";
import { TaskViewPage } from "./TaskViewPage";

export class TaskArchivePage {
  readonly view: TaskViewPage;
  readonly archive: Locator;
  readonly dialog: Locator;
  readonly confirm: Locator;
  readonly cancel: Locator;
  readonly header: Locator;
  constructor(page: Page) {
    this.view = new TaskViewPage(page);
    this.archive = page.getByRole("button", {
      name: "Archive task",
      exact: true,
    });
    this.dialog = page.getByRole("alertdialog", {
      name: "Archive task",
      exact: true,
    });
    this.confirm = this.dialog.getByRole("button", {
      name: "Archive",
      exact: true,
    });
    this.cancel = this.dialog.getByRole("button", {
      name: "Cancel",
      exact: true,
    });
    this.header = this.view.detailName.locator(
      "xpath=ancestor::div[contains(@class, 'border-b')][1]",
    );
  }
  async openConfirmation(): Promise<void> {
    await this.archive.click();
  }
  async confirmArchive(): Promise<void> {
    await this.openConfirmation();
    await this.confirm.click();
  }
  projectPath(team: string, project: string): string {
    return (
      "/teams/" +
      encodeURIComponent(team) +
      "/projects/" +
      encodeURIComponent(project)
    );
  }
}
