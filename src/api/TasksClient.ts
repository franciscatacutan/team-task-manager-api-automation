import type { APIRequestContext, APIResponse } from "@playwright/test";
import { env } from "../config/env";
import type {
  ChangeTaskStatusPayload,
  CreateTaskPayload,
  TaskQuery,
  TaskStatus,
  UpdateTaskPayload,
} from "../models/tasks/Task";
import { BaseApiClient } from "./BaseApiClient";

export class TasksClient extends BaseApiClient {
  constructor(
    request: APIRequestContext,
    baseUrl = env.apiBaseUrl,
    token = "",
  ) {
    super(request, baseUrl, token);
  }
  withToken(token: string): TasksClient {
    return new TasksClient(this.request, this.baseUrl, token);
  }
  private path(teamKey: string, projectKey: string): string {
    return (
      "/api/teams/" +
      encodeURIComponent(teamKey) +
      "/projects/" +
      encodeURIComponent(projectKey) +
      "/tasks"
    );
  }
  create(
    teamKey: string,
    projectKey: string,
    payload: CreateTaskPayload,
  ): Promise<APIResponse> {
    return this.post(this.path(teamKey, projectKey), { data: payload });
  }
  update(
    teamKey: string,
    projectKey: string,
    taskNumber: number,
    payload: UpdateTaskPayload | null,
  ): Promise<APIResponse> {
    return this.patch(this.path(teamKey, projectKey) + "/" + taskNumber, {
      data: payload,
    });
  }
  changeAssignee(
    teamKey: string,
    projectKey: string,
    taskNumber: number,
    userId: string,
  ): Promise<APIResponse> {
    return this.patch(
      this.path(teamKey, projectKey) +
        "/" +
        taskNumber +
        "/assignee/" +
        encodeURIComponent(userId),
    );
  }
  changeSupport(
    teamKey: string,
    projectKey: string,
    taskNumber: number,
    userId: string,
  ): Promise<APIResponse> {
    return this.patch(
      this.path(teamKey, projectKey) +
        "/" +
        taskNumber +
        "/support/" +
        encodeURIComponent(userId),
    );
  }
  removeSupport(
    teamKey: string,
    projectKey: string,
    taskNumber: number,
  ): Promise<APIResponse> {
    return this.delete(
      this.path(teamKey, projectKey) + "/" + taskNumber + "/support",
    );
  }
  getTask(
    teamKey: string,
    projectKey: string,
    taskNumber: number,
  ): Promise<APIResponse> {
    return this.get(this.path(teamKey, projectKey) + "/" + taskNumber);
  }
  list(
    teamKey: string,
    projectKey: string,
    query: TaskQuery = {},
  ): Promise<APIResponse> {
    const { status, priority, ...params } = query;
    return this.get(this.path(teamKey, projectKey), {
      params: {
        ...params,
        ...(status?.length ? { status: status.join(",") } : {}),
        ...(priority?.length ? { priority: priority.join(",") } : {}),
      },
    });
  }
  assignees(
    teamKey: string,
    projectKey: string,
    query: Pick<
      TaskQuery,
      "search" | "page" | "size" | "deletedFilter" | "assigneeId"
    > = {},
  ): Promise<APIResponse> {
    return this.get(this.path(teamKey, projectKey) + "/assignees", {
      params: { ...query },
    });
  }
  changeStatus(
    teamKey: string,
    projectKey: string,
    taskNumber: number,
    status: TaskStatus,
  ): Promise<APIResponse> {
    return this.changeStatusPayload(teamKey, projectKey, taskNumber, {
      status,
    });
  }
  changeStatusPayload(
    teamKey: string,
    projectKey: string,
    taskNumber: number,
    payload: ChangeTaskStatusPayload | null,
  ): Promise<APIResponse> {
    return this.patch(
      this.path(teamKey, projectKey) + "/" + taskNumber + "/status",
      { data: payload },
    );
  }
  /** Soft archive supports scoped teardown and retained-history viewing setup. */
  archive(
    teamKey: string,
    projectKey: string,
    taskNumber: number,
  ): Promise<APIResponse> {
    return this.delete(this.path(teamKey, projectKey) + "/" + taskNumber);
  }
}
