import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import providerManifestSchema from "../../../../schemas/axr-contract-001/provider-manifest.schema.json";
import experienceInstanceSchema from "../../../../schemas/axr-contract-001/experience-instance.schema.json";
import authorizationDecisionSchema from "../../../../schemas/axr-contract-001/authorization-decision.schema.json";
import outcomeEvidenceSchema from "../../../../schemas/axr-contract-001/outcome-evidence.schema.json";
import continuityHandoffSchema from "../../../../schemas/axr-contract-002/continuity-handoff.schema.json";
import type {
  AuthorizationDecision,
  ContinuityHandoff,
  ExperienceInstance,
  OutcomeEvidence,
  ProviderManifest,
} from "../generated/contracts";
import { ACTION_CLASS_RANK } from "../catalog/capabilityCatalog";

const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);

const validateManifestSchema = ajv.compile<ProviderManifest>(
  providerManifestSchema
);
const validateExperienceSchema = ajv.compile<ExperienceInstance>(
  experienceInstanceSchema
);
const validateDecisionSchema = ajv.compile<AuthorizationDecision>(
  authorizationDecisionSchema
);
const validateEvidenceSchema = ajv.compile<OutcomeEvidence>(
  outcomeEvidenceSchema
);
const validateHandoffSchema = ajv.compile<ContinuityHandoff>(
  continuityHandoffSchema
);

export class ContractValidationError extends Error {
  readonly objectType: string;
  readonly details: string[];

  constructor(objectType: string, details: string[]) {
    super(`${objectType} validation failed: ${details.join("; ")}`);
    this.name = "ContractValidationError";
    this.objectType = objectType;
    this.details = details;
  }
}

/**
 * Parse raw JSON while rejecting duplicate object keys at any nesting depth,
 * matching `scripts/validate_repo.py` ingestion invariants.
 */
export function parseContractJson(rawJson: string): unknown {
  let index = 0;
  const len = rawJson.length;

  const skipWs = () => {
    while (index < len && /\s/.test(rawJson[index])) {
      index += 1;
    }
  };

  const scanString = (): string => {
    const start = index;
    index += 1; // opening quote
    while (index < len) {
      const ch = rawJson[index];
      if (ch === "\\") {
        index += 2;
        continue;
      }
      if (ch === '"') {
        index += 1;
        return JSON.parse(rawJson.slice(start, index)) as string;
      }
      index += 1;
    }
    throw new ContractValidationError("JsonInput", ["Unterminated JSON string"]);
  };

  const scanValue = (): void => {
    skipWs();
    if (index >= len) {
      throw new ContractValidationError("JsonInput", ["Unexpected end of JSON"]);
    }
    const ch = rawJson[index];
    if (ch === "{") {
      index += 1;
      skipWs();
      const seenKeys = new Set<string>();
      if (rawJson[index] === "}") {
        index += 1;
        return;
      }
      while (index < len) {
        skipWs();
        if (rawJson[index] !== '"') {
          throw new ContractValidationError("JsonInput", ["Expected JSON object key"]);
        }
        const key = scanString();
        if (seenKeys.has(key)) {
          throw new ContractValidationError("JsonInput", [
            `Duplicate JSON key '${key}'`,
          ]);
        }
        seenKeys.add(key);
        skipWs();
        if (rawJson[index] !== ":") {
          throw new ContractValidationError("JsonInput", ["Expected ':' after key"]);
        }
        index += 1;
        scanValue();
        skipWs();
        if (rawJson[index] === ",") {
          index += 1;
          continue;
        }
        if (rawJson[index] === "}") {
          index += 1;
          return;
        }
        throw new ContractValidationError("JsonInput", ["Expected ',' or '}' in object"]);
      }
    } else if (ch === "[") {
      index += 1;
      skipWs();
      if (rawJson[index] === "]") {
        index += 1;
        return;
      }
      while (index < len) {
        scanValue();
        skipWs();
        if (rawJson[index] === ",") {
          index += 1;
          continue;
        }
        if (rawJson[index] === "]") {
          index += 1;
          return;
        }
        throw new ContractValidationError("JsonInput", ["Expected ',' or ']' in array"]);
      }
    } else if (ch === '"') {
      scanString();
    } else {
      while (
        index < len &&
        !/[\s,}\]]/.test(rawJson[index])
      ) {
        index += 1;
      }
    }
  };

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    throw new ContractValidationError("JsonInput", [
      err instanceof Error ? err.message : "Invalid JSON",
    ]);
  }
  scanValue();
  return parsed;
}

