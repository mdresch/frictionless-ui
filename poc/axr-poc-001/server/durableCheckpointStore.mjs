import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  ContractValidationError,
  parseContractJson,
} from "../src/contracts/jsonGuard.mjs";
import { assertValid, compileRepoSchema } from "./httpUtils.mjs";

const validateHandoff = compileRepoSchema(
  "schemas/axr-contract-002/continuity-handoff.schema.json"
);
const validateExperience = compileRepoSchema(
  "schemas/axr-contract-001/experience-instance.schema.json"
);

function assertCheckpointEntryValid(entry) {
  if (!entry || typeof entry !== "object") {
    throw new ContractValidationError("CheckpointRecord", [
      "Expected checkpoint object",
    ]);
  }
  assertValid(validateHandoff, "ContinuityHandoff", entry.handoff);
  if (
    typeof entry.durableStateRef !== "string" ||
    entry.durableStateRef !== entry.handoff.durableStateRef
  ) {
    throw new ContractValidationError("CheckpointRecord", [
      "durableStateRef must match handoff.durableStateRef",
    ]);
  }
  if (entry.experience !== undefined && entry.experience !== null) {
    assertValid(validateExperience, "ExperienceInstance", entry.experience);
    if (entry.experience.authorizationDecisionRef !== null) {
      throw new ContractValidationError("CheckpointRecord", [
        "Persisted checkpoint experience must strip authorizationDecisionRef (must be null)",
      ]);
    }
  }
}

export function createDurableCheckpointStore(options = {}) {
  const filePath = options.filePath ?? null;
  const checkpoints = new Map();

  if (filePath && fs.existsSync(filePath)) {
    const rawLines = fs
      .readFileSync(filePath, "utf8")
      .split(/\r?\n/)
      .filter((line) => line.trim().length > 0);
    for (const line of rawLines) {
      const entry = parseContractJson(line);
      assertCheckpointEntryValid(entry);
      const existing = checkpoints.get(entry.durableStateRef);
      if (
        !existing ||
        entry.handoff.checkpointSequence > existing.handoff.checkpointSequence
      ) {
        checkpoints.set(entry.durableStateRef, entry);
      }
    }
  }

  return {
    saveCheckpoint(record) {
      const entry = {
        durableStateRef: record.durableStateRef,
        handoff: record.handoff,
        experience: record.experience ?? null,
        savedAt: record.savedAt ?? new Date().toISOString(),
      };
      assertCheckpointEntryValid(entry);

      const existing = checkpoints.get(entry.durableStateRef);
      if (
        existing &&
        entry.handoff.checkpointSequence <= existing.handoff.checkpointSequence
      ) {
        throw new ContractValidationError("CheckpointRecord", [
          `Stale checkpointSequence ${entry.handoff.checkpointSequence} <= existing ${existing.handoff.checkpointSequence}`,
        ]);
      }

      checkpoints.set(entry.durableStateRef, entry);
      if (filePath) {
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        fs.appendFileSync(filePath, `${JSON.stringify(entry)}\n`, "utf8");
      }
      return entry;
    },

    getCheckpoint(durableStateRef) {
      return checkpoints.get(durableStateRef) ?? null;
    },

    listRefs() {
      return Array.from(checkpoints.keys());
    },
  };
}

export function createTempCheckpointFile(prefix = "axr-checkpoints-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const filePath = path.join(dir, "checkpoints.jsonl");
  return {
    filePath,
    cleanup() {
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}
