import { expect } from "@playwright/test";
import type { APIResponse } from "@playwright/test";
import type {
  Task,
  TaskPage,
  TaskUser,
  TaskAssigneePage,
} from "../models/tasks/Task";
import { assertErrorResponse } from "./apiAssertions";

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function instant(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}
function user(value: unknown): value is TaskUser {
  return (
    record(value) &&
    ["id", "firstName", "lastName", "email"].every(
      (field) => typeof value[field] === "string",
    )
  );
}
function task(value: unknown): value is Task {
  return (
    record(value) &&
    typeof value.name === "string" &&
    (value.description === null || typeof value.description === "string") &&
    Number.isSafeInteger(value.taskNumber) &&
    Number(value.taskNumber) > 0 &&
    typeof value.status === "string" &&
    [
      "TODO",
      "IN_PROGRESS",
      "IN_REVIEW",
      "ON_HOLD",
      "DONE",
      "CANCELLED",
      "DELETED",
    ].includes(value.status) &&
    typeof value.priority === "string" &&
    ["LOW", "MEDIUM", "HIGH", "CRITICAL"].includes(value.priority) &&
    user(value.assignedUser) &&
    (value.supportUser === null || user(value.supportUser)) &&
    ["createdAt", "updatedAt", "plannedStartDate", "plannedDueDate"].every(
      (field) => instant(value[field]),
    ) &&
    ["plannedStartDay", "plannedDueDay"].every(
      (field) =>
        typeof value[field] === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(value[field]),
    ) &&
    [
      "actualStartDate",
      "actualCompletionDate",
      "lastActivityAt",
      "deletedAt",
    ].every((field) => value[field] === null || instant(value[field])) &&
    (value.deletedBy === null || user(value.deletedBy)) &&
    typeof value.readOnly === "boolean"
  );
}
export async function assertTask(
  response: APIResponse,
  status = 200,
): Promise<Task> {
  expect(response.status(), "Task HTTP status").toBe(status);
  expect(response.headers()["content-type"]).toContain("application/json");
  const body: unknown = await response.json();
  if (!task(body))
    throw new Error("Invalid task response schema; raw values omitted.");
  return body;
}
async function assertCollection<T>(
  response: APIResponse,
  item: (value: unknown) => value is T,
) {
  expect(response.status(), "Task collection HTTP status").toBe(200);
  expect(response.headers()["content-type"]).toContain("application/json");
  const body: unknown = await response.json();
  if (
    !record(body) ||
    !Array.isArray(body.content) ||
    !body.content.every(item) ||
    !["page", "size", "totalElements", "totalPages"].every(
      (field) => Number.isSafeInteger(body[field]) && Number(body[field]) >= 0,
    ) ||
    typeof body.first !== "boolean" ||
    typeof body.last !== "boolean"
  )
    throw new Error("Invalid task page schema; raw values omitted.");
  return {
    content: body.content,
    page: Number(body.page),
    size: Number(body.size),
    totalElements: Number(body.totalElements),
    totalPages: Number(body.totalPages),
    first: body.first,
    last: body.last,
  };
}
export async function assertTasks(response: APIResponse): Promise<TaskPage> {
  return assertCollection(response, task);
}
export async function assertTaskAssignees(
  response: APIResponse,
): Promise<TaskAssigneePage> {
  return assertCollection(response, user);
}
export async function assertTaskError(
  response: APIResponse,
  status: 400 | 401 | 403 | 404 | 409,
  error: string,
  path: string,
): Promise<void> {
  expect(response.status(), "Task error HTTP status").toBe(status);
  const body = await assertErrorResponse(response);
  expect(body.error).toBe(error);
  expect(body.path).toBe(path);
}

/** Archive success carries no document; GET verifies retained state. */
export async function assertTaskArchived(
  response: Pick<APIResponse, "status" | "body">,
): Promise<void> {
  expect(response.status(), "Task archive HTTP status").toBe(204);
  expect(
    (await response.body()).length,
    "Task archive response body length",
  ).toBe(0);
}
