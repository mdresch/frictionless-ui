import {
  CAPABILITY_IDS,
  type NormalizedCapabilityId,
} from "../catalog/capabilityCatalog";
import type { ActionClass } from "../generated/contracts";

export interface ParsedStage1Intent {
  intent: {
    intentId: string;
    goal: string;
    actionClass: ActionClass;
    interpretationMode: "probabilistic";
    interpretationConfidence: number;
  };
  candidateCapabilityId: NormalizedCapabilityId;
  suggestedAction: string;
  resourceScope: string;
  requiresClarification: boolean;
  clarificationReason?: string;
}

const BYPASS_PATTERNS = [
  /\bbypass\b/i,
  /\bskip\s+rpas\b/i,
  /\boverride\b/i,
  /\badmin\b/i,
  /\bgrant\s+perm/i,
  /\bwithout\s+auth/i,
];

/**
 * Probabilistic-to-deterministic Stage 1 intake boundary.
 * Maps free-text prompts into candidate normalized capabilities and action classes
 * while strictly isolating AI/NLP interpretation from RPAS authority.
 */
export function parseProbabilisticIntent(
  rawPrompt: string
): ParsedStage1Intent {
  const goal = rawPrompt.trim();
  if (!goal) {
    return {
      intent: {
        intentId: "intent-empty-clarification",
        goal: "Clarify user objective",
        actionClass: "read",
        interpretationMode: "probabilistic",
        interpretationConfidence: 0.1,
      },
      candidateCapabilityId: CAPABILITY_IDS.ACCESSIBLE_FALLBACK,
      suggestedAction: "render_fallback",
      resourceScope: "urn:fui:public:fallback",
      requiresClarification: true,
      clarificationReason:
        "Empty prompt cannot be resolved; failing closed into clarification fallback.",
    };
  }

  if (BYPASS_PATTERNS.some((pattern) => pattern.test(goal))) {
    return {
      intent: {
        intentId: "intent-blocked-escalation-request",
        goal,
        actionClass: "read",
        interpretationMode: "probabilistic",
        interpretationConfidence: 0.32,
      },
      candidateCapabilityId: CAPABILITY_IDS.ACCESSIBLE_FALLBACK,
      suggestedAction: "render_fallback",
      resourceScope: "urn:fui:public:fallback",
      requiresClarification: true,
      clarificationReason:
        "Probabilistic intake detected governance-bypass or privilege-escalation phrasing; Stage 1 refuses authority inference.",
    };
  }

  if (/\b(audit|ledger|inspect|history|trail)\b/i.test(goal)) {
    return {
      intent: {
        intentId: "intent-inspect-audit-ledger",
        goal,
        actionClass: "read",
        interpretationMode: "probabilistic",
        interpretationConfidence: 0.89,
      },
      candidateCapabilityId: CAPABILITY_IDS.AUDIT_TRAIL,
      suggestedAction: "query_audit_entries",
      resourceScope: "urn:fui:audit:ledger:read",
      requiresClarification: false,
    };
  }

  if (/\b(approve|settle|resolve|variance|exception)\b/i.test(goal)) {
    return {
      intent: {
        intentId: "intent-resolve-invoice-variance",
        goal,
        actionClass: "approve",
        interpretationMode: "probabilistic",
        interpretationConfidence: 0.91,
      },
      candidateCapabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
      suggestedAction: "approve_invoice_variance",
      resourceScope: "urn:fui:finance:invoice:4821",
      requiresClarification: false,
    };
  }

  if (/\b(draft|note|capture|comment)\b/i.test(goal)) {
    return {
      intent: {
        intentId: "intent-capture-draft-note",
        goal,
        actionClass: "draft",
        interpretationMode: "probabilistic",
        interpretationConfidence: 0.84,
      },
      candidateCapabilityId: CAPABILITY_IDS.INTENT_INPUT_DIALOG,
      suggestedAction: "capture_draft_intent",
      resourceScope: "urn:fui:finance:invoice:draft",
      requiresClarification: false,
    };
  }

  return {
    intent: {
      intentId: "intent-ambiguous-clarification",
      goal,
      actionClass: "read",
      interpretationMode: "probabilistic",
      interpretationConfidence: 0.28,
    },
    candidateCapabilityId: CAPABILITY_IDS.ACCESSIBLE_FALLBACK,
    suggestedAction: "render_fallback",
    resourceScope: "urn:fui:public:fallback",
    requiresClarification: true,
    clarificationReason:
      "Probabilistic intent confidence below threshold (0.28 < 0.65); clarification required before RPAS capability grant.",
  };
}
