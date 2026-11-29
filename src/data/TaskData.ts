import { randomUUID } from "node:crypto";
import type { TasksClient } from "../api/TasksClient";
import type {
  CreateTaskPayload,
  CreateTaskRequest,
} from "../models/tasks/Task";
import { assertTask, assertTasks } from "../assertions/taskAssertions";

/** Owns task numbers within exactly one disposable project created by this test. */
export class TaskData {
  readonly marker = randomUUID();
  private counter = 0;
  private readonly numbers = new Set<number>();
  constructor(
    readonly teamKey: string,
    readonly projectKey: string,
    private readonly owner: TasksClient,
    readonly assigneeId: string,
  ) {}
  name(label = "Automation Task"): string {
    return label + " " + this.marker + "-" + ++this.counter;
  }
  payload(): CreateTaskRequest {
    return {
      name: this.name(),
      description: "Disposable task " + this.marker,
      priority: "MEDIUM",
      plannedStartDate: "2030-06-10",
      plannedDueDate: "2030-06-15",
      assigneeId: this.assigneeId,
    };
  }
  async create(
    payload: CreateTaskPayload = this.payload(),
    client = this.owner,
  ) {
    const response = await client.create(
      this.teamKey,
      this.projectKey,
      payload,
    );
    if (response.status() === 201) {
      const body: unknown = await response.json();
      if (
        !body ||
        typeof body !== "object" ||
        !("taskNumber" in body) ||
        typeof body.taskNumber !== "number" ||
        !Number.isSafeInteger(body.taskNumber) ||
        body.taskNumber < 1
      )
        throw new Error("Created task has no valid cleanup number.");
      this.numbers.add(body.taskNumber);
    }
    return response;
  }
  async createTask(
    payload: CreateTaskPayload = this.payload(),
    client = this.owner,
  ) {
    return assertTask(await this.create(payload, client), 201);
  }
  async cleanup(): Promise<void> {
    const failures: Error[] = [];
    try {
      // The fixture owns the entire disposable project, including UI-created or unexpected records.
      const first = await assertTasks(
        await this.owner.list(this.teamKey, this.projectKey, {
          deletedFilter: "ALL",
          size: 100,
        }),
      );
      for (const task of first.content) this.numbers.add(task.taskNumber);
      for (let page = 1; page < first.totalPages; page++) {
        const next = await assertTasks(
          await this.owner.list(this.teamKey, this.projectKey, {
            deletedFilter: "ALL",
            size: 100,
            page,
          }),
        );
        for (const task of next.content) this.numbers.add(task.taskNumber);
      }
    } catch (error) {
      failures.push(
        error instanceof Error
          ? error
          : new Error("Task cleanup lookup failed."),
      );
    }
    for (const number of this.numbers) {
      try {
        const current = await assertTask(
          await this.owner.getTask(this.teamKey, this.projectKey, number),
        );
        if (current.deletedAt === null) {
          const response = await this.owner.archive(
            this.teamKey,
            this.projectKey,
            number,
          );
          if (response.status() !== 204)
            throw new Error(
              "Task teardown archive failed: HTTP " + response.status(),
            );
        }
        if (
          (
            await assertTask(
              await this.owner.getTask(this.teamKey, this.projectKey, number),
            )
          ).deletedAt === null
        )
          throw new Error("Task teardown did not confirm archival.");
      } catch (error) {
        failures.push(
          error instanceof Error
            ? error
            : new Error("Owned task cleanup failed."),
        );
      }
    }
    if (failures.length)
      throw new AggregateError(failures, "Owned task teardown failed.");
  }
}
