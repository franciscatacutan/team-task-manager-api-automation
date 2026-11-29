import type { PageResponse } from "../common/PageResponse";

export type TaskPriority = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type TaskStatus =
  | "TODO"
  | "IN_PROGRESS"
  | "IN_REVIEW"
  | "ON_HOLD"
  | "DONE"
  | "CANCELLED"
  | "DELETED";

export interface TaskUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
}

export interface CreateTaskRequest {
  name: string;
  description?: string;
  priority: TaskPriority;
  plannedStartDate: string;
  plannedDueDate: string;
  assigneeId: string;
  supportId?: string;
}

/** Wire values also represent deliberately missing, null and invalid-enum inputs. */
export type CreateTaskPayload = {
  [Field in Exclude<keyof CreateTaskRequest, "priority">]?:
    CreateTaskRequest[Field] | null;
} & { priority?: string | null };

export interface Task {
  name: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  assignedUser: TaskUser;
  supportUser: TaskUser | null;
  taskNumber: number;
  plannedStartDate: string;
  plannedDueDate: string;
  plannedStartDay: string;
  plannedDueDay: string;
  actualStartDate: string | null;
  actualCompletionDate: string | null;
  createdAt: string;
  updatedAt: string;
  lastActivityAt: string | null;
  deletedAt: string | null;
  deletedBy: TaskUser | null;
  readOnly: boolean;
}

/** Read calls support persistence checks and scoped teardown in the creation checkpoint. */
export interface TaskQuery {
  search?: string;
  page?: number;
  size?: number;
  deletedFilter?: "ACTIVE" | "DELETED" | "ALL";
  sort?: string;
}
export type TaskPage = PageResponse<Task>;
