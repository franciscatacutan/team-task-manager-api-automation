import type { APIRequestContext, APIResponse } from "@playwright/test";
import { env } from "../config/env";
import type { CreateTaskPayload, TaskQuery } from "../models/tasks/Task";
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
    return this.get(this.path(teamKey, projectKey), { params: { ...query } });
  }
  /** Soft archive is used only for fixture teardown in this checkpoint. */
  archive(
    teamKey: string,
    projectKey: string,
    taskNumber: number,
  ): Promise<APIResponse> {
    return this.delete(this.path(teamKey, projectKey) + "/" + taskNumber);
  }
}
