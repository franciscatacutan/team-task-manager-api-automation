import { expect } from "@playwright/test";
import type { APIResponse } from "@playwright/test";
import type {
  Project,
  ProjectPage,
  ProjectUser,
} from "../models/projects/Project";
import { assertErrorResponse } from "./apiAssertions";
function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function instant(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function user(value: unknown): value is ProjectUser {
  return (
    record(value) &&
    ["id", "firstName", "lastName", "email"].every(
      (field) => typeof value[field] === "string",
    )
  );
}

function project(value: unknown): value is Project {
  return (
    record(value) &&
    typeof value.key === "string" &&
    /^[A-Z2-9]{8}$/.test(value.key) &&
    typeof value.name === "string" &&
    (value.description === null || typeof value.description === "string") &&
    typeof value.status === "string" &&
    ["ACTIVE", "ON_HOLD", "COMPLETED", "DELETED"].includes(value.status) &&
    typeof value.teamId === "string" &&
    value.teamId.length > 0 &&
    user(value.owner) &&
    user(value.createdBy) &&
    (value.completedBy === null || user(value.completedBy)) &&
    (value.deletedBy === null || user(value.deletedBy)) &&
    instant(value.createdAt) &&
    instant(value.updatedAt) &&
    [
      "plannedStartDate",
      "plannedDueDate",
      "actualStartDate",
      "actualCompletionDate",
      "lastActivityAt",
      "statusChangedAt",
      "deletedAt",
    ].every((field) => value[field] === null || instant(value[field])) &&
    ["plannedStartDay", "plannedDueDay"].every(
      (field) =>
        value[field] === null ||
        (typeof value[field] === "string" &&
          /^\d{4}-\d{2}-\d{2}$/.test(value[field])),
    ) &&
    typeof value.deleted === "boolean" &&
    value.deleted === (value.deletedAt !== null) &&
    typeof value.readOnly === "boolean"
  );
}

export async function assertProject(
  response: APIResponse,
  status = 200,
): Promise<Project> {
  expect(response.status(), "Project HTTP status").toBe(status);
  expect(response.headers()["content-type"]).toContain("application/json");
  const body: unknown = await response.json();
  if (!project(body))
    throw new Error("Invalid project response schema; raw values omitted.");
  return body;
}

export async function assertProjects(
  response: APIResponse,
): Promise<ProjectPage> {
  expect(response.status(), "Project collection HTTP status").toBe(200);
  expect(response.headers()["content-type"]).toContain("application/json");
  const body: unknown = await response.json();
  if (
    !record(body) ||
    !Array.isArray(body.content) ||
    !body.content.every(project) ||
    !["page", "size", "totalElements", "totalPages"].every(
      (field) => Number.isSafeInteger(body[field]) && Number(body[field]) >= 0,
    ) ||
    typeof body.first !== "boolean" ||
    typeof body.last !== "boolean"
  )
    throw new Error("Invalid project page schema; raw values omitted.");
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

export async function assertProjectError(
  response: APIResponse,
  status: 400 | 401 | 403 | 404 | 409,
  error: string,
  path: string,
): Promise<void> {
  expect(response.status(), "Project error HTTP status").toBe(status);
  const body = await assertErrorResponse(response);
  expect(body.error).toBe(error);
  expect(body.path).toBe(path);
}

/** Archive success has no response document; retained history is checked through GET. */
export async function assertProjectArchived(
  response: APIResponse,
): Promise<void> {
  expect(response.status(), "Project archive HTTP status").toBe(204);
  expect(
    (await response.body()).length,
    "Project archive response body length",
  ).toBe(0);
}
