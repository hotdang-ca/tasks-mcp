import path from "node:path";
import { createDatabase } from "./db/client.js";
import { systemClock, type Clock } from "./date.js";
import { createSqliteRepositories } from "./repositories/sqlite.js";
import type { Repositories } from "./repositories/types.js";
import { createAuthService, type AuthService } from "./services/auth-service.js";
import {
  createMemberService,
  type MemberService,
} from "./services/member-service.js";
import { createTaskService, type TaskService } from "./services/task-service.js";

export interface CoreContextOptions {
  clock?: Clock;
  timeZone?: string;
}

export interface CoreContext {
  repositories: Repositories;
  auth: AuthService;
  members: MemberService;
  tasks: TaskService;
  clock: Clock;
  timeZone?: string;
  close: () => void;
}

export function resolveDefaultDbPath(cwd: string = process.cwd()): string {
  return process.env.TASKS_DB_PATH ?? path.resolve(cwd, "../../data/tasks.db");
}

export function createCoreContext(
  dbPath: string = ":memory:",
  options: CoreContextOptions = {},
): CoreContext {
  const clock = options.clock ?? systemClock;
  const dbHandle = createDatabase(dbPath);
  const repositories = createSqliteRepositories(dbHandle.db);
  const auth = createAuthService(repositories, clock);
  const members = createMemberService(repositories, clock);
  const tasks = createTaskService(repositories, clock, options.timeZone);

  return {
    repositories,
    auth,
    members,
    tasks,
    clock,
    timeZone: options.timeZone,
    close: () => dbHandle.close(),
  };
}
