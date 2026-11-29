import type { PageResponse } from "../common/PageResponse";
import type { UserRole } from "../auth/UserRole";
import type { TeamUser } from "./Team";

export type TeamRole = "OWNER" | "ADMIN" | "MEMBER";
export interface TeamMember {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  teamRole: TeamRole;
  globalRole?: UserRole;
  joinedAt: string;
  addedBy: TeamUser;
}
export interface FailedMember {
  userId: string;
  reason: string;
  code: string;
}
export interface MembershipBatch<T> {
  success: T[];
  failed: FailedMember[];
}
// Wire payloads also represent intentionally invalid/missing values in contract tests.
export interface AddMembersPayload {
  members?: Array<{
    userId?: string | null;
    role?: string | null;
  } | null> | null;
}
export interface RemoveMembersPayload {
  userIds?: Array<string | null> | null;
}
export interface MemberQuery {
  search?: string;
  roles?: string;
  activeOnly?: boolean;
  page?: number;
  size?: number;
  sort?: string;
}
export interface AvailableUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role?: UserRole;
}
export type MemberPage = PageResponse<TeamMember>;
export type AvailableUsersPage = PageResponse<AvailableUser>;

export interface ChangeMemberRolePayload {
  role?: string | null;
}
