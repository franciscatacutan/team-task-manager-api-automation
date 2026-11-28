import type { APIRequestContext, APIResponse } from "@playwright/test";
import { env } from "../config/env";
import type { LoginRequest } from "../models/auth/LoginRequest";
import type { RegisterRequest } from "../models/auth/RegisterRequest";
import { BaseApiClient } from "./BaseApiClient";

export class AuthClient extends BaseApiClient {
  constructor(
    request: APIRequestContext,
    baseUrl = env.apiBaseUrl,
    token = "",
  ) {
    super(request, baseUrl, token);
  }

  /** Shares this request context's cookies; creates a separate token-scoped client. */
  withToken(token: string): AuthClient {
    return new AuthClient(this.request, this.baseUrl, token);
  }

  login(payload: Partial<LoginRequest>): Promise<APIResponse> {
    return this.post("/api/auth/login", { data: payload });
  }

  register(payload: Partial<RegisterRequest>): Promise<APIResponse> {
    return this.post("/api/auth/register", { data: payload });
  }

  registrationPolicy(): Promise<APIResponse> {
    return this.get("/api/auth/registration");
  }

  /** The request context retains the refresh cookie issued by login/registration. */
  refreshToken(origin = env.appBaseUrl): Promise<APIResponse> {
    return this.post("/api/auth/refresh", { headers: { Origin: origin } });
  }

  /** Revokes the session identified by this client's bearer token or refresh cookie. */
  logout(origin = env.appBaseUrl): Promise<APIResponse> {
    return this.post("/api/auth/logout", { headers: { Origin: origin } });
  }
}
