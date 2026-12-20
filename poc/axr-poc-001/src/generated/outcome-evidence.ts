/* eslint-disable */
// AUTO-GENERATED FROM schemas/**/*.schema.json via `npm run codegen`.
// Do not edit manually; re-run codegen after modifying contract schemas.

/**
 * AXR-CONTRACT-001 v0.2 immutable verification record distinguishing technical execution completion from verified business outcomes.
 */
export type OutcomeEvidence = {
  [k: string]: unknown;
} & {
  contractId: "AXR-CONTRACT-001";
  contractVersion: "0.2";
  objectType: "OutcomeEvidence";
  evidenceId: string;
  correlationId: string;
  executionCorrelationId: string;
  experienceId: string;
  decisionId: string;
  verifiedStage: "outcome_verification";
  executionCompletionStatus: "completed" | "failed" | "blocked_fail_closed" | "not_executed";
  businessOutcomeStatus: "achieved" | "partially_achieved" | "not_achieved" | "indeterminate" | "blocked";
  boundaryChecksPassed: boolean;
  provenance: {
    providerId: string;
    manifestId: string;
    actorId: string;
    executedAt: string;
  };
  outcomeAttestationRefs: string[];
  summary: string;
  grantsFutureAuthority: false;
  verifiedAt: string;
  evidenceDigest: string;
};
