import type { APIRequestContext, APIResponse } from "@playwright/test";
import { env } from "../config/env";
import type {
  AddMembersPayload,
  ChangeMemberRolePayload,
  MemberQuery,
  RemoveMembersPayload,
} from "../models/teams/TeamMembership";
import { BaseApiClient } from "./BaseApiClient";

export class TeamMembersClient extends BaseApiClient {
  constructor(
    request: APIRequestContext,
    baseUrl = env.apiBaseUrl,
    token = "",
  ) {
    super(request, baseUrl, token);
  }
  withToken(token: string): TeamMembersClient {
    return new TeamMembersClient(this.request, this.baseUrl, token);
  }
  private path(key: string): string {
    return "/api/teams/" + encodeURIComponent(key);
  }
  add(key: string, payload: AddMembersPayload): Promise<APIResponse> {
    return this.post(this.path(key) + "/members", { data: payload });
  }
  remove(key: string, payload: RemoveMembersPayload): Promise<APIResponse> {
    return this.delete(this.path(key) + "/members", { data: payload });
  }
  list(key: string, query: MemberQuery = {}): Promise<APIResponse> {
    return this.get(this.path(key) + "/members", { params: { ...query } });
  }
  changeRole(
    key: string,
    userId: string,
    payload: ChangeMemberRolePayload,
  ): Promise<APIResponse> {
    return this.patch(
      this.path(key) + "/members/" + encodeURIComponent(userId) + "/role",
      { data: payload },
    );
  }
  available(
    key: string,
    query: Pick<MemberQuery, "search" | "page" | "size" | "sort"> = {},
  ): Promise<APIResponse> {
    return this.get(this.path(key) + "/available-users", {
      params: { ...query },
    });
  }
}
