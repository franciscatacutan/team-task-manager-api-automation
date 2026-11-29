import { env } from "./env";
import type { LoginRequest } from "../models/auth/LoginRequest";
import { UserRole } from "../models/auth/UserRole";

export interface TestAccount {
  role: UserRole;
  credentials: LoginRequest;
}

/** Resolve credentials at test execution, never during spec discovery. */
export function accountForRole(role: UserRole): TestAccount {
  const credentials: Record<UserRole, () => LoginRequest> = {
    [UserRole.USER]: () => ({
      email: env.userEmail,
      password: env.userPassword,
    }),
    [UserRole.ADMIN]: () => ({
      email: env.adminEmail,
      password: env.adminPassword,
    }),
    [UserRole.SUPER_ADMIN]: () => ({
      email: env.superAdminEmail,
      password: env.superAdminPassword,
    }),
  };
  return { role, credentials: credentials[role]() };
}
