import type { Locator, Page } from "@playwright/test";
import { TaskViewPage } from "./TaskViewPage";
import type { TaskPriority } from "../models/tasks/Task";

type TextField = "name" | "description";
export class TaskUpdatePage {
  readonly name: Locator;
  readonly description: Locator;
  readonly metadata: Locator;
  readonly priority: Locator;
  readonly assignee: Locator;
  readonly support: Locator;
  readonly descriptionRegion: Locator;
  private readonly view: TaskViewPage;
  constructor(private readonly page: Page) {
    this.view = new TaskViewPage(page);
    this.name = this.view.detailName;
    this.description = this.view.detailDescription;
    this.metadata = this.view.metadata;
    this.descriptionRegion = page
      .getByRole("heading", { name: "Description", exact: true })
      .locator("xpath=ancestor::section[1]");
    this.priority = this.metadata.getByRole("combobox", {
      name: "Priority",
      exact: true,
    });
    this.assignee = this.metadata.getByRole("combobox", {
      name: "Select assignee",
      exact: true,
    });
    this.support = this.metadata.getByRole("combobox", {
      name: "Select support",
      exact: true,
    });
  }
  async open(team: string, project: string, number: number): Promise<void> {
    await this.view.openDetail(team, project, number);
  }
  input(field: TextField): Locator {
    return field === "name"
      ? this.page.getByRole("textbox", { name: "Edit name", exact: true })
      : this.descriptionRegion.getByRole("textbox");
  }
  editor(field: TextField): Locator {
    return field === "name"
      ? this.input(field).locator("xpath=ancestor::fieldset[1]/..")
      : this.descriptionRegion;
  }
  async beginEdit(field: TextField): Promise<Locator> {
    await this[field].click();
    return this.input(field);
  }
  async save(field: TextField): Promise<void> {
    await this.editor(field)
      .getByRole("button", { name: /^(Save|Retry save)$/ })
      .click();
  }
  async edit(field: TextField, text: string): Promise<void> {
    await (await this.beginEdit(field)).fill(text);
    await this.save(field);
    await this[field].waitFor({ state: "visible" });
  }
  async choosePriority(priority: TaskPriority): Promise<void> {
    await this.priority.click();
    await this.page
      .getByRole("option", {
        name: priority[0] + priority.slice(1).toLowerCase(),
        exact: true,
      })
      .click();
    await this.page.getByRole("listbox").waitFor({ state: "hidden" });
  }
  async chooseMember(
    field: "assignee" | "support",
    email: string,
  ): Promise<void> {
    await this[field].click();
    const search = this.page.getByPlaceholder("Search user...", {
      exact: true,
    });
    await search.fill(email);
    await this.page.getByRole("option").filter({ hasText: email }).click();
    await search.waitFor({ state: "hidden" });
  }
  async clearSupport(): Promise<void> {
    await this.support.click();
    await this.page.getByRole("option", { name: "None", exact: true }).click();
    await this.page
      .getByPlaceholder("Search user...", { exact: true })
      .waitFor({ state: "hidden" });
  }
  date(field: "start" | "due"): Locator {
    return this.metadata
      .getByText(
        field === "start" ? "Planned Start Date" : "Planned Due Date",
        { exact: true },
      )
      .locator("..")
      .getByRole("button");
  }
  async chooseDay(field: "start" | "due", day: number): Promise<void> {
    await this.date(field).click();
    await this.page
      .getByRole("grid")
      .getByRole("button")
      .filter({ hasText: new RegExp("^" + day + "$") })
      .click();
    await this.page.keyboard.press("Escape");
    await this.page.getByRole("grid").waitFor({ state: "hidden" });
  }
}
