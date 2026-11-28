import type { APIRequestContext, APIResponse } from "@playwright/test";
import { env } from "../config/env";
import { logRequest } from "../utils/httpLogging";

type QueryParams = Record<string, string | number | boolean>;

export interface RequestOptions {
  data?: unknown;
  headers?: Record<string, string>;
  params?: QueryParams;
}

/** Shared transport for resource clients; endpoints include the /api prefix. */
export abstract class BaseApiClient {
  protected readonly baseUrl: string;

  protected constructor(
    protected readonly request: APIRequestContext,
    baseUrl: string,
    private readonly token = "",
  ) {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
  }

  private async send(
    method: string,
    endpoint: string,
    options: RequestOptions,
  ): Promise<APIResponse> {
    const url =
      this.baseUrl + (endpoint.startsWith("/") ? endpoint : "/" + endpoint);
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...(options.data !== undefined
        ? { "Content-Type": "application/json" }
        : {}),
      ...(this.token ? { Authorization: "Bearer " + this.token } : {}),
      ...options.headers,
    };
    if (env.debugRequests) logRequest(method, url, { ...options, headers });
    return this.request.fetch(url, { method, ...options, headers });
  }

  protected get(
    endpoint: string,
    options: RequestOptions = {},
  ): Promise<APIResponse> {
    return this.send("GET", endpoint, options);
  }
  protected post(
    endpoint: string,
    options: RequestOptions = {},
  ): Promise<APIResponse> {
    return this.send("POST", endpoint, options);
  }
  protected put(
    endpoint: string,
    options: RequestOptions = {},
  ): Promise<APIResponse> {
    return this.send("PUT", endpoint, options);
  }
  protected patch(
    endpoint: string,
    options: RequestOptions = {},
  ): Promise<APIResponse> {
    return this.send("PATCH", endpoint, options);
  }
  protected delete(
    endpoint: string,
    options: RequestOptions = {},
  ): Promise<APIResponse> {
    return this.send("DELETE", endpoint, options);
  }
}
