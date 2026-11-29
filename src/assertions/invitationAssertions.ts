import { expect } from "@playwright/test";
import type { APIResponse } from "@playwright/test";
import type {
  CreatedInvitation,
  InvitationPage,
  PendingInvitation,
} from "../models/teams/TeamInvitation";
function record(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function pending(v: unknown): v is PendingInvitation {
  return (
    record(v) &&
    typeof v.id === "string" &&
    typeof v.email === "string" &&
    date(v.expiresAt)
  );
}
function date(v: unknown): v is string {
  return typeof v === "string" && Number.isFinite(Date.parse(v));
}
export async function assertInvitation(
  response: APIResponse,
): Promise<CreatedInvitation> {
  expect(response.status()).toBe(201);
  expect(response.headers()["cache-control"]).toContain("no-store");
  const body: unknown = await response.json();
  if (
    !record(body) ||
    typeof body.token !== "string" ||
    !/^[A-Za-z0-9_-]{43}$/.test(body.token) ||
    !date(body.expiresAt)
  )
    throw new Error("Invalid invitation response; secret values omitted.");
  expect(Object.keys(body).sort()).toEqual(["expiresAt", "token"]);
  return { token: body.token, expiresAt: body.expiresAt };
}
export async function assertPendingInvitations(
  response: APIResponse,
): Promise<InvitationPage> {
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  const body: unknown = await response.json();
  if (
    !record(body) ||
    !Array.isArray(body.content) ||
    !body.content.every(pending) ||
    !["page", "size", "totalElements", "totalPages"].every(
      (k) => Number.isSafeInteger(body[k]) && Number(body[k]) >= 0,
    ) ||
    typeof body.first !== "boolean" ||
    typeof body.last !== "boolean"
  )
    throw new Error("Invalid pending-invitation page; raw values omitted.");
  for (const entry of body.content)
    expect(Object.keys(entry).sort()).toEqual(["email", "expiresAt", "id"]);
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
export async function assertInvitationRevoked(
  response: APIResponse,
): Promise<void> {
  expect(response.status()).toBe(204);
  expect((await response.body()).length).toBe(0);
}
