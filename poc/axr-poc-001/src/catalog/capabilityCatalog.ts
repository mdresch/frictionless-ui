/**
 * Shared normalized capability-ID catalog across Radix, MUI, and Fluent UI providers.
 *
 * AXR-CONTRACT-001 parity rule: all providers use canonical capability IDs so
 * ContinuityHandoff provider transitions never depend on provider-specific naming.
 * Missing capability slots fail closed to `cap.fallback.accessible`.
 */
export const CAPABILITY_IDS = {
  INTENT_INPUT_DIALOG: "cap.intent.input.dialog",
  GOVERNANCE_EXCEPTION_REVIEW: "cap.governance.exception-review",
  AUDIT_TRAIL: "cap.audit.trail",
  ACCESSIBLE_FALLBACK: "cap.fallback.accessible",
} as const;

export type NormalizedCapabilityId =
  (typeof CAPABILITY_IDS)[keyof typeof CAPABILITY_IDS];

export const ACTION_CLASS_RANK = {
  read: 0,
  draft: 1,
  mutate: 2,
  approve: 3,
  admin: 4,
} as const;

export interface CapabilityDescriptor {
  capabilityId: NormalizedCapabilityId;
  title: string;
  description: string;
  minimumAssurance: "low" | "medium" | "high";
}

export const NORMALIZED_CAPABILITY_CATALOG: Record<
  NormalizedCapabilityId,
  CapabilityDescriptor
> = {
  [CAPABILITY_IDS.INTENT_INPUT_DIALOG]: {
    capabilityId: CAPABILITY_IDS.INTENT_INPUT_DIALOG,
    title: "Intent Intake & Context Capture",
    description:
      "Lightweight interactive intake surface for capturing and refining invoice exception intent.",
    minimumAssurance: "medium",
  },
  [CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW]: {
    capabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
    title: "High-Density Governance Exception Review",
    description:
      "Structured enterprise decision grid with step-up MFA approval and exception escalation.",
    minimumAssurance: "high",
  },
  [CAPABILITY_IDS.AUDIT_TRAIL]: {
    capabilityId: CAPABILITY_IDS.AUDIT_TRAIL,
    title: "Restricted Audit Ledger Inspection",
    description:
      "Redacted enterprise audit ledger verifying historical execution and attestation trails.",
    minimumAssurance: "high",
  },
  [CAPABILITY_IDS.ACCESSIBLE_FALLBACK]: {
    capabilityId: CAPABILITY_IDS.ACCESSIBLE_FALLBACK,
    title: "Deterministic Accessible Non-Sensitive Fallback",
    description:
      "WCAG AAA keyboard-navigable fallback rendered whenever authorization or capability parity cannot be verified.",
    minimumAssurance: "low",
  },
};
