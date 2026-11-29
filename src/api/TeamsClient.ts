import type { APIRequestContext, APIResponse } from "@playwright/test";
import { env } from "../config/env";
import type { TeamPayload, TeamQuery } from "../models/teams/Team";
import { BaseApiClient } from "./BaseApiClient";

export class TeamsClient extends BaseApiClient {
  constructor(
    request: APIRequestContext,
    baseUrl = env.apiBaseUrl,
    token = "",
  ) {
    super(request, baseUrl, token);
  }
  withToken(token: string): TeamsClient {
    return new TeamsClient(this.request, this.baseUrl, token);
  }
  create(payload: TeamPayload): Promise<APIResponse> {
    return this.post("/api/teams", { data: payload });
  }
  list(query: TeamQuery = {}): Promise<APIResponse> {
    return this.get("/api/teams", { params: { ...query } });
  }
  getTeam(key: string): Promise<APIResponse> {
    return this.get("/api/teams/" + encodeURIComponent(key));
  }
  update(key: string, payload: TeamPayload): Promise<APIResponse> {
    return this.patch("/api/teams/" + encodeURIComponent(key), {
      data: payload,
    });
  }
  archive(key: string): Promise<APIResponse> {
    return this.delete("/api/teams/" + encodeURIComponent(key));
  }
  transferOwnership(key: string, userId: string): Promise<APIResponse> {
    return this.patch(
      "/api/teams/" +
        encodeURIComponent(key) +
        "/transfer/" +
        encodeURIComponent(userId),
    );
  }
  getMyRole(key: string): Promise<APIResponse> {
    return this.get("/api/teams/" + encodeURIComponent(key) + "/me");
  }
}
