import type { PageResponse } from "../common/PageResponse";

export interface ProjectUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
}

export interface CreateProjectRequest {
  name: string;
  description?: string;
  plannedStartDate?: string;
  plannedDueDate?: string;
}
/** Wire payload also represents intentionally missing/null creation fields. */
export type CreateProjectPayload = {
  [Field in keyof CreateProjectRequest]?: CreateProjectRequest[Field] | null;
};

export interface Project {
  key: string;
  name: string;
  description: string | null;
  status: "ACTIVE" | "ON_HOLD" | "COMPLETED" | "DELETED";
  teamId: string;
  owner: ProjectUser;
  createdBy: ProjectUser;
  completedBy: ProjectUser | null;
  deletedBy: ProjectUser | null;
  plannedStartDate: string | null;
  plannedDueDate: string | null;
  plannedStartDay: string | null;
  plannedDueDay: string | null;
  actualStartDate: string | null;
  actualCompletionDate: string | null;
  createdAt: string;
  updatedAt: string;
  lastActivityAt: string | null;
  statusChangedAt: string | null;
  deletedAt: string | null;
  deleted: boolean;
  readOnly: boolean;
}

export interface ProjectQuery {
  search?: string;
  page?: number;
  size?: number;
  deletedFilter?: "ACTIVE" | "DELETED" | "ALL";
  status?: Array<Project["status"]>;
  createdBy?: string;
  sort?: string;
  all?: boolean;
}

export type ProjectPage = PageResponse<Project>;
