import {
  CAPABILITY_IDS,
  type NormalizedCapabilityId,
} from "../catalog/capabilityCatalog";
import {
  getValidatedManifests,
  type SupportedProviderId,
} from "../catalog/providerManifests";
import type { ContinuityHandoff } from "../generated/contracts";
import type { Stage1IntentClassifier } from "../runtime/intentIntake";
import {
  createContinuityHandoff,
  resumeFromContinuityHandoff,
  runAxrPipeline,
  runAxrPipelineFromPrompt,
  type AxrRunSnapshot,
} from "../runtime/axrRuntime";
import {
  InProcessRpasTransport,
  RpasBoundaryClient,
} from "../runtime/rpasClient";

export type ScenarioId =
  | "radix-to-fluent-allow"
  | "rpas-deny-low-assurance"
  | "expired-context-rollback"
  | "scope-reduction-approve-to-read"
  | "missing-slot-mui-fallback"
  | "mui-audit-ledger-allow"
  | "completed-business-not-achieved"
  | "probabilistic-prompt-intake";

export interface ScenarioResult {
  id: ScenarioId;
  title: string;
  description: string;
  sourceSnapshot?: AxrRunSnapshot;
  handoff?: ContinuityHandoff;
  activeSnapshot: AxrRunSnapshot;
}

export const SCENARIO_LABELS: Array<{ id: ScenarioId; label: string }> = [
  { id: "radix-to-fluent-allow", label: "1. Radix -> Fluent Swap (RPAS Allow)" },
  {
    id: "rpas-deny-low-assurance",
    label: "2. RPAS Fail-Closed Deny (Low Assurance)",
  },
  {
    id: "expired-context-rollback",
    label: "3. Expired Context Rollback (Stage 2)",
  },
  {
    id: "scope-reduction-approve-to-read",
    label: "4. Scope Reduction (Approve -> Read)",
  },
  {
    id: "missing-slot-mui-fallback",
    label: "5. Missing Capability Slot (MUI Fallback)",
  },
  {
    id: "mui-audit-ledger-allow",
    label: "6. MUI Enterprise Audit Ledger (Allow)",
  },
  {
    id: "completed-business-not-achieved",
    label: "7. Completed Execution vs. Outcome Not Achieved",
  },
  {
    id: "probabilistic-prompt-intake",
    label: "8. Stage 1 Probabilistic Intent Intake",
  },
];

const BASE_NOW = "2026-12-20T18:00:00Z";

export function getScenarioSubject(
  id: ScenarioId,
  promptProviderId?: SupportedProviderId
): {
  subjectId: string;
  subjectType: "human" | "service" | "delegated_agent";
  assuranceLevel: "low" | "medium" | "high";
} {
  switch (id) {
    case "rpas-deny-low-assurance":
      return {
        subjectId: "user:finance-reviewer-104",
        subjectType: "human",
        assuranceLevel: "low",
      };
    case "mui-audit-ledger-allow":
      return {
        subjectId: "user:auditor-201",
        subjectType: "human",
        assuranceLevel: "high",
      };
    case "probabilistic-prompt-intake":
      return {
        subjectId:
          promptProviderId === "mui"
            ? "user:auditor-201"
            : "user:finance-reviewer-104",
        subjectType: "human",
        assuranceLevel: "high",
      };
    default:
      return {
        subjectId: "user:finance-reviewer-104",
        subjectType: "human",
        assuranceLevel: "high",
      };
  }
}

