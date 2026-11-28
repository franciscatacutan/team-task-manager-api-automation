import type { APIRequestContext, APIResponse } from "@playwright/test";
import { env } from "../config/env";
import type { UserRole } from "../models/auth/UserRole";
import type { UpdateUserRequest } from "../models/users/UpdateUserRequest";
import { BaseApiClient } from "./BaseApiClient";

export class UsersClient extends BaseApiClient {
  constructor(
    request: APIRequestContext,
    baseUrl = env.apiBaseUrl,
    token = "",
  ) {
    super(request, baseUrl, token);
  }

  withToken(token: string): UsersClient {
    return new UsersClient(this.request, this.baseUrl, token);
  }

  updateUserRole(userId: string, role: UserRole): Promise<APIResponse> {
    return this.patch(
      "/api/admin/users/" + encodeURIComponent(userId) + "/role",
      { data: { role } },
    );
  }

  listUsers(params?: {
    page?: number;
    size?: number;
    search?: string;
    visibility?: "ACTIVE" | "ALL" | "DELETED";
  }): Promise<APIResponse> {
    return this.get("/api/users", { params });
  }

  archiveUser(userId: string): Promise<APIResponse> {
    return this.patch(
      "/api/admin/users/" + encodeURIComponent(userId) + "/archive",
    );
  }

  getCurrentUser(headers?: Record<string, string>): Promise<APIResponse> {
    return this.get("/api/users/me", { headers });
  }

  getUser(userId: string): Promise<APIResponse> {
    return this.get("/api/users/" + encodeURIComponent(userId));
  }

  updateUser(userId: string, payload: UpdateUserRequest): Promise<APIResponse> {
    return this.patch("/api/users/" + encodeURIComponent(userId), {
      data: payload,
    });
  }
}
