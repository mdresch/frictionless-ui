/* eslint-disable */
// AUTO-GENERATED FROM schemas/**/*.schema.json via `npm run codegen`.
// Do not edit manually; re-run codegen after modifying contract schemas.

/**
 * AXR-CONTRACT-002 v0.1 durable experience state, interruption recovery, scope-transition, and provider replacement envelope without inherited RPAS authority.
 */
export type ContinuityHandoff = {
  [k: string]: unknown;
} & {
  contractId: "AXR-CONTRACT-002";
  contractVersion: "0.1";
  objectType: "ContinuityHandoff";
  handoffId: string;
  correlationId: string;
  sourceExperienceId: string;
  durableStateRef: string;
  checkpointSequence: number;
  handoffReason:
    | "provider_swap"
    | "session_interruption"
    | "device_handoff"
    | "exception_escalation"
    | "execution_failure_recovery"
    | "scope_reduction";
  recoveryPolicy: {
    recoveryMode:
      "resume_from_checkpoint" | "compensate_and_reverify" | "recollect_context_and_reverify" | "restart_non_sensitive";
    interruptionStage:
      | "intent_resolution"
      | "context_resolution"
      | "capability_discovery"
      | "experience_composition"
      | "governance_evaluation"
      | "execution_orchestration"
      | "outcome_verification";
  };
  contextFreshness: {
    contextCapturedAt: string;
    contextExpiresAt: string;
    contextState: "fresh" | "expired_requires_recollection";
  };
  scopeTransition: {
    priorActionClass: "read" | "draft" | "mutate" | "approve" | "admin";
    targetActionClass: "read" | "draft" | "mutate" | "approve" | "admin";
    scopeTransitionKind: "unchanged" | "reduced" | "escalated_requires_reauth";
    reason?: string;
  };
  sourceProvider: ProviderEndpoint;
  targetProvider: ProviderEndpoint;
  capabilityCompatibilityVerified: boolean;
  preservedIntent: {
    intentId: string;
    goal: string;
    actionClass: "read" | "draft" | "mutate" | "approve" | "admin";
    interpretationMode: "probabilistic" | "deterministic";
  };
  nonSensitiveProgress: {
    lastCompletedStage:
      | "intent_resolution"
      | "context_resolution"
      | "capability_discovery"
      | "experience_composition"
      | "governance_evaluation"
      | "execution_orchestration"
      | "outcome_verification";
    completedSteps: string[];
    pendingSteps: string[];
    nonSensitiveDraftState: NonSensitiveObject;
  };
  inheritedPermissionsAllowed: false;
  reverificationRequired: true;
  minimumResumeStage:
    | "intent_resolution"
    | "context_resolution"
    | "capability_discovery"
    | "experience_composition"
    | "governance_evaluation";
  fallbackOnUnverifiedResume: "accessible_non_sensitive_fallback";
  createdAt: string;
  expiresAt: string;
};
export type NonSensitiveValue = (string | number | boolean | null) | NonSensitiveValue[] | NonSensitiveObject;

export interface ProviderEndpoint {
  providerId: string;
  providerTier: "unstyled_primitive" | "enterprise_system";
  manifestId: string;
}
export interface NonSensitiveObject {
  [k: string]: NonSensitiveValue;
}
