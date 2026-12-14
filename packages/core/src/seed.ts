import crypto from "node:crypto";
import { generateApiKey, hashPassword } from "./auth/password.js";
import type { CoreContext } from "./context.js";
import { addDays, getTodayDate } from "./date.js";
import type {
  Company,
  MemberRecord,
  Role,
  TaskPriority,
  TaskRecord,
  TaskShareRecord,
  TaskStatus,
} from "./schemas/index.js";

export const DEFAULT_SEED_PASSWORD = "password123";

export interface SeedOptions {
  reset?: boolean;
}

export interface SeedResult {
  alreadySeeded: boolean;
  company: Company;
  members: MemberRecord[];
  tasks: TaskRecord[];
  shares: TaskShareRecord[];
}

interface SeedMemberSpec {
  name: string;
  username: string;
  role: Role;
}

const SEED_MEMBERS: SeedMemberSpec[] = [
  { name: "Alice Owner", username: "alice", role: "owner" },
  { name: "Bob Manager", username: "bob", role: "manager" },
  { name: "Carol Manager", username: "carol", role: "manager" },
  { name: "Dave User", username: "dave", role: "user" },
  { name: "Eve User", username: "eve", role: "user" },
];

export function seedDatabase(
  ctx: CoreContext,
  options: SeedOptions = {},
): SeedResult {
  const nowIso = ctx.clock().toISOString();

  if (options.reset) {
    ctx.repositories.taskShares.softDeleteAll(nowIso);
    ctx.repositories.tasks.softDeleteAll(nowIso);
    ctx.repositories.sessions.softDeleteAll(nowIso);
    ctx.repositories.members.softDeleteAll(nowIso);
    ctx.repositories.companies.softDeleteAll(nowIso);
  } else {
    const existingCompany = ctx.repositories.companies.findFirstActive();
    if (existingCompany) {
      const existingMembers = ctx.repositories.members.listByCompany(
        existingCompany.id,
      );
      const existingTasks = ctx.repositories.tasks.listByCompany(
        existingCompany.id,
      );
      const existingShares = existingTasks.flatMap((t) =>
        ctx.repositories.taskShares.listByTask(t.id),
      );
      return {
        alreadySeeded: true,
        company: existingCompany,
        members: existingMembers,
        tasks: existingTasks,
        shares: existingShares,
      };
    }
  }

  const company = ctx.repositories.companies.create({
    id: crypto.randomUUID(),
    name: "Acme Corp",
    createdAt: nowIso,
    createdBy: "seed",
  });

  const passwordHash = hashPassword(DEFAULT_SEED_PASSWORD);
  const members: MemberRecord[] = SEED_MEMBERS.map((spec) =>
    ctx.repositories.members.create({
      id: crypto.randomUUID(),
      companyId: company.id,
      name: spec.name,
      username: spec.username,
      passwordHash,
      role: spec.role,
      apiKey: generateApiKey(),
      createdAt: nowIso,
      createdBy: "seed",
    }),
  );

  const byUsername = new Map(members.map((m) => [m.username, m]));
  const alice = byUsername.get("alice")!;
  const bob = byUsername.get("bob")!;
  const carol = byUsername.get("carol")!;
  const dave = byUsername.get("dave")!;
  const eve = byUsername.get("eve")!;

  const today = getTodayDate(ctx.clock, ctx.timeZone);
  const yesterday = addDays(today, -1);
  const threeDaysAgo = addDays(today, -3);
  const tomorrow = addDays(today, 1);

  const taskSpecs: Array<{
    title: string;
    description: string;
    assignee: MemberRecord;
    creator: MemberRecord;
    status: TaskStatus;
    priority: TaskPriority;
    dueDate: string | null;
  }> = [
    {
      title: "Finalize Q1 board deck",
      description: "Review revenue projections and executive summary slides.",
      assignee: alice,
      creator: alice,
      status: "in_progress",
      priority: "high",
      dueDate: today,
    },
    {
      title: "Approve annual vendor renewals",
      description: "Sign off on cloud and SaaS contract renewals.",
      assignee: alice,
      creator: alice,
      status: "pending",
      priority: "medium",
      dueDate: yesterday,
    },
    {
      title: "Run sprint retrospective",
      description: "Collect action items from engineering and product.",
      assignee: bob,
      creator: bob,
      status: "in_progress",
      priority: "high",
      dueDate: today,
    },
    {
      title: "Publish incident postmortem",
      description: "Document root cause and follow-up safeguards from last week.",
      assignee: carol,
      creator: carol,
      status: "pending",
      priority: "high",
      dueDate: threeDaysAgo,
    },
    {
      title: "Implement CSV export endpoint",
      description: "Add streaming CSV export for monthly reports.",
      assignee: dave,
      creator: bob,
      status: "in_progress",
      priority: "medium",
      dueDate: today,
    },
    {
      title: "Fix mobile navigation drawer overflow",
      description: "Ensure drawer scrolls cleanly on small viewports.",
      assignee: dave,
      creator: dave,
      status: "completed",
      priority: "low",
      dueDate: today,
    },
    {
      title: "Write onboarding checklist for new hires",
      description: "Update dev environment setup steps and access requests.",
      assignee: eve,
      creator: carol,
      status: "pending",
      priority: "medium",
      dueDate: yesterday,
    },
    {
      title: "Audit API rate-limiting headers",
      description: "Verify X-RateLimit headers across public endpoints.",
      assignee: eve,
      creator: eve,
      status: "completed",
      priority: "high",
      dueDate: tomorrow,
    },
  ];

  const tasks: TaskRecord[] = taskSpecs.map((spec) =>
    ctx.repositories.tasks.create({
      id: crypto.randomUUID(),
      companyId: company.id,
      title: spec.title,
      description: spec.description,
      assignedId: spec.assignee.id,
      createdById: spec.creator.id,
      status: spec.status,
      priority: spec.priority,
      dueDate: spec.dueDate,
      createdAt: nowIso,
      createdBy: spec.creator.id,
    }),
  );

  // Manager Bob shares his sprint retrospective task with User Dave
  const bobTask = tasks.find((t) => t.title === "Run sprint retrospective")!;
  const shares: TaskShareRecord[] = [
    ctx.repositories.taskShares.create({
      id: crypto.randomUUID(),
      taskId: bobTask.id,
      sharedWithId: dave.id,
      sharedById: bob.id,
      createdAt: nowIso,
    }),
  ];

  return {
    alreadySeeded: false,
    company,
    members,
    tasks,
    shares,
  };
}
