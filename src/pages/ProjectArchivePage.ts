import type { Locator, Page } from "@playwright/test";

export class ProjectArchivePage {
  readonly archiveButton: Locator;
  readonly dialog: Locator;
  readonly confirm: Locator;
  readonly cancel: Locator;

  constructor(page: Page) {
    this.archiveButton = page.getByRole("button", {
      name: "Archive project",
      exact: true,
    });
    this.dialog = page.getByRole("alertdialog", {
      name: "Archive project",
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
  }

  async openConfirmation(): Promise<void> {
    await this.archiveButton.click();
  }

  async confirmArchive(): Promise<void> {
    await this.openConfirmation();
    await this.confirm.click();
  }

  listPath(teamKey: string): string {
    return "/teams/" + encodeURIComponent(teamKey) + "/projects";
  }
}