export function verifyRunCorrelation(
  experience: ExperienceInstance,
  decision: AuthorizationDecision,
  evidence: OutcomeEvidence
): void {
  const mismatches: string[] = [];
  if (decision.correlationId !== experience.correlationId) {
    mismatches.push("AuthorizationDecision correlationId mismatch");
  }
  if (decision.experienceId !== experience.experienceId) {
    mismatches.push("AuthorizationDecision experienceId mismatch");
  }
  if (evidence.correlationId !== experience.correlationId) {
    mismatches.push("OutcomeEvidence correlationId mismatch");
  }
  if (evidence.experienceId !== experience.experienceId) {
    mismatches.push("OutcomeEvidence experienceId mismatch");
  }
  if (evidence.decisionId !== decision.decisionId) {
    mismatches.push("OutcomeEvidence decisionId mismatch");
  }
  if (mismatches.length > 0) {
    throw new ContractValidationError("CorrelationCheck", mismatches);
  }
}

function assertSchema<T>(
  validator: ((data: unknown) => data is T) & {
    errors?: Array<{ instancePath?: string; message?: string }> | null;
  },
  objectType: string,
  data: unknown,
  semanticCheck?: (typed: T) => string[]
): T {
  if (!validator(data)) {
    const msgs = (validator.errors ?? []).map(
      (err) => `${err.instancePath || "/"} ${err.message ?? "invalid"}`
    );
    throw new ContractValidationError(objectType, msgs);
  }
  if (semanticCheck) {
    const semanticErrors = semanticCheck(data);
    if (semanticErrors.length > 0) {
      throw new ContractValidationError(objectType, semanticErrors);
    }
  }
  return data;
}

export function validateProviderManifest(data: unknown): ProviderManifest {
  return assertSchema(
    validateManifestSchema,
    "ProviderManifest",
    data,
    (manifest) => {
      const cap = manifest.capabilities.find(
        (c) => c.capabilityId === manifest.supportedFallbackSlot
      );
      if (!cap) {
        return [
          `supportedFallbackSlot '${manifest.supportedFallbackSlot}' not present in capabilities`,
        ];
      }
      if (!cap.supportsNonSensitiveFallback) {
        return [
          `supportedFallbackSlot '${manifest.supportedFallbackSlot}' must set supportsNonSensitiveFallback=true`,
        ];
      }
      return [];
    }
  );
}

export function validateExperienceInstance(data: unknown): ExperienceInstance {
  return assertSchema(validateExperienceSchema, "ExperienceInstance", data);
}

export function validateAuthorizationDecision(
  data: unknown
): AuthorizationDecision {
  return assertSchema(
    validateDecisionSchema,
    "AuthorizationDecision",
    data,
    (decision) => {
      if (Date.parse(decision.expiresAt) <= Date.parse(decision.issuedAt)) {
        return ["expiresAt must be strictly after issuedAt"];
      }
      return [];
    }
  );
}

export function validateOutcomeEvidence(data: unknown): OutcomeEvidence {
  return assertSchema(
    validateEvidenceSchema,
    "OutcomeEvidence",
    data,
    (evidence) => {
      if (
        Date.parse(evidence.verifiedAt) <
        Date.parse(evidence.provenance.executedAt)
      ) {
        return ["verifiedAt must not precede provenance.executedAt"];
      }
      return [];
    }
  );
}

export function validateContinuityHandoff(data: unknown): ContinuityHandoff {
  return assertSchema(
    validateHandoffSchema,
    "ContinuityHandoff",
    data,
    (handoff) => {
      const issues: string[] = [];
      const created = Date.parse(handoff.createdAt);
      const expires = Date.parse(handoff.expiresAt);
      if (expires <= created) {
        issues.push("expiresAt must be strictly after createdAt");
      }

      const captured = Date.parse(handoff.contextFreshness.contextCapturedAt);
      const ctxExpires = Date.parse(handoff.contextFreshness.contextExpiresAt);
      if (ctxExpires < captured) {
        issues.push("contextExpiresAt must not precede contextCapturedAt");
      }
      if (
        ctxExpires <= created &&
        handoff.contextFreshness.contextState !==
          "expired_requires_recollection"
      ) {
        issues.push(
          "Expired context must declare contextState='expired_requires_recollection'"
        );
      }

      const priorRank = ACTION_CLASS_RANK[handoff.scopeTransition.priorActionClass];
      const targetRank =
        ACTION_CLASS_RANK[handoff.scopeTransition.targetActionClass];
      const kind = handoff.scopeTransition.scopeTransitionKind;
      if (kind === "reduced" && targetRank >= priorRank) {
        issues.push(
          "scopeTransitionKind='reduced' requires targetActionClass < priorActionClass"
        );
      } else if (kind === "unchanged" && targetRank !== priorRank) {
        issues.push(
          "scopeTransitionKind='unchanged' requires targetActionClass == priorActionClass"
        );
      } else if (
        kind === "escalated_requires_reauth" &&
        targetRank <= priorRank
      ) {
        issues.push(
          "scopeTransitionKind='escalated_requires_reauth' requires targetActionClass > priorActionClass"
        );
      }
      if (
        handoff.preservedIntent.actionClass !==
        handoff.scopeTransition.targetActionClass
      ) {
        issues.push(
          "preservedIntent.actionClass must match scopeTransition.targetActionClass"
        );
      }
      return issues;
    }
  );
}
