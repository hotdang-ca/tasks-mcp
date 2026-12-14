import crypto from "node:crypto";
import {
  generateApiKey,
  generateSessionToken,
  hashPassword,
  hashToken,
  verifyPassword,
} from "../auth/password.js";
import type { Clock } from "../date.js";
import { ServiceError } from "../errors.js";
import type { Repositories } from "../repositories/types.js";
import {
  ChangeOwnPasswordInputSchema,
  LoginInputSchema,
  type AuthenticatedMember,
  type ChangeOwnPasswordServiceInput,
  type LoginInput,
  type MemberRecord,
} from "../schemas/index.js";

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface LoginResult {
  member: AuthenticatedMember;
  sessionToken: string;
  expiresAt: string;
}

export interface AuthService {
  loginWithPassword(input: LoginInput): LoginResult | null;
  authenticateSessionToken(sessionToken: string): AuthenticatedMember | null;
  authenticateApiKey(apiKey: string): AuthenticatedMember | null;
  logoutSession(sessionToken: string): void;
  changeOwnPassword(
    actor: AuthenticatedMember,
    input: ChangeOwnPasswordServiceInput,
  ): void;
  getOwnApiKey(actor: AuthenticatedMember): string;
  rotateOwnApiKey(actor: AuthenticatedMember): string;
}

function toAuthenticatedMember(
  member: MemberRecord,
  companyName: string,
): AuthenticatedMember {
  return {
    id: member.id,
    companyId: member.companyId,
    companyName,
    name: member.name,
    username: member.username,
    role: member.role,
    createdAt: member.createdAt,
  };
}

export function createAuthService(
  repositories: Repositories,
  clock: Clock,
): AuthService {
  function resolveActiveMember(member: MemberRecord | null): AuthenticatedMember | null {
    if (!member) return null;
    const company = repositories.companies.findById(member.companyId);
    if (!company) return null;
    return toAuthenticatedMember(member, company.name);
  }

  return {
    loginWithPassword(input: LoginInput): LoginResult | null {
      const parsed = LoginInputSchema.safeParse(input);
      if (!parsed.success) {
        return null;
      }

      const member = repositories.members.findByUsername(parsed.data.username);
      if (!member) {
        return null;
      }

      if (!verifyPassword(parsed.data.password, member.passwordHash)) {
        return null;
      }

      const authenticated = resolveActiveMember(member);
      if (!authenticated) {
        return null;
      }

      const now = clock();
      const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();
      const sessionToken = generateSessionToken();
      const tokenHash = hashToken(sessionToken);

      repositories.sessions.create({
        id: crypto.randomUUID(),
        memberId: member.id,
        tokenHash,
        expiresAt,
        createdAt: now.toISOString(),
      });

      return {
        member: authenticated,
        sessionToken,
        expiresAt,
      };
    },

    authenticateSessionToken(sessionToken: string): AuthenticatedMember | null {
      if (!sessionToken) return null;
      const tokenHash = hashToken(sessionToken);
      const session = repositories.sessions.findActiveByTokenHash(
        tokenHash,
        clock().toISOString(),
      );
      if (!session) return null;

      const member = repositories.members.findById(session.memberId);
      return resolveActiveMember(member);
    },

    authenticateApiKey(apiKey: string): AuthenticatedMember | null {
      if (!apiKey) return null;
      const member = repositories.members.findByApiKey(apiKey);
      return resolveActiveMember(member);
    },

    logoutSession(sessionToken: string): void {
      if (!sessionToken) return;
      const tokenHash = hashToken(sessionToken);
      repositories.sessions.softDeleteByTokenHash(tokenHash, clock().toISOString());
    },

    changeOwnPassword(
      actor: AuthenticatedMember,
      input: ChangeOwnPasswordServiceInput,
    ): void {
      const parsed = ChangeOwnPasswordInputSchema.safeParse(input);
      if (!parsed.success) {
        throw new ServiceError(
          "VALIDATION_ERROR",
          parsed.error.issues[0]?.message ?? "Invalid password change input",
          parsed.error.flatten(),
        );
      }

      const member = repositories.members.findByIdInCompany(
        actor.id,
        actor.companyId,
      );
      if (!member) {
        throw new ServiceError("NOT_FOUND", "Member not found");
      }

      if (!verifyPassword(parsed.data.currentPassword, member.passwordHash)) {
        throw new ServiceError(
          "VALIDATION_ERROR",
          "Current password is incorrect",
        );
      }

      repositories.members.update(actor.id, actor.companyId, {
        passwordHash: hashPassword(parsed.data.newPassword),
      });
    },

    getOwnApiKey(actor: AuthenticatedMember): string {
      const member = repositories.members.findByIdInCompany(
        actor.id,
        actor.companyId,
      );
      if (!member) {
        throw new ServiceError("NOT_FOUND", "Member not found");
      }
      return member.apiKey;
    },

    rotateOwnApiKey(actor: AuthenticatedMember): string {
      const apiKey = generateApiKey();
      const updated = repositories.members.update(actor.id, actor.companyId, {
        apiKey,
      });
      if (!updated) {
        throw new ServiceError("NOT_FOUND", "Member not found");
      }
      return apiKey;
    },
  };
}
