import type {
  ContinuityHandoff,
  ExperienceInstance,
} from "../src/generated/contracts";

export interface StoredCheckpointRecord {
  durableStateRef: string;
  handoff: ContinuityHandoff;
  experience: ExperienceInstance | null;
  savedAt: string;
}

export interface AsyncCheckpointStore {
  readonly backend?: string;
  saveCheckpoint(record: {
    durableStateRef: string;
    handoff: ContinuityHandoff;
    experience?: ExperienceInstance | null;
    savedAt?: string;
  }): Promise<StoredCheckpointRecord> | StoredCheckpointRecord;
  getCheckpoint(
    durableStateRef: string
  ): Promise<StoredCheckpointRecord | null> | StoredCheckpointRecord | null;
  listRefs(): Promise<string[]> | string[];
  close?(): Promise<void> | void;
}

export type DurableCheckpointStore = AsyncCheckpointStore;

export interface PgQueryable {
  query(
    text: string,
    values?: unknown[]
  ): Promise<{ rows?: Array<Record<string, unknown>> }>;
}

export interface PgPoolLike extends PgQueryable {
  connect?(): Promise<PgQueryable & { release?: () => void }>;
  end?(): Promise<void>;
}

export interface RedisClientLike {
  isOpen?: boolean;
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ...args: unknown[]): Promise<unknown>;
  eval?: {
    (script: string, numKeys: number, ...args: string[]): Promise<unknown>;
    (
      script: string,
      options: { keys: string[]; arguments: string[] }
    ): Promise<unknown>;
  };
  sAdd?(key: string, member: string): Promise<unknown>;
  sadd?(key: string, member: string): Promise<unknown>;
  sMembers?(key: string): Promise<string[]>;
  smembers?(key: string): Promise<string[]>;
  ping?(): Promise<unknown>;
  on?(event: string, listener: (...args: unknown[]) => void): unknown;
  quit?(): Promise<unknown>;
  disconnect?(): unknown;
}

export type RedisDialect = "ioredis" | "node-redis";

export declare class OptionalDriverNotAvailableError extends Error {
  readonly driver: string;
  readonly code: string;
}

export declare function isNodeRedisClient(
  client: unknown,
  dialect?: RedisDialect
): boolean;

export declare function setRedisKeyIfAbsent(
  client: RedisClientLike,
  key: string,
  value: string,
  dialect?: RedisDialect
): Promise<unknown>;

export declare function evalRedisScript(
  client: RedisClientLike,
  script: string,
  keys: string[],
  args: string[],
  dialect?: RedisDialect
): Promise<unknown>;

export declare function createSqliteCheckpointStore(options?: {
  dbPath?: string;
}): AsyncCheckpointStore;

export declare function createPgCheckpointStore(options: {
  pool: PgPoolLike;
  tableName?: string;
}): AsyncCheckpointStore;

export declare function createRedisCheckpointStore(options: {
  client: RedisClientLike;
  keyPrefix?: string;
  indexKey?: string;
  dialect?: RedisDialect;
}): AsyncCheckpointStore;

export declare function createDurableCheckpointStore(options?: {
  filePath?: string | null;
  dbPath?: string | null;
}): AsyncCheckpointStore;

export declare function createTempCheckpointFile(prefix?: string): {
  filePath: string;
  cleanup(): void;
};

export declare function createTempSqlitePath(
  filename?: string,
  prefix?: string
): {
  dir: string;
  dbPath: string;
  cleanup(): void;
};

export type DynamicModuleImporter = (specifier: string) => Promise<unknown>;

export declare function loadOptionalPgPool(
  pgUrl: string,
  options?: { importer?: DynamicModuleImporter }
): Promise<PgPoolLike>;

export declare function loadOptionalRedisClient(
  redisUrl: string,
  options?: {
    importer?: DynamicModuleImporter;
    candidates?: Array<"redis" | "ioredis">;
  }
): Promise<RedisClientLike>;

export declare function resolveBackendSelection(options?: {
  env?: Record<string, string | undefined>;
  backend?: string;
  pgUrl?: string;
  redisUrl?: string;
}): {
  backend: "sqlite" | "jsonl" | "pg" | "redis";
  pgUrl: string | null;
  redisUrl: string | null;
};

export declare function resolveCheckpointStoreFromEnv(options?: {
  env?: Record<string, string | undefined>;
  backend?: string;
  pgUrl?: string;
  redisUrl?: string;
  dbPath?: string | null;
  filePath?: string | null;
  tableName?: string;
  keyPrefix?: string;
  indexKey?: string;
  dialect?: RedisDialect;
  importer?: DynamicModuleImporter;
}): Promise<AsyncCheckpointStore>;
