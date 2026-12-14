import type {
  Company,
  MemberRecord,
  Role,
  SessionRecord,
  TaskPriority,
  TaskRecord,
  TaskShareRecord,
  TaskStatus,
} from "../schemas/index.js";

export interface CreateCompanyInput {
  id: string;
  name: string;
  createdAt: string;
  createdBy: string | null;
}

export interface CreateMemberInput {
  id: string;
  companyId: string;
  name: string;
  username: string;
  passwordHash: string;
  role: Role;
  apiKey: string;
  createdAt: string;
  createdBy: string | null;
}

export interface CreateSessionInput {
  id: string;
  memberId: string;
  tokenHash: string;
  expiresAt: string;
  createdAt: string;
}

export interface CreateTaskInput {
  id: string;
  companyId: string;
  title: string;
  description: string | null;
  assignedId: string;
  createdById: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  createdAt: string;
  createdBy: string;
}

export interface CreateTaskShareInput {
  id: string;
  taskId: string;
  sharedWithId: string;
  sharedById: string;
  createdAt: string;
}

export interface CompanyRepository {
  findById(id: string): Company | null;
  findFirstActive(): Company | null;
  create(input: CreateCompanyInput): Company;
  softDeleteAll(deletedAt: string): void;
}

export interface UpdateTaskRecordPatch {
  title?: string;
  description?: string | null;
  assignedId?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string | null;
}

export interface UpdateMemberRecordPatch {
  name?: string;
  role?: Role;
  passwordHash?: string;
  apiKey?: string;
}

export interface MemberRepository {
  findById(id: string): MemberRecord | null;
  findByIdInCompany(id: string, companyId: string): MemberRecord | null;
  findByIdInCompanyIncludingDeleted(
    id: string,
    companyId: string,
  ): MemberRecord | null;
  findByUsername(username: string): MemberRecord | null;
  findByApiKey(apiKey: string): MemberRecord | null;
  listByCompany(companyId: string): MemberRecord[];
  listByCompanyIncludingDeleted(companyId: string): MemberRecord[];
  create(input: CreateMemberInput): MemberRecord;
  update(
    id: string,
    companyId: string,
    patch: UpdateMemberRecordPatch,
  ): MemberRecord | null;
  softDelete(id: string, deletedAt: string): void;
  softDeleteInCompany(id: string, companyId: string, deletedAt: string): boolean;
  softDeleteAll(deletedAt: string): void;
}

export interface SessionRepository {
  findActiveByTokenHash(tokenHash: string, nowIso: string): SessionRecord | null;
  create(input: CreateSessionInput): SessionRecord;
  softDeleteByTokenHash(tokenHash: string, deletedAt: string): void;
  softDeleteByMemberId(memberId: string, deletedAt: string): void;
  softDeleteAll(deletedAt: string): void;
}

export interface TaskRepository {
  findById(id: string, companyId: string): TaskRecord | null;
  listByCompany(companyId: string): TaskRecord[];
  create(input: CreateTaskInput): TaskRecord;
  update(
    id: string,
    companyId: string,
    patch: UpdateTaskRecordPatch,
  ): TaskRecord | null;
  softDelete(id: string, companyId: string, deletedAt: string): boolean;
  softDeleteAll(deletedAt: string): void;
}

export interface TaskShareRepository {
  listByTask(taskId: string): TaskShareRecord[];
  listActiveByMember(memberId: string): TaskShareRecord[];
  findActiveByTaskAndMember(
    taskId: string,
    memberId: string,
  ): TaskShareRecord | null;
  hasActiveShare(taskId: string, memberId: string): boolean;
  create(input: CreateTaskShareInput): TaskShareRecord;
  softDelete(id: string, taskId: string, deletedAt: string): boolean;
  softDeleteAll(deletedAt: string): void;
}

export interface Repositories {
  companies: CompanyRepository;
  members: MemberRepository;
  sessions: SessionRepository;
  tasks: TaskRepository;
  taskShares: TaskShareRepository;
}
