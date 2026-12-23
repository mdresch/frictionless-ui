import { CAPABILITY_IDS } from "../catalog/capabilityCatalog";
import {
  getValidatedManifests,
  type SupportedProviderId,
} from "../catalog/providerManifests";
import type { ComposedPageSpec } from "../catalog/designBlockCatalog";
import type { VisibleUiContext } from "../contracts/validators";
import type { ContinuityHandoff } from "../generated/contracts";
import {
  createContinuityHandoff,
  resumeFromContinuityHandoff,
  runAxrPipeline,
  type AxrRunSnapshot,
} from "./axrRuntime";
import { InProcessRpasTransport, RpasBoundaryClient } from "./rpasClient";

const DEMO_OPERATOR_SUBJECT = {
  subjectId: "user:finance-reviewer-104",
  subjectType: "human" as const,
  assuranceLevel: "high" as const,
};

export interface StudioGovernanceRecord {
  snapshot: AxrRunSnapshot;
  handoff: ContinuityHandoff | null;
}

/**
 * Executes AXR 7-stage & ContinuityHandoff verification silently under the hood
 * for every design composition, provider swap, or fail-closed safety block.
 */
export async function runStudioGovernanceCheck(params: {
  runSeq: number;
  providerId: SupportedProviderId;
  spec: ComposedPageSpec | null;
  blockedUnsafe: boolean;
  priorSnapshot?: AxrRunSnapshot | null;
  handoffReason?: ContinuityHandoff["handoffReason"];
  checkpointSequence?: number;
  visibleUiContext?: VisibleUiContext | null;
  visibleUiContextBytes?: number;
}): Promise<StudioGovernanceRecord> {
  const manifests = getValidatedManifests();
  // Select a schema-matched capability for each provider manifest:
  // fluent-ui -> governance review (`approve`), mui/antd/carbon -> audit trail (`read`),
  // radix-ui/shadcn-ui/mantine/chakra-ui/react-aria/headless-ui/heroui/adaptive-cards -> composable surface (`draft`)
  const contractCapability =
    params.providerId === "fluent-ui"
      ? CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW
      : params.providerId === "mui" ||
          params.providerId === "antd" ||
          params.providerId === "carbon"
        ? CAPABILITY_IDS.AUDIT_TRAIL
        : CAPABILITY_IDS.INTENT_INPUT_DIALOG;

  const actionClass =
    params.providerId === "fluent-ui"
      ? ("approve" as const)
      : params.providerId === "mui" ||
          params.providerId === "antd" ||
          params.providerId === "carbon"
        ? ("read" as const)
        : ("draft" as const);

  const requestedAction =
    params.providerId === "fluent-ui"
      ? "approve_invoice_variance"
      : params.providerId === "mui" ||
          params.providerId === "antd" ||
          params.providerId === "carbon"
        ? "query_audit_entries"
        : "capture_draft_intent";

  const resourceScope =
    params.providerId === "mui" ||
    params.providerId === "antd" ||
    params.providerId === "carbon"
      ? "urn:fui:audit:ledger:read"
      : "urn:fui:finance:invoice:4821";

  const manifest = manifests[params.providerId];
  const client = new RpasBoundaryClient(new InProcessRpasTransport());
  const nowIso = "2026-12-21T19:25:00Z";

  const rawContext: Record<string, unknown> = {
    locale: "en-US",
    surfaceDensity: "comfortable",
    tenantId: "studio-sandbox",
    designArchetype: params.spec?.archetypeLabel ?? "blocked_fallback",
    blockTypes: params.spec
      ? params.spec.blocks.map((b) => b.type).join(",")
      : "none",
    ...(params.visibleUiContextBytes !== undefined
      ? { visibleUiContextBytes: params.visibleUiContextBytes }
      : {}),
    ...(params.visibleUiContext
      ? { visibleUiBlockCount: params.visibleUiContext.blocks.length }
      : {}),
  };

  if (params.priorSnapshot && params.handoffReason && !params.blockedUnsafe) {
    const handoff = createContinuityHandoff({
      sourceSnapshot: params.priorSnapshot,
      targetManifest: manifest,
      requestedCapabilityId: contractCapability,
      targetActionClass: actionClass,
      handoffReason: params.handoffReason,
      checkpointSequence: params.checkpointSequence ?? 2,
      contextCapturedAt: "2026-12-21T19:20:00Z",
      contextExpiresAt: "2026-12-21T19:35:00Z",
      nowIso,
    });

    const snapshot = await resumeFromContinuityHandoff({
      handoff,
      targetManifest: manifest,
      requestedCapabilityId: contractCapability,
      requestedAction,
      resourceScope,
      recollectedContext: rawContext,
      subject: DEMO_OPERATOR_SUBJECT,
      policyFixture: { mode: "allow" },
      rpasClient: client,
      nowIso,
    });

    return { snapshot, handoff };
  }

  const snapshot = await runAxrPipeline({
    experienceId: `exp-studio-${params.runSeq}`,
    correlationId: `corr-studio-${params.runSeq}`,
    durableStateRef: `state-studio-workspace`,
    manifest,
    requestedCapabilityId: contractCapability,
    requestedAction,
    resourceScope,
    intent: {
      intentId: `intent-studio-${params.runSeq}`,
      goal: params.spec
        ? `Compose ${params.spec.title} (${params.spec.blocks.length} blocks)`
        : "Block unsafe UI composition attempt",
      actionClass,
      interpretationMode: "probabilistic",
      interpretationConfidence: params.blockedUnsafe ? 0.15 : 0.94,
    },
    rawContext,
    subject: DEMO_OPERATOR_SUBJECT,
    policyFixture: { mode: params.blockedUnsafe ? "deny" : "allow" },
    rpasClient: client,
    nowIso,
  });

  return { snapshot, handoff: null };
}
