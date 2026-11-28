export interface LoginRequest {
  email: string;
  password: string;
}

/** Validation scenarios intentionally omit fields or send null values. */
export type LoginPayload = {
  [Field in keyof LoginRequest]?: LoginRequest[Field] | null;
};
