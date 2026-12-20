/* eslint-disable */
// AUTO-GENERATED FROM schemas/**/*.schema.json via `npm run codegen`.
// Do not edit manually; re-run codegen after modifying contract schemas.

/**
 * AXR-CONTRACT-001 v0.2 deterministic, stage-scoped, fail-closed permission decision issued by RPAS.
 */
export type AuthorizationDecision = {
  [k: string]: unknown;
} & {
  contractId: "AXR-CONTRACT-001";
  contractVersion: "0.2";
  objectType: "AuthorizationDecision";
  governanceAuthority: "RPAS";
  decisionId: string;
  correlationId: string;
  experienceId: string;
  evaluatedStage:
    | "intent_resolution"
    | "context_resolution"
    | "capability_discovery"
    | "experience_composition"
    | "governance_evaluation"
    | "execution_orchestration"
    | "outcome_verification";
  subject: {
    subjectId: string;
    subjectType: "human" | "service" | "delegated_agent";
    assuranceLevel: "low" | "medium" | "high";
  };
  resourceScope: string;
  requestedAction: string;
  verdict: "allow" | "deny" | "fail_closed_fallback";
  grantedCapabilities: string[];
  fallbackMode: "none" | "accessible_non_sensitive_fallback";
  /**
   * @minItems 1
   */
  enforcedAtBoundary: [
    "axr_stage" | "data_boundary" | "execution_boundary",
    ...("axr_stage" | "data_boundary" | "execution_boundary")[]
  ];
  policyVersion: string;
  issuedAt: string;
  expiresAt: string;
  issuer: string;
  transferableAcrossProviders: false;
};
