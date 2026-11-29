import type { TeamInvitationsClient } from "../api/TeamInvitationsClient";
import type { TeamsClient } from "../api/TeamsClient";
import type { InvitationPayload } from "../models/teams/TeamInvitation";
import type { RegistrationData } from "./RegistrationData";
import {
  assertInvitation,
  assertInvitationRevoked,
  assertPendingInvitations,
} from "../assertions/invitationAssertions";
import { assertTeam } from "../assertions/teamAssertions";
export class InvitationData {
  private readonly teams = new Set<string>();
  constructor(
    readonly teamKey: string,
    private readonly client: TeamInvitationsClient,
    private readonly owner: TeamsClient,
    readonly accounts: RegistrationData,
  ) {
    this.teams.add(teamKey);
  }
  candidate() {
    return this.accounts.create();
  }
  async create(
    payload: InvitationPayload,
    client = this.client,
    key = this.teamKey,
  ) {
    const response = await client.create(key, payload);
    if (response.status() === 201) this.teams.add(key);
    return response;
  }
  async issue(email: string, client = this.client, key = this.teamKey) {
    return assertInvitation(await this.create({ email }, client, key));
  }
  async cleanup(): Promise<void> {
    const failures: Error[] = [];
    for (const key of this.teams) {
      try {
        const response = await this.client.list(key);
        if (response.status() === 404) {
          if (!(await assertTeam(await this.owner.getTeam(key))).isDeleted)
            throw new Error(
              "Invitation cleanup could not access an active team.",
            );
          continue; // Archived teams cannot redeem invitations or expose their pending-invite endpoint.
        }
        const first = await assertPendingInvitations(response);
        const entries = [...first.content];
        for (let page = 1; page < first.totalPages; page++)
          entries.push(
            ...(
              await assertPendingInvitations(await this.client.list(key, page))
            ).content,
          );
        for (const entry of entries)
          await assertInvitationRevoked(
            await this.client.revoke(key, entry.id),
          );
        if (
          (await assertPendingInvitations(await this.client.list(key)))
            .totalElements !== 0
        )
          throw new Error("Pending invitation cleanup was incomplete.");
      } catch (error) {
        failures.push(
          error instanceof Error
            ? error
            : new Error("Invitation cleanup failed."),
        );
      }
    }
    if (failures.length)
      throw new AggregateError(failures, "Owned invitation cleanup failed.");
  }
}
