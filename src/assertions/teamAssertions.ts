import { expect } from "@playwright/test";
import type { APIResponse } from "@playwright/test";
import type { Team, TeamPage, TeamUser } from "../models/teams/Team";
import { assertErrorResponse } from "./apiAssertions";

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function date(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}
function user(value: unknown): value is TeamUser {
  return (
    record(value) &&
    typeof value.userId === "string" &&
    typeof value.firstName === "string" &&
    typeof value.lastName === "string" &&
    typeof value.email === "string"
  );
}
function team(value: unknown): value is Team {
  return (
    record(value) &&
    typeof value.key === "string" &&
    /^[A-Z2-9]{8}$/.test(value.key) &&
    typeof value.name === "string" &&
    (value.description === null || typeof value.description === "string") &&
    user(value.owner) &&
    (value.createdBy === null || user(value.createdBy)) &&
    (value.deletedBy === null || user(value.deletedBy)) &&
    date(value.createdAt) &&
    date(value.updatedAt) &&
    [
      "lastActivityAt",
      "ownerChangedAt",
      "membershipChangedAt",
      "deletedAt",
    ].every((field) => value[field] === null || date(value[field])) &&
    typeof value.isDeleted === "boolean" &&
    value.isDeleted === (value.deletedAt !== null)
  );
}
export async function assertTeam(
  response: APIResponse,
  status = 200,
): Promise<Team> {
  expect(response.status(), "Team HTTP status").toBe(status);
  expect(response.headers()["content-type"]).toContain("application/json");
  const body: unknown = await response.json();
  if (!team(body))
    throw new Error("Invalid team response schema; raw content omitted.");
  return body;
}
export async function assertTeamPage(response: APIResponse): Promise<TeamPage> {
  expect(response.status(), "Team collection HTTP status").toBe(200);
  expect(response.headers()["content-type"]).toContain("application/json");
  const body: unknown = await response.json();
  if (
    !record(body) ||
    !Array.isArray(body.content) ||
    !body.content.every(team) ||
    !["page", "size", "totalElements", "totalPages"].every(
      (field) => Number.isSafeInteger(body[field]) && Number(body[field]) >= 0,
    ) ||
    typeof body.first !== "boolean" ||
    typeof body.last !== "boolean"
  )
    throw new Error("Invalid team pagination schema; raw content omitted.");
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
export async function assertTeamError(
  response: APIResponse,
  status: 400 | 401 | 403 | 404 | 409,
  error: string,
  path: string,
): Promise<void> {
  expect(response.status(), "Team error HTTP status").toBe(status);
  const body = await assertErrorResponse(response);
  expect(body.error).toBe(error);
  expect(body.path).toBe(path);
}
export async function assertArchived(response: APIResponse): Promise<void> {
  expect(response.status(), "Archive HTTP status").toBe(204);
  expect((await response.body()).length).toBe(0);
}
