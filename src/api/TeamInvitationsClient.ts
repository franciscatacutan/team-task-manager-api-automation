import type { APIRequestContext, APIResponse } from "@playwright/test";
import { env } from "../config/env";
import { BaseApiClient } from "./BaseApiClient";
import type { InvitationPayload } from "../models/teams/TeamInvitation";
export class TeamInvitationsClient extends BaseApiClient {
  constructor(
    request: APIRequestContext,
    baseUrl = env.apiBaseUrl,
    token = "",
  ) {
    super(request, baseUrl, token);
  }
  withToken(token: string): TeamInvitationsClient {
    return new TeamInvitationsClient(this.request, this.baseUrl, token);
  }
  private path(key: string): string {
    return "/api/teams/" + encodeURIComponent(key) + "/invitations";
  }
  create(key: string, payload: InvitationPayload): Promise<APIResponse> {
    return this.post(this.path(key), { data: payload });
  }
  list(key: string, page = 0): Promise<APIResponse> {
    return this.get(this.path(key), { params: { page } });
  }
  revoke(key: string, id: string): Promise<APIResponse> {
    return this.delete(this.path(key) + "/" + encodeURIComponent(id));
  }
}
