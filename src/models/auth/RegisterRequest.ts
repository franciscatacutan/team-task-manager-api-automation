export interface RegisterRequest {
  inviteToken?: string;
  email: string;
  password: string;
  confirmPassword: string;
  firstName: string;
  lastName: string;
}

/** Invalid-input scenarios may intentionally omit or null individual fields. */
export type RegisterPayload = {
  [Field in keyof RegisterRequest]?: RegisterRequest[Field] | null;
};
