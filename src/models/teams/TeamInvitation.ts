import type { PageResponse } from "../common/PageResponse";
export interface InvitationPayload {
  email?: string | null;
}
export interface CreatedInvitation {
  token: string;
  expiresAt: string;
}
export interface PendingInvitation {
  id: string;
  email: string;
  expiresAt: string;
}
export type InvitationPage = PageResponse<PendingInvitation>;
