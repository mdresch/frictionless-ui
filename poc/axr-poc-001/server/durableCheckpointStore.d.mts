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
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ...args: unknown[]): Promise<unknown>;
  eval?(script: string, numKeys: number, ...args: string[]): Promise<unknown>;
  sAdd?(key: string, member: string): Promise<unknown>;
  sadd?(key: string, member: string): Promise<unknown>;
  sMembers?(key: string): Promise<string[]>;
  smembers?(key: string): Promise<string[]>;
  quit?(): Promise<unknown>;
}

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
