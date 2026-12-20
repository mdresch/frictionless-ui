/* eslint-disable */
// AUTO-GENERATED FROM schemas/**/*.schema.json via `npm run codegen`.
// Do not edit manually; re-run codegen after modifying contract schemas.

export type NonSensitiveValue = (string | number | boolean | null) | NonSensitiveValue[] | NonSensitiveObject;

/**
 * AXR-CONTRACT-001 v0.2 active workflow state. Isolates durable intent/state and probabilistic interpretation from deterministic RPAS authorization.
 */
export interface ExperienceInstance {
  contractId: "AXR-CONTRACT-001";
  contractVersion: "0.2";
  objectType: "ExperienceInstance";
  experienceId: string;
  correlationId: string;
  durableStateRef: string;
  currentStage:
    | "intent_resolution"
    | "context_resolution"
    | "capability_discovery"
    | "experience_composition"
    | "governance_evaluation"
    | "execution_orchestration"
    | "outcome_verification";
  status: "active" | "awaiting_governance" | "suspended" | "fallback" | "completed" | "aborted";
  activeProviderId: string;
  activeManifestId: string;
  intent: {
    intentId: string;
    goal: string;
    actionClass: "read" | "draft" | "mutate" | "approve" | "admin";
    interpretationMode: "probabilistic" | "deterministic";
    interpretationConfidence?: number;
  };
  nonSensitiveContext: NonSensitiveObject;
  composedSurfaces: {
    surfaceId: string;
    capabilityId: string;
    slotKind:
      | "action"
      | "input"
      | "data_display"
      | "navigation"
      | "governance_review"
      | "audit_trail"
      | "exception_handler"
      | "fallback";
    fallbackOnly: boolean;
  }[];
  nonSensitiveProgress: {
    completedSteps: string[];
    pendingSteps: string[];
    draftPayloadRef?: string;
  };
  authorizationDecisionRef: string | null;
  updatedAt: string;
}
export interface NonSensitiveObject {
  [k: string]: NonSensitiveValue;
}
