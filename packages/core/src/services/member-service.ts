import crypto from "node:crypto";
import { generateApiKey, hashPassword } from "../auth/password.js";
import type { Clock } from "../date.js";
import { ServiceError } from "../errors.js";
import { canManageMembers } from "../permissions.js";
import type { Repositories } from "../repositories/types.js";
import {
  CreateMemberInputSchema,
  ResetMemberPasswordInputSchema,
  UpdateMemberInputSchema,
  type AuthenticatedMember,
  type CreateMemberServiceInput,
  type MemberRecord,
  type MemberSummary,
  type ResetMemberPasswordServiceInput,
  type Role,
  type RotateMemberApiKeyResult,
  type UpdateMemberServiceInput,
} from "../schemas/index.js";

const ROLE_RANK: Record<Role, number> = {
  owner: 0,
  manager: 1,
  user: 2,
};

export interface MemberService {
  listMembers(actor: AuthenticatedMember): MemberSummary[];
  createMember(
    actor: AuthenticatedMember,
    input: CreateMemberServiceInput,
  ): MemberSummary;
  updateMember(
    actor: AuthenticatedMember,
    memberId: string,
    input: UpdateMemberServiceInput,
  ): MemberSummary;
  resetMemberPassword(
    actor: AuthenticatedMember,
    memberId: string,
    input: ResetMemberPasswordServiceInput,
  ): void;
  rotateMemberApiKey(
    actor: AuthenticatedMember,
    memberId: string,
  ): RotateMemberApiKeyResult;
  softDeleteMember(actor: AuthenticatedMember, memberId: string): void;
}

function toMemberSummary(member: MemberRecord): MemberSummary {
  return {
    id: member.id,
    companyId: member.companyId,
    name: member.name,
    username: member.username,
    role: member.role,
    createdAt: member.createdAt,
  };
}

function assertOwner(actor: AuthenticatedMember): void {
  if (!canManageMembers(actor)) {
    throw new ServiceError("FORBIDDEN", "Only Owners can manage Members");
  }
}

export function createMemberService(
  repositories: Repositories,
  clock: Clock,
): MemberService {
  function assertNotLastActiveOwner(
    companyId: string,
    action: "demote" | "soft-delete",
  ): void {
    const activeOwners = repositories.members
      .listByCompany(companyId)
      .filter((m) => m.role === "owner");
    if (activeOwners.length <= 1) {
      throw new ServiceError(
        "VALIDATION_ERROR",
        `Cannot ${action} the last active Owner in the Company`,
      );
    }
  }

  return {
    listMembers(actor: AuthenticatedMember): MemberSummary[] {
      return repositories.members
        .listByCompany(actor.companyId)
        .sort((a, b) => {
          const roleDiff = ROLE_RANK[a.role] - ROLE_RANK[b.role];
          if (roleDiff !== 0) return roleDiff;
          const nameDiff = a.name.localeCompare(b.name);
          if (nameDiff !== 0) return nameDiff;
          return a.id.localeCompare(b.id);
        })
        .map(toMemberSummary);
    },

    createMember(
      actor: AuthenticatedMember,
      input: CreateMemberServiceInput,
    ): MemberSummary {
      assertOwner(actor);

      const parsed = CreateMemberInputSchema.safeParse(input);
      if (!parsed.success) {
        throw new ServiceError(
          "VALIDATION_ERROR",
          parsed.error.issues[0]?.message ?? "Invalid Member input",
          parsed.error.flatten(),
        );
      }

      const existing = repositories.members.findByUsername(parsed.data.username);
      if (existing) {
        throw new ServiceError(
          "VALIDATION_ERROR",
          `Username "${parsed.data.username}" is already in use`,
        );
      }

      const created = repositories.members.create({
        id: crypto.randomUUID(),
        companyId: actor.companyId,
        name: parsed.data.name,
        username: parsed.data.username,
        passwordHash: hashPassword(parsed.data.password),
        role: parsed.data.role,
        apiKey: generateApiKey(),
        createdAt: clock().toISOString(),
        createdBy: actor.id,
      });

      return toMemberSummary(created);
    },

    updateMember(
      actor: AuthenticatedMember,
      memberId: string,
      input: UpdateMemberServiceInput,
    ): MemberSummary {
      assertOwner(actor);

      const parsed = UpdateMemberInputSchema.safeParse(input);
      if (!parsed.success) {
        throw new ServiceError(
          "VALIDATION_ERROR",
          parsed.error.issues[0]?.message ?? "Invalid Member update input",
          parsed.error.flatten(),
        );
      }

      const target = repositories.members.findByIdInCompany(
        memberId,
        actor.companyId,
      );
      if (!target) {
        throw new ServiceError("NOT_FOUND", "Member not found");
      }

      if (
        target.role === "owner" &&
        parsed.data.role !== undefined &&
        parsed.data.role !== "owner"
      ) {
        assertNotLastActiveOwner(actor.companyId, "demote");
      }

      const patch: { name?: string; role?: Role } = {};
      if (parsed.data.name !== undefined) patch.name = parsed.data.name;
      if (parsed.data.role !== undefined) patch.role = parsed.data.role;

      const updated = repositories.members.update(
        memberId,
        actor.companyId,
        patch,
      );
      if (!updated) {
        throw new ServiceError("NOT_FOUND", "Member not found");
      }

      return toMemberSummary(updated);
    },

    resetMemberPassword(
      actor: AuthenticatedMember,
      memberId: string,
      input: ResetMemberPasswordServiceInput,
    ): void {
      assertOwner(actor);

      const parsed = ResetMemberPasswordInputSchema.safeParse(input);
      if (!parsed.success) {
        throw new ServiceError(
          "VALIDATION_ERROR",
          parsed.error.issues[0]?.message ?? "Invalid password input",
          parsed.error.flatten(),
        );
      }

      const updated = repositories.members.update(memberId, actor.companyId, {
        passwordHash: hashPassword(parsed.data.newPassword),
      });
      if (!updated) {
        throw new ServiceError("NOT_FOUND", "Member not found");
      }
    },

    rotateMemberApiKey(
      actor: AuthenticatedMember,
      memberId: string,
    ): RotateMemberApiKeyResult {
      assertOwner(actor);

      const apiKey = generateApiKey();
      const updated = repositories.members.update(memberId, actor.companyId, {
        apiKey,
      });
      if (!updated) {
        throw new ServiceError("NOT_FOUND", "Member not found");
      }

      return {
        member: toMemberSummary(updated),
        apiKey,
      };
    },

    softDeleteMember(actor: AuthenticatedMember, memberId: string): void {
      assertOwner(actor);

      if (memberId === actor.id) {
        throw new ServiceError(
          "VALIDATION_ERROR",
          "You cannot soft-delete yourself",
        );
      }

      const target = repositories.members.findByIdInCompany(
        memberId,
        actor.companyId,
      );
      if (!target) {
        throw new ServiceError("NOT_FOUND", "Member not found");
      }

      if (target.role === "owner") {
        assertNotLastActiveOwner(actor.companyId, "soft-delete");
      }

      const deletedAt = clock().toISOString();
      const deleted = repositories.members.softDeleteInCompany(
        memberId,
        actor.companyId,
        deletedAt,
      );
      if (!deleted) {
        throw new ServiceError("NOT_FOUND", "Member not found");
      }

      repositories.sessions.softDeleteByMemberId(memberId, deletedAt);
    },
  };
}
