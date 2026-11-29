import type { APIRequestContext, APIResponse } from "@playwright/test";
import { env } from "../config/env";
import { BaseApiClient } from "./BaseApiClient";
import type {
  CreateProjectPayload,
  UpdateProjectPayload,
  ChangeProjectStatusPayload,
  ProjectQuery,
} from "../models/projects/Project";

export class ProjectsClient extends BaseApiClient {
  constructor(
    request: APIRequestContext,
    baseUrl = env.apiBaseUrl,
    token = "",
  ) {
    super(request, baseUrl, token);
  }
  withToken(token: string): ProjectsClient {
    return new ProjectsClient(this.request, this.baseUrl, token);
  }
  private path(teamKey: string): string {
    return "/api/teams/" + encodeURIComponent(teamKey) + "/projects";
  }
  create(teamKey: string, payload: CreateProjectPayload): Promise<APIResponse> {
    return this.post(this.path(teamKey), { data: payload });
  }
  update(
    teamKey: string,
    key: string,
    payload: UpdateProjectPayload,
  ): Promise<APIResponse> {
    return this.patch(this.path(teamKey) + "/" + encodeURIComponent(key), {
      data: payload,
    });
  }
  changeStatus(
    teamKey: string,
    key: string,
    payload: ChangeProjectStatusPayload,
  ): Promise<APIResponse> {
    return this.patch(
      this.path(teamKey) + "/" + encodeURIComponent(key) + "/status",
      { data: payload },
    );
  }
  getProject(teamKey: string, key: string): Promise<APIResponse> {
    return this.get(this.path(teamKey) + "/" + encodeURIComponent(key));
  }
  list(teamKey: string, query: ProjectQuery = {}): Promise<APIResponse> {
    const { status, ...params } = query;
    return this.get(this.path(teamKey), {
      params: {
        ...params,
        ...(status?.length ? { status: status.join(",") } : {}),
      },
    });
  }
  /** Supported archive endpoint for fixture teardown; lifecycle scenarios belong to a later checkpoint. */
  archive(teamKey: string, key: string): Promise<APIResponse> {
    return this.delete(this.path(teamKey) + "/" + encodeURIComponent(key));
  }
}