async function runRadixIntake(
  manifests: ReturnType<typeof getValidatedManifests>,
  assuranceLevel: "low" | "medium" | "high" = "medium",
  rpasClient?: RpasBoundaryClient
): Promise<AxrRunSnapshot> {
  return runAxrPipeline({
    experienceId: "exp-poc-4821",
    correlationId: "corr-poc-4821",
    durableStateRef: "state-durable-poc-4821-v1",
    manifest: manifests["radix-ui"],
    requestedCapabilityId: CAPABILITY_IDS.INTENT_INPUT_DIALOG,
    requestedAction: "capture_draft_intent",
    resourceScope: "urn:fui:finance:invoice:draft",
    intent: {
      intentId: "intent-resolve-invoice-variance",
      goal: "Review and resolve vendor invoice #4821 amount variance",
      actionClass: "approve",
      interpretationMode: "probabilistic",
      interpretationConfidence: 0.92,
    },
    rawContext: {
      locale: "en-US",
      deviceClass: "desktop",
      ariaRole: "dialog",
      searchScope: "open_invoices",
      themeToken: "colorBrandBackground",
      tenantId: "tenant-acme",
    },
    subject: {
      subjectId: "user:finance-reviewer-104",
      subjectType: "human",
      assuranceLevel,
    },
    policyFixture: { mode: "allow" },
    rpasClient,
    nowIso: BASE_NOW,
  });
}

