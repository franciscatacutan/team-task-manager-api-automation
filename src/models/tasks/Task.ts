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

/** Wire query supports valid filters and intentional invalid-enum contract checks. */
export interface TaskQuery {
  search?: string;
  page?: number;
  size?: number;
  deletedFilter?: "ACTIVE" | "DELETED" | "ALL";
  sort?: string;
  status?: string[];
  priority?: string[];
  assigneeId?: string;
  supportId?: string;
  overdue?: boolean;
  all?: boolean;
}
export type TaskPage = PageResponse<Task>;
export type TaskAssigneePage = PageResponse<TaskUser>;

/** PATCH wire values preserve omitted/null fields; empty descriptions clear, empty dates reject. */
export interface UpdateTaskPayload {
  name?: string | null;
  description?: string | null;
  priority?: string | null;
  plannedStartDate?: string | null;
  plannedDueDate?: string | null;
}

/** Status PATCH wire input also represents intentionally invalid requests. */
export interface ChangeTaskStatusPayload {
  status?: string | null;
}
