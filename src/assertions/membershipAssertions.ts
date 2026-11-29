import { expect } from "@playwright/test";
import type { APIResponse } from "@playwright/test";
import type { PageResponse } from "../models/common/PageResponse";
import type {
  AvailableUser,
  FailedMember,
  MembershipBatch,
  TeamMember,
} from "../models/teams/TeamMembership";
import { UserRole } from "../models/auth/UserRole";

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function identity(value: unknown): value is AvailableUser {
  return (
    record(value) &&
    ["id", "firstName", "lastName", "email"].every(
      (field) => typeof value[field] === "string",
    ) &&
    (value.role === undefined ||
      Object.values(UserRole).some((role) => role === value.role))
  );
}
function member(value: unknown): value is TeamMember {
  return (
    identity(value) &&
    record(value) &&
    ["OWNER", "ADMIN", "MEMBER"].includes(String(value.teamRole)) &&
    typeof value.joinedAt === "string" &&
    Number.isFinite(Date.parse(value.joinedAt)) &&
    (value.globalRole === undefined ||
      Object.values(UserRole).some((role) => role === value.globalRole)) &&
    record(value.addedBy) &&
    typeof value.addedBy.userId === "string" &&
    typeof value.addedBy.firstName === "string" &&
    typeof value.addedBy.lastName === "string" &&
    typeof value.addedBy.email === "string"
  );
}
function failed(value: unknown): value is FailedMember {
  return (
    record(value) &&
    typeof value.userId === "string" &&
    typeof value.reason === "string" &&
    value.reason.trim().length > 0 &&
    typeof value.code === "string" &&
    value.code.length > 0
  );
}
async function json(response: APIResponse, status: number): Promise<unknown> {
  expect(response.status(), "Membership HTTP status").toBe(status);
  expect(response.headers()["content-type"]).toContain("application/json");
  return response.json();
}
async function batch<T>(
  response: APIResponse,
  status: number,
  isSuccess: (value: unknown) => value is T,
): Promise<MembershipBatch<T>> {
  const body = await json(response, status);
  if (
    !record(body) ||
    !Array.isArray(body.success) ||
    !body.success.every(isSuccess) ||
    !Array.isArray(body.failed) ||
    !body.failed.every(failed)
  )
    throw new Error("Invalid membership batch schema; raw values omitted.");
  for (const entry of body.failed)
    expect(
      /stacktrace|signing key|passwordhash|hibernate/i.test(entry.reason),
      "Batch failures must not expose internal details",
    ).toBe(false);
  return { success: body.success, failed: body.failed };
}
export async function assertMembersAdded(
  response: APIResponse,
): Promise<MembershipBatch<TeamMember>> {
  return batch(response, 201, member);
}
export async function assertMembersRemoved(
  response: APIResponse,
): Promise<MembershipBatch<string>> {
  return batch(
    response,
    200,
    (value): value is string => typeof value === "string" && value.length > 0,
  );
}
async function page<T>(
  response: APIResponse,
  item: (value: unknown) => value is T,
): Promise<PageResponse<T>> {
  const body = await json(response, 200);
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
    throw new Error("Invalid membership page schema; raw values omitted.");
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
export async function assertMembers(
  response: APIResponse,
): Promise<PageResponse<TeamMember>> {
  return page(response, member);
}
export async function assertAvailableUsers(
  response: APIResponse,
): Promise<PageResponse<AvailableUser>> {
  return page(response, identity);
}

export async function assertMember(response: APIResponse): Promise<TeamMember> {
  const body = await json(response, 200);
  if (!member(body))
    throw new Error("Invalid member response schema; raw values omitted.");
  return body;
}
