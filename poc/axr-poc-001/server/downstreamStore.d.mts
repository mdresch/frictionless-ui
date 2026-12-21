import type {
  DynamicModuleImporter,
  PgPoolLike,
  RedisClientLike,
  RedisDialect,
} from "./durableCheckpointStore.mjs";

export interface DownstreamMutationRecord {
  executionRecordId: string;
  decisionId: string;
  correlationId: string;
  requestedAction: string;
  actorId: string;
  executedAt: string;
}

export interface DownstreamInvoiceState {
  invoiceId: string;
  status: string;
  erpHoldActive: boolean;
  mutations: DownstreamMutationRecord[];
}

export interface ConsumeAndMutateResult {
  executionRecordId: string;
  invoiceStatus: string;
  erpHoldActive: boolean;
  businessOutcomeAchieved: boolean;
  outcomeSummary: string;
  mutationCount: number;
}

export interface AsyncDownstreamStore {
  readonly backend?: string;
  getInvoiceState(
    invoiceId?: string
  ): Promise<DownstreamInvoiceState | null>;
  consumeDecisionAndMutate(params: {
    decisionId: string;
    experienceId: string;
    correlationId: string;
    invoiceId?: string;
    requestedAction: string;
    actorId: string;
    executedAt: string;
  }): Promise<ConsumeAndMutateResult>;
  close?(): Promise<void> | void;
}

export declare class ReplayDetectedError extends Error {
  readonly decisionId: string;
}

export declare function createSqliteDownstreamStore(options?: {
  dbPath?: string;
  erpHoldActive?: boolean;
}): AsyncDownstreamStore;

export declare function createPgDownstreamStore(options: {
  pool: PgPoolLike;
  erpHoldActive?: boolean;
}): AsyncDownstreamStore;

export declare function createRedisDownstreamStore(options: {
  client: RedisClientLike;
  keyPrefix?: string;
  dialect?: RedisDialect;
  erpHoldActive?: boolean;
}): AsyncDownstreamStore;

export declare function resolveDownstreamStoreFromEnv(options?: {
  env?: Record<string, string | undefined>;
  backend?: string;
  pgUrl?: string;
  redisUrl?: string;
  dbPath?: string;
  erpHoldActive?: boolean;
  keyPrefix?: string;
  dialect?: RedisDialect;
  importer?: DynamicModuleImporter;
}): Promise<AsyncDownstreamStore>;