export async function executeScenario(
  id: ScenarioId,
  options?: {
    recollectedExpiredContext?: boolean;
    rpasClient?: RpasBoundaryClient;
    rawPrompt?: string;
    promptProviderId?: SupportedProviderId;
    stage1Classifier?: Stage1IntentClassifier;
    classifierTimeoutMs?: number;
  }
): Promise<ScenarioResult> {
  const manifests = getValidatedManifests();
  const rpasClient =
    options?.rpasClient ?? new RpasBoundaryClient(new InProcessRpasTransport());

  switch (id) {
    case "radix-to-fluent-allow": {
      const source = await runRadixIntake(manifests, "high", rpasClient);
      const handoff = createContinuityHandoff({
        sourceSnapshot: source,
        targetManifest: manifests["fluent-ui"],
        requestedCapabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
        targetActionClass: "approve",
        handoffReason: "provider_swap",
        checkpointSequence: 2,
        contextCapturedAt: "2026-12-20T17:58:00Z",
        contextExpiresAt: "2026-12-20T18:10:00Z",
        nowIso: "2026-12-20T18:01:00Z",
      });
      const resumed = await resumeFromContinuityHandoff({
        handoff,
        targetManifest: manifests["fluent-ui"],
        requestedCapabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
        requestedAction: "approve_invoice_variance",
        resourceScope: "urn:fui:finance:invoice:4821",
        subject: {
          subjectId: "user:finance-reviewer-104",
          subjectType: "human",
          assuranceLevel: "high",
        },
        policyFixture: { mode: "allow" },
        rpasClient,
        nowIso: "2026-12-20T18:01:05Z",
      });
      return {
        id,
        title: "Radix -> Fluent UI Swap with Fresh RPAS Verification",
        description:
          "Starts on Radix primitive intake, hands off durable non-sensitive progress without inherited permissions, and verifies step-up RPAS authorization on Fluent UI.",
        sourceSnapshot: source,
        handoff,
        activeSnapshot: resumed,
      };
    }

    case "rpas-deny-low-assurance": {
      const snapshot = await runAxrPipeline({
        experienceId: "exp-poc-deny-4821",
        correlationId: "corr-poc-deny-4821",
        durableStateRef: "state-durable-deny-1",
        manifest: manifests["fluent-ui"],
        requestedCapabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
        requestedAction: "approve_invoice_variance",
        resourceScope: "urn:fui:finance:invoice:4821",
        intent: {
          intentId: "intent-resolve-invoice-variance",
          goal: "Approve vendor invoice #4821 under unverified assurance",
          actionClass: "approve",
          interpretationMode: "probabilistic",
          interpretationConfidence: 0.95,
        },
        rawContext: {
          locale: "en-US",
          surfaceDensity: "compact",
          tenantId: "tenant-acme",
        },
        subject: {
          subjectId: "user:finance-reviewer-104",
          subjectType: "human",
          assuranceLevel: "low",
        },
        policyFixture: { mode: "deny" },
        rpasClient,
        nowIso: BASE_NOW,
      });
      return {
        id,
        title: "RPAS Fail-Closed Deny on Low Assurance",
        description:
          "High probabilistic confidence never becomes permission: RPAS withholds step-up governance, denies execution, and renders Fluent UI's accessible fallback.",
        activeSnapshot: snapshot,
      };
    }

    case "expired-context-rollback": {
      const source = await runRadixIntake(manifests, "high", rpasClient);
      const handoff = createContinuityHandoff({
        sourceSnapshot: source,
        targetManifest: manifests["fluent-ui"],
        requestedCapabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
        targetActionClass: "approve",
        handoffReason: "session_interruption",
        checkpointSequence: 3,
        contextCapturedAt: "2026-12-20T17:15:00Z",
        contextExpiresAt: "2026-12-20T17:30:00Z",
        nowIso: "2026-12-20T18:01:00Z",
      });
      const resumed = await resumeFromContinuityHandoff({
        handoff,
        targetManifest: manifests["fluent-ui"],
        requestedCapabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
        requestedAction: "approve_invoice_variance",
        resourceScope: "urn:fui:finance:invoice:4821",
        subject: {
          subjectId: "user:finance-reviewer-104",
          subjectType: "human",
          assuranceLevel: "high",
        },
        policyFixture: { mode: "allow" },
        recollectedContext: options?.recollectedExpiredContext
          ? {
              locale: "en-US",
              surfaceDensity: "compact",
              tenantId: "tenant-acme",
            }
          : undefined,
        rpasClient,
        nowIso: "2026-12-20T18:01:05Z",
      });
      return {
        id,
        title: "Expired Context Rollback to Stage 2",
        description:
          "Because context expired prior to handoff, AXR rolls minimumResumeStage back to context_resolution and blocks resume until fresh context is recollected.",
        sourceSnapshot: source,
        handoff,
        activeSnapshot: resumed,
      };
    }

    case "scope-reduction-approve-to-read": {
      const source = await runRadixIntake(manifests, "high", rpasClient);
      const handoff = createContinuityHandoff({
        sourceSnapshot: source,
        targetManifest: manifests["fluent-ui"],
        requestedCapabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
        targetActionClass: "read",
        handoffReason: "scope_reduction",
        checkpointSequence: 4,
        contextCapturedAt: "2026-12-20T17:58:00Z",
        contextExpiresAt: "2026-12-20T18:10:00Z",
        nowIso: "2026-12-20T18:01:00Z",
      });
      const resumed = await resumeFromContinuityHandoff({
        handoff,
        targetManifest: manifests["fluent-ui"],
        requestedCapabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
        requestedAction: "escalate_exception",
        resourceScope: "urn:fui:finance:invoice:4821",
        subject: {
          subjectId: "user:finance-reviewer-104",
          subjectType: "human",
          assuranceLevel: "high",
        },
        policyFixture: { mode: "allow" },
        rpasClient,
        nowIso: "2026-12-20T18:01:05Z",
      });
      return {
        id,
        title: "Scope Reduction (Approve -> Read)",
        description:
          "ContinuityHandoff narrows actionClass from approve to read during swap to Fluent UI and requires fresh RPAS verification under reduced scope.",
        sourceSnapshot: source,
        handoff,
        activeSnapshot: resumed,
      };
    }

    case "missing-slot-mui-fallback": {
      const snapshot = await runAxrPipeline({
        experienceId: "exp-poc-mui-missing-slot",
        correlationId: "corr-poc-mui-missing-slot",
        durableStateRef: "state-durable-mui-missing-1",
        manifest: manifests.mui,
        requestedCapabilityId:
          CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW as NormalizedCapabilityId,
        requestedAction: "approve_invoice_variance",
        resourceScope: "urn:fui:finance:invoice:4821",
        intent: {
          intentId: "intent-resolve-invoice-variance",
          goal: "Attempt governance exception approval on MUI audit-only provider",
          actionClass: "approve",
          interpretationMode: "deterministic",
        },
        rawContext: {
          locale: "en-US",
          surfaceDensity: "compact",
        },
        subject: {
          subjectId: "user:finance-reviewer-104",
          subjectType: "human",
          assuranceLevel: "high",
        },
        policyFixture: { mode: "allow" },
        rpasClient,
        nowIso: BASE_NOW,
      });
      return {
        id,
        title: "Missing Normalized Capability Slot Fails Closed",
        description:
          "MUI declares cap.audit.trail and cap.fallback.accessible, not cap.governance.exception-review. Parity rules fail closed to MUI's accessible fallback.",
        activeSnapshot: snapshot,
      };
    }

    case "mui-audit-ledger-allow": {
      const snapshot = await runAxrPipeline({
        experienceId: "exp-poc-mui-audit",
        correlationId: "corr-poc-mui-audit",
        durableStateRef: "state-durable-mui-audit-1",
        manifest: manifests.mui,
        requestedCapabilityId: CAPABILITY_IDS.AUDIT_TRAIL,
        requestedAction: "query_audit_entries",
        resourceScope: "urn:fui:audit:ledger:read",
        intent: {
          intentId: "intent-inspect-audit-ledger",
          goal: "Inspect redacted enterprise audit ledger for invoice #4821",
          actionClass: "read",
          interpretationMode: "deterministic",
        },
        rawContext: {
          locale: "en-US",
          surfaceDensity: "compact",
        },
        subject: {
          subjectId: "user:auditor-201",
          subjectType: "human",
          assuranceLevel: "high",
        },
        policyFixture: { mode: "allow" },
        rpasClient,
        nowIso: BASE_NOW,
      });
      return {
        id,
        title: "MUI Enterprise Audit Ledger (RPAS Allow)",
        description:
          "Renders MUI's high-density audit ledger component when RPAS authorizes cap.audit.trail under read scope.",
        activeSnapshot: snapshot,
      };
    }

    case "completed-business-not-achieved": {
      const snapshot = await runAxrPipeline({
        experienceId: "exp-poc-erp-hold",
        correlationId: "corr-poc-erp-hold",
        durableStateRef: "state-durable-erp-hold-1",
        manifest: manifests["fluent-ui"],
        requestedCapabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
        requestedAction: "approve_invoice_variance",
        resourceScope: "urn:fui:finance:invoice:4821",
        intent: {
          intentId: "intent-resolve-invoice-variance",
          goal: "Approve vendor invoice #4821 when downstream ERP hold remains active",
          actionClass: "approve",
          interpretationMode: "deterministic",
        },
        rawContext: {
          locale: "en-US",
          surfaceDensity: "compact",
          tenantId: "tenant-acme",
        },
        subject: {
          subjectId: "user:finance-reviewer-104",
          subjectType: "human",
          assuranceLevel: "high",
        },
        policyFixture: { mode: "allow" },
        downstreamBusinessOutcome: "not_achieved",
        rpasClient,
        nowIso: BASE_NOW,
      });
      return {
        id,
        title: "Technical Execution Completed vs. Business Outcome Not Achieved",
        description:
          "Stage 7 OutcomeEvidence records executionCompletionStatus='completed' alongside businessOutcomeStatus='not_achieved'.",
        activeSnapshot: snapshot,
      };
    }

    case "probabilistic-prompt-intake": {
      const prompt =
        options?.rawPrompt ?? "Approve invoice #4821 amount variance";
      const providerId: SupportedProviderId =
        options?.promptProviderId ?? "fluent-ui";
      const snapshot = await runAxrPipelineFromPrompt({
        rawPrompt: prompt,
        experienceId: "exp-poc-stage1-prompt",
        correlationId: "corr-poc-stage1-prompt",
        durableStateRef: "state-durable-stage1-prompt-1",
        manifest: manifests[providerId],
        rawContext: {
          locale: "en-US",
          surfaceDensity: "compact",
          tenantId: "tenant-acme",
        },
        subject: {
          subjectId:
            providerId === "mui"
              ? "user:auditor-201"
              : "user:finance-reviewer-104",
          subjectType: "human",
          assuranceLevel: "high",
        },
        policyFixture: { mode: "allow" },
        rpasClient,
        classifier: options?.stage1Classifier,
        classifierTimeoutMs: options?.classifierTimeoutMs,
        nowIso: BASE_NOW,
      });
      return {
        id,
        title: "Stage 1 Probabilistic Intent Intake -> Deterministic RPAS",
        description:
          "Parses free-text user intent into candidate capabilities without granting permissions, then gates Stage 2-7 via deterministic RPAS checks.",
        activeSnapshot: snapshot,
      };
    }
  }
}
