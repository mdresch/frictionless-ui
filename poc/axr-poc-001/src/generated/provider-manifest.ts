/* eslint-disable */
// AUTO-GENERATED FROM schemas/**/*.schema.json via `npm run codegen`.
// Do not edit manually; re-run codegen after modifying contract schemas.

/**
 * AXR-CONTRACT-001 v0.2 static component provider manifest declaring the 6 Component Provider Contract facets with zero runtime state or authority.
 */
export interface ProviderManifest {
  contractId: "AXR-CONTRACT-001";
  contractVersion: "0.2";
  objectType: "ProviderManifest";
  manifestId: string;
  providerId: string;
  providerName: string;
  providerTier: "unstyled_primitive" | "enterprise_system";
  providerVersion: string;
  /**
   * @minItems 1
   */
  capabilities: [
    {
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
      componentName: string;
      supportsNonSensitiveFallback: boolean;
      capabilityIdentity: {
        providerId: string;
        componentId: string;
        contractVersion: string;
        /**
         * @minItems 1
         */
        supportedInteractionCapabilities: [string, ...string[]];
      };
      contextRequirements: {
        requiredContextAttributes: string[];
        dataClassification: "public" | "internal" | "confidential" | "restricted";
        permittedInformationExposure: "none" | "summary_only" | "redacted" | "full_authorized";
      };
      authorizationRequirements: {
        requiredPermissions: string[];
        actionScope: string;
        approvalRequirements: "none" | "single_approver" | "dual_control" | "step_up_mfa";
      };
      renderingRequirements: {
        accessibilitySemantics: {
          wcagLevel: "A" | "AA" | "AAA";
          keyboardNavigable: boolean;
          screenReaderAnnounced: boolean;
        };
        /**
         * @minItems 1
         */
        supportedInteractionModes: [
          "pointer" | "keyboard" | "touch" | "voice" | "assistive_tech",
          ...("pointer" | "keyboard" | "touch" | "voice" | "assistive_tech")[]
        ];
        responsiveBehavior: "fluid" | "adaptive_density" | "compact_only" | "fixed";
        deterministicFallbackComponent: string;
      };
      executionBoundaries: {
        permittedActions: string[];
        sideEffectClassification: "read_only" | "idempotent_write" | "state_mutating" | "irreversible";
        requiresExecutionCorrelationId: true;
        failureAndRecoveryBehavior: "fail_closed_fallback" | "retry_safe_state" | "compensate_and_escalate";
      };
      evidenceRequirements: {
        provenanceRequired: boolean;
        executionRecordRequired: boolean;
        verificationStatusRequired: boolean;
        outcomeAttestationRefRequired: boolean;
      };
    },
    ...{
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
      componentName: string;
      supportsNonSensitiveFallback: boolean;
      capabilityIdentity: {
        providerId: string;
        componentId: string;
        contractVersion: string;
        /**
         * @minItems 1
         */
        supportedInteractionCapabilities: [string, ...string[]];
      };
      contextRequirements: {
        requiredContextAttributes: string[];
        dataClassification: "public" | "internal" | "confidential" | "restricted";
        permittedInformationExposure: "none" | "summary_only" | "redacted" | "full_authorized";
      };
      authorizationRequirements: {
        requiredPermissions: string[];
        actionScope: string;
        approvalRequirements: "none" | "single_approver" | "dual_control" | "step_up_mfa";
      };
      renderingRequirements: {
        accessibilitySemantics: {
          wcagLevel: "A" | "AA" | "AAA";
          keyboardNavigable: boolean;
          screenReaderAnnounced: boolean;
        };
        /**
         * @minItems 1
         */
        supportedInteractionModes: [
          "pointer" | "keyboard" | "touch" | "voice" | "assistive_tech",
          ...("pointer" | "keyboard" | "touch" | "voice" | "assistive_tech")[]
        ];
        responsiveBehavior: "fluid" | "adaptive_density" | "compact_only" | "fixed";
        deterministicFallbackComponent: string;
      };
      executionBoundaries: {
        permittedActions: string[];
        sideEffectClassification: "read_only" | "idempotent_write" | "state_mutating" | "irreversible";
        requiresExecutionCorrelationId: true;
        failureAndRecoveryBehavior: "fail_closed_fallback" | "retry_safe_state" | "compensate_and_escalate";
      };
      evidenceRequirements: {
        provenanceRequired: boolean;
        executionRecordRequired: boolean;
        verificationStatusRequired: boolean;
        outcomeAttestationRefRequired: boolean;
      };
    }[]
  ];
  supportedFallbackSlot: string;
  containsRuntimeState: false;
  containsAuthority: false;
}
