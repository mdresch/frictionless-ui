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

export interface DurableCheckpointStore {
  saveCheckpoint(record: {
    durableStateRef: string;
    handoff: ContinuityHandoff;
    experience?: ExperienceInstance | null;
    savedAt?: string;
  }): StoredCheckpointRecord;
  getCheckpoint(durableStateRef: string): StoredCheckpointRecord | null;
  listRefs(): string[];
}

export declare function createDurableCheckpointStore(options?: {
  filePath?: string | null;
}): DurableCheckpointStore;

export declare function createTempCheckpointFile(prefix?: string): {
  filePath: string;
  cleanup(): void;
};
