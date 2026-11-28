export interface RegisterRequest {
  inviteToken?: string;
  email: string;
  password: string;
  confirmPassword: string;
  firstName: string;
  lastName: string;
}
