import type { PageResponse } from "../common/PageResponse";

export interface TeamUser {
  userId: string;
  firstName: string;
  lastName: string;
  email: string;
}
export interface Team {
  key: string;
  name: string;
  description: string | null;
  owner: TeamUser;
  createdBy: TeamUser | null;
  deletedBy: TeamUser | null;
  createdAt: string;
  updatedAt: string;
  lastActivityAt: string | null;
  ownerChangedAt: string | null;
  membershipChangedAt: string | null;
  deletedAt: string | null;
  isDeleted: boolean;
}
export interface TeamPayload {
  name?: string | null;
  description?: string | null;
}
export interface TeamQuery {
  search?: string;
  ownerId?: string;
  memberId?: string;
  deletedFilter?: "ACTIVE" | "DELETED" | "ALL";
  page?: number;
  size?: number;
  sort?: string;
}
export type TeamPage = PageResponse<Team>;
