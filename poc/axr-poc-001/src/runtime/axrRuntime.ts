import type {
  AXRStage,
  ActionClass,
  AuthorizationDecision,
  ContinuityHandoff,
  ExperienceInstance,
  OutcomeEvidence,
  ProviderManifest,
  SlotKind,
} from "../generated/contracts";
import {
  ACTION_CLASS_RANK,
  CAPABILITY_IDS,
  type NormalizedCapabilityId,
} from "../catalog/capabilityCatalog";
import type { SupportedProviderId } from "../catalog/providerManifests";
import {
  validateContinuityHandoff,
  validateExperienceInstance,
  validateOutcomeEvidence,
  verifyOutcomeEvidenceDigest,
} from "../contracts/validators";
import {
  resolveStage1IntentWithClassifier,
  type Stage1IntentClassifier,
} from "./intentIntake";
import { computeCanonicalSha256 } from "./outcomeDigest";
import {
  type DownstreamExecutionResult,
  InProcessRpasTransport,
  RpasBoundaryClient,
  verifyRunCorrelation,
} from "./rpasClient";
import type { RpasPolicyFixture, RpasSubjectInput } from "./rpasEngine";

export interface StageTraceEntry {
  stage: AXRStage;
  status: "passed" | "blocked_fail_closed" | "skipped_on_fallback";
  summary: string;
}

export interface ActiveSurfaceSlot {
  providerId: SupportedProviderId;
  capabilityId: NormalizedCapabilityId;
  componentName: string;
  slotKind: SlotKind;
  fallbackActive: boolean;
  fallbackReason?: string;
}

export interface AxrRunSnapshot {
  stageTrace: StageTraceEntry[];
  manifest: ProviderManifest;
  experience: ExperienceInstance;
  decision: AuthorizationDecision;
  decisionToken: string | null;
  downstreamResult?: DownstreamExecutionResult;
  attestedArtifact: Record<string, unknown>;
  outcomeEvidence: OutcomeEvidence;
  activeSlot: ActiveSurfaceSlot;
  redactedContextFields: string[];
  withheldCapabilities: string[];
  rpasModeLabel: string;
  boundaryFailClosed: boolean;
  stage1Classifier?: {
    classifierName: string;
    classifierFailed: boolean;
    timedOut: boolean;
  };
}

export interface RunAxrPipelineInput {
  experienceId: string;
  correlationId: string;
  durableStateRef: string;
  manifest: ProviderManifest;
  requestedCapabilityId: NormalizedCapabilityId;
  requestedAction: string;
  resourceScope: string;
  intent: {
    intentId: string;
    goal: string;
    actionClass: ActionClass;
    interpretationMode: "probabilistic" | "deterministic";
    interpretationConfidence?: number;
  };
  rawContext: Record<string, unknown>;
  subject: RpasSubjectInput;
  policyFixture: RpasPolicyFixture;
  downstreamBusinessOutcome?: "achieved" | "not_achieved";
  rpasClient?: RpasBoundaryClient;
  nowIso: string;
}

export async function runAxrPipeline(
  input: RunAxrPipelineInput
): Promise<AxrRunSnapshot> {
  const client =
    input.rpasClient ?? new RpasBoundaryClient(new InProcessRpasTransport());
  const stageTrace: StageTraceEntry[] = [];
  const nowMs = Date.parse(input.nowIso);
  let anyBoundaryFailClosed = false;

  // Stage 1: Intent Resolution (probabilistic intent never creates permissions)
  stageTrace.push({
    stage: "intent_resolution",
    status: "passed",
    summary: `Normalized ${input.intent.interpretationMode} intent '${input.intent.intentId}' (actionClass=${input.intent.actionClass}) with zero implicit authority.`,
  });

  const targetCap = input.manifest.capabilities.find(
    (c) => c.capabilityId === input.requestedCapabilityId
  );
  const fallbackCap = input.manifest.capabilities.find(
    (c) => c.capabilityId === input.manifest.supportedFallbackSlot
  );
  if (!fallbackCap) {
    throw new Error(
      `Provider '${input.manifest.providerId}' missing fallback slot '${input.manifest.supportedFallbackSlot}'`
    );
  }

  // Stage 2: Context Resolution + RPAS exposure check
  const exposureBasis = targetCap ?? fallbackCap;
  const exposureRes = await client.checkContextExposure({
    subject: input.subject,
    capability: exposureBasis,
    rawContext: input.rawContext,
  });
  if (exposureRes.boundaryFailClosed) {
    anyBoundaryFailClosed = true;
  }

  stageTrace.push({
    stage: "context_resolution",
    status: exposureRes.boundaryFailClosed ? "blocked_fail_closed" : "passed",
    summary: exposureRes.boundaryFailClosed
      ? `RPAS boundary failed closed on context check (${exposureRes.boundaryError ?? "unavailable"}); redacted all ${exposureRes.redactedFields.length} field(s).`
      : exposureRes.redactedFields.length > 0
        ? `RPAS redacted ${exposureRes.redactedFields.length} field(s) [${exposureRes.redactedFields.join(", ")}] under ${exposureBasis.contextRequirements.permittedInformationExposure} exposure.`
        : `Collected ${Object.keys(exposureRes.clearedContext).length} RPAS-cleared non-sensitive context attribute(s).`,
  });

  // Stage 3: Capability Discovery + RPAS visibility filter
  const discoveryRes = await client.filterCapabilities({
    manifest: input.manifest,
    subject: input.subject,
    policyFixture: input.policyFixture,
  });
  if (discoveryRes.boundaryFailClosed) {
    anyBoundaryFailClosed = true;
  }

  const discoveredCap = discoveryRes.discoveredCapabilities.find(
    (c) => c.capabilityId === input.requestedCapabilityId
  );
  const parityMatched = Boolean(targetCap && discoveredCap);

  stageTrace.push({
    stage: "capability_discovery",
    status:
      parityMatched && !discoveryRes.boundaryFailClosed
        ? "passed"
        : "blocked_fail_closed",
    summary: discoveryRes.boundaryFailClosed
      ? `RPAS discovery boundary failed closed (${discoveryRes.boundaryError ?? "unavailable"}); restricted to fallback-only slots.`
      : !targetCap
        ? `Provider '${input.manifest.providerId}' lacks normalized slot '${input.requestedCapabilityId}'; parity check triggers accessible fallback.`
        : !discoveredCap
          ? `RPAS withheld '${input.requestedCapabilityId}' during discovery for assurance='${input.subject.assuranceLevel}'.`
          : `Discovered compatible capability '${discoveredCap.componentName}' (${discoveredCap.capabilityId}).`,
  });

  // Stage 4: Experience Composition (unprivileged plan; zero embedded grants)
  const composedSurfaces: ExperienceInstance["composedSurfaces"] = [
    ...(discoveredCap
      ? [
          {
            surfaceId: "surf-primary",
            capabilityId: discoveredCap.capabilityId,
            slotKind: discoveredCap.slotKind,
            fallbackOnly: false,
          },
        ]
      : []),
    {
      surfaceId: "surf-fallback",
      capabilityId: fallbackCap.capabilityId,
      slotKind: fallbackCap.slotKind,
      fallbackOnly: true,
    },
  ];

  stageTrace.push({
    stage: "experience_composition",
    status: "passed",
    summary: `Composed unprivileged ExperienceInstance for provider '${input.manifest.providerId}' with deterministic fallback '${fallbackCap.componentName}'.`,
  });

  // Stage 5: Deterministic RPAS Governance Evaluation
  const preDecisionInstance = validateExperienceInstance({
    contractId: "AXR-CONTRACT-001",
    contractVersion: "0.2",
    objectType: "ExperienceInstance",
    experienceId: input.experienceId,
    correlationId: input.correlationId,
    durableStateRef: input.durableStateRef,
    currentStage: "governance_evaluation",
    status: "awaiting_governance",
    activeProviderId: input.manifest.providerId,
    activeManifestId: input.manifest.manifestId,
    intent: input.intent,
    nonSensitiveContext: exposureRes.clearedContext as ExperienceInstance["nonSensitiveContext"],
    composedSurfaces,
    nonSensitiveProgress: {
      completedSteps: [
        "intent_resolution",
        "context_resolution",
        "capability_discovery",
        "experience_composition",
      ],
      pendingSteps: ["governance_evaluation", "execution_orchestration"],
      draftPayloadRef: `draft-${input.correlationId}`,
    },
    authorizationDecisionRef: null,
    updatedAt: input.nowIso,
  });

  const evalRes = await client.evaluateGovernance({
    experience: preDecisionInstance,
    manifest: input.manifest,
    requestedCapabilityId: input.requestedCapabilityId,
    requestedAction: input.requestedAction,
    resourceScope: input.resourceScope,
    subject: input.subject,
    evaluatedStage: "governance_evaluation",
    policyFixture: input.policyFixture,
    nowIso: input.nowIso,
  });
  if (evalRes.boundaryFailClosed) {
    anyBoundaryFailClosed = true;
  }
  const decision = evalRes.decision;
  const decisionToken = evalRes.decisionToken;

  const stage5Allowed =
    decision.verdict === "allow" &&
    parityMatched &&
    !exposureRes.boundaryFailClosed &&
    !discoveryRes.boundaryFailClosed &&
    !evalRes.boundaryFailClosed;

  stageTrace.push({
    stage: "governance_evaluation",
    status: stage5Allowed ? "passed" : "blocked_fail_closed",
    summary: evalRes.boundaryFailClosed
      ? `RPAS governance boundary failed closed (${evalRes.boundaryError ?? "unavailable"}); fallbackMode=${decision.fallbackMode}.`
      : stage5Allowed
        ? `RPAS issued '${decision.verdict}' (${decision.decisionId}) scoped to '${decision.resourceScope}'.`
        : `RPAS failed closed with '${decision.verdict}' (fallbackMode=${decision.fallbackMode}).`,
  });

  // Stage 6: Execution Orchestration (independent RPAS + downstream verification)
  const execClockIso = new Date(
    nowMs + (input.policyFixture.forceExpiredDecision ? 2000 : 100)
  ).toISOString();
  const boundaryCheck = await client.verifyExecution({
    decision,
    decisionToken,
    experience: preDecisionInstance,
    capabilityId: input.requestedCapabilityId,
    requestedAction: input.requestedAction,
    nowIso: execClockIso,
  });
  if (boundaryCheck.boundaryFailClosed) {
    anyBoundaryFailClosed = true;
  }

  let executionAllowed = stage5Allowed && boundaryCheck.allowed;
  let downstreamResult: DownstreamExecutionResult | undefined;
  if (executionAllowed && client.transport.hasDownstreamBoundary) {
    downstreamResult = await client.executeDownstream({
      decision,
      decisionToken,
      experience: preDecisionInstance,
      capabilityId: input.requestedCapabilityId,
      requestedAction: input.requestedAction,
      nowIso: execClockIso,
    });
    if (downstreamResult.boundaryFailClosed) {
      anyBoundaryFailClosed = true;
    }
    if (!downstreamResult.executed) {
      executionAllowed = false;
    }
  }

  stageTrace.push({
    stage: "execution_orchestration",
    status: executionAllowed ? "passed" : "blocked_fail_closed",
    summary: executionAllowed
      ? downstreamResult
        ? `Downstream boundary verified signature & mutated state (${downstreamResult.outcomeSummary}).`
        : `Execution boundary verified (${boundaryCheck.reason}); dispatched '${input.requestedAction}'.`
      : `Execution blocked at boundary: ${downstreamResult?.outcomeSummary ?? boundaryCheck.reason}.`,
  });

  // Stage 7: Outcome Verification (completion vs. business outcome + dynamic SHA-256 digest)
  const verifiedIso = new Date(nowMs + 200).toISOString();
  const executionCorrelationId = `exec-${input.correlationId}-${nowMs}`;
  const executionCompletionStatus: OutcomeEvidence["executionCompletionStatus"] =
    executionAllowed ? "completed" : "blocked_fail_closed";
  const downstreamAchieved = downstreamResult
    ? downstreamResult.businessOutcomeAchieved
    : (input.downstreamBusinessOutcome ?? "achieved") !== "not_achieved";
  let businessOutcomeStatus: OutcomeEvidence["businessOutcomeStatus"] =
    !executionAllowed
      ? "blocked"
      : !downstreamAchieved
        ? "not_achieved"
        : "achieved";
  let boundaryChecksPassed = executionAllowed;

  let attestedArtifact: Record<string, unknown> = {
    correlationId: input.correlationId,
    executionCorrelationId,
    experienceId: input.experienceId,
    decisionId: decision.decisionId,
    executionCompletionStatus,
    businessOutcomeStatus,
    providerId: input.manifest.providerId,
    manifestId: input.manifest.manifestId,
    actorId: input.subject.subjectId,
    executedAt: execClockIso,
  };

  let evidenceDigest: string;
  if (downstreamResult?.attestedArtifact && downstreamResult?.evidenceDigest) {
    const recomputed = await computeCanonicalSha256(
      downstreamResult.attestedArtifact
    );
    if (recomputed !== downstreamResult.evidenceDigest) {
      anyBoundaryFailClosed = true;
      boundaryChecksPassed = false;
      businessOutcomeStatus = "indeterminate";
      attestedArtifact = {
        ...attestedArtifact,
        businessOutcomeStatus: "indeterminate",
        digestMismatch: true,
      };
      evidenceDigest = await computeCanonicalSha256(attestedArtifact);
    } else {
      attestedArtifact = downstreamResult.attestedArtifact;
      evidenceDigest = downstreamResult.evidenceDigest;
    }
  } else {
    evidenceDigest = await computeCanonicalSha256(attestedArtifact);
  }

  const outcomeAttestationRefs = executionAllowed
    ? [
        downstreamResult?.attestationRef ??
          (businessOutcomeStatus === "achieved"
            ? `urn:fui:attestation:verified:${input.correlationId}`
            : `urn:fui:attestation:downstream-hold:${input.correlationId}`),
      ]
    : [];

  const outcomeEvidence = validateOutcomeEvidence({
    contractId: "AXR-CONTRACT-001",
    contractVersion: "0.2",
    objectType: "OutcomeEvidence",
    evidenceId: `evid-${nowMs}`,
    correlationId: input.correlationId,
    executionCorrelationId,
    experienceId: input.experienceId,
    decisionId: decision.decisionId,
    verifiedStage: "outcome_verification",
    executionCompletionStatus,
    businessOutcomeStatus,
    boundaryChecksPassed,
    provenance: {
      providerId: input.manifest.providerId,
      manifestId: input.manifest.manifestId,
      actorId: input.subject.subjectId,
      executedAt: execClockIso,
    },
    outcomeAttestationRefs,
    summary:
      businessOutcomeStatus === "achieved"
        ? "Execution completed and verified business objective achieved."
        : businessOutcomeStatus === "not_achieved"
          ? "Execution technically completed, but downstream business outcome was NOT achieved."
          : businessOutcomeStatus === "indeterminate"
            ? "Downstream evidenceDigest verification failed; outcome marked indeterminate."
            : "Execution blocked fail-closed; accessible non-sensitive fallback active.",
    grantsFutureAuthority: false,
    verifiedAt: verifiedIso,
    evidenceDigest,
  });

  await verifyOutcomeEvidenceDigest(outcomeEvidence, attestedArtifact);

  stageTrace.push({
    stage: "outcome_verification",
    status:
      businessOutcomeStatus === "achieved" ? "passed" : "blocked_fail_closed",
    summary: `completion=${executionCompletionStatus}, businessOutcome=${businessOutcomeStatus}, digest=${evidenceDigest.slice(0, 18)}...`,
  });

  const finalExperience = validateExperienceInstance({
    ...preDecisionInstance,
    currentStage: "outcome_verification",
    status: executionAllowed ? "completed" : "fallback",
    authorizationDecisionRef: executionAllowed ? decision.decisionId : null,
    nonSensitiveProgress: {
      completedSteps: executionAllowed
        ? [
            "intent_resolution",
            "context_resolution",
            "capability_discovery",
            "experience_composition",
            "governance_evaluation",
            "execution_orchestration",
            "outcome_verification",
          ]
        : [
            "intent_resolution",
            "context_resolution",
            "capability_discovery",
            "experience_composition",
          ],
      pendingSteps: executionAllowed ? [] : ["rpas_reverification"],
      draftPayloadRef: `draft-${input.correlationId}`,
    },
    updatedAt: verifiedIso,
  });

  verifyRunCorrelation(finalExperience, decision, outcomeEvidence);

  const fallbackReason = evalRes.boundaryFailClosed
    ? evalRes.boundaryError
    : !targetCap
      ? `Missing capability '${input.requestedCapabilityId}' on '${input.manifest.providerId}'`
      : !discoveredCap
        ? `Capability '${input.requestedCapabilityId}' withheld at Stage 3`
        : downstreamResult && !downstreamResult.executed
          ? downstreamResult.outcomeSummary
          : !executionAllowed
            ? boundaryCheck.reason
            : undefined;

  const activeSlot: ActiveSurfaceSlot =
    executionAllowed && discoveredCap
      ? {
          providerId: input.manifest.providerId as SupportedProviderId,
          capabilityId: discoveredCap.capabilityId as NormalizedCapabilityId,
          componentName: discoveredCap.componentName,
          slotKind: discoveredCap.slotKind,
          fallbackActive: false,
        }
      : {
          providerId: input.manifest.providerId as SupportedProviderId,
          capabilityId: CAPABILITY_IDS.ACCESSIBLE_FALLBACK,
          componentName: fallbackCap.componentName,
          slotKind: "fallback",
          fallbackActive: true,
          fallbackReason,
        };

  return {
    stageTrace,
    manifest: input.manifest,
    experience: finalExperience,
    decision,
    decisionToken,
    downstreamResult,
    attestedArtifact,
    outcomeEvidence,
    activeSlot,
    redactedContextFields: exposureRes.redactedFields,
    withheldCapabilities: discoveryRes.withheldCapabilities,
    rpasModeLabel: client.transport.modeLabel,
    boundaryFailClosed: anyBoundaryFailClosed,
  };
}

export interface RunAxrFromPromptInput {
  rawPrompt: string;
  experienceId: string;
  correlationId: string;
  durableStateRef: string;
  manifest: ProviderManifest;
  rawContext: Record<string, unknown>;
  subject: RpasSubjectInput;
  policyFixture: RpasPolicyFixture;
  rpasClient?: RpasBoundaryClient;
  classifier?: Stage1IntentClassifier;
  classifierTimeoutMs?: number;
  visibleUiContext?: unknown;
  maxContextBytes?: number;
  nowIso: string;
}

/**
 * End-to-end probabilistic Stage 1 intake -> deterministic RPAS Stages 2-7.
 * Ambiguous, timed-out, tampered, or governance-bypass prompts fail closed
 * before capability/execution grants without silently falling back to regex matching.
 */
export async function runAxrPipelineFromPrompt(
  input: RunAxrFromPromptInput
): Promise<AxrRunSnapshot> {
  const resolved = await resolveStage1IntentWithClassifier({
    rawPrompt: input.rawPrompt,
    classifier: input.classifier,
    timeoutMs: input.classifierTimeoutMs,
    visibleUiContext: input.visibleUiContext,
    maxContextBytes: input.maxContextBytes,
  });
  const effectiveRawContext =
    resolved.visibleUiContextBytes !== undefined
      ? {
          ...input.rawContext,
          visibleUiContextBytes: resolved.visibleUiContextBytes,
        }
      : input.rawContext;
  const snapshot = await runAxrPipeline({
    experienceId: input.experienceId,
    correlationId: input.correlationId,
    durableStateRef: input.durableStateRef,
    manifest: input.manifest,
    requestedCapabilityId: resolved.candidateCapabilityId,
    requestedAction: resolved.suggestedAction,
    resourceScope: resolved.resourceScope,
    intent: resolved.intent,
    rawContext: effectiveRawContext,
    subject: input.subject,
    policyFixture: resolved.requiresClarification
      ? { mode: "deny" }
      : input.policyFixture,
    rpasClient: input.rpasClient,
    nowIso: input.nowIso,
  });

  if (resolved.requiresClarification && snapshot.stageTrace[0]) {
    snapshot.stageTrace[0] = {
      stage: "intent_resolution",
      status: "blocked_fail_closed",
      summary:
        resolved.clarificationReason ??
        "Probabilistic Stage 1 intent failed closed pending clarification.",
    };
  }
  if (resolved.classifierFailed) {
    snapshot.boundaryFailClosed = true;
    if (resolved.clarificationReason) {
      snapshot.activeSlot.fallbackReason = resolved.clarificationReason;
    }
  }
  snapshot.stage1Classifier = {
    classifierName: resolved.classifierName,
    classifierFailed: resolved.classifierFailed,
    timedOut: resolved.timedOut,
  };
  return snapshot;
}

export interface CreateHandoffInput {
  sourceSnapshot: AxrRunSnapshot;
  targetManifest: ProviderManifest;
  requestedCapabilityId: NormalizedCapabilityId;
  targetActionClass: ActionClass;
  handoffReason: ContinuityHandoff["handoffReason"];
  checkpointSequence: number;
  contextCapturedAt: string;
  contextExpiresAt: string;
  nowIso: string;
}

export function createContinuityHandoff(
  input: CreateHandoffInput
): ContinuityHandoff {
  const { sourceSnapshot, targetManifest } = input;
  const nowMs = Date.parse(input.nowIso);
  const contextExpired = Date.parse(input.contextExpiresAt) <= nowMs;
  const capabilityCompatible = targetManifest.capabilities.some(
    (c) => c.capabilityId === input.requestedCapabilityId
  );

  const priorActionClass = sourceSnapshot.experience.intent.actionClass;
  const priorRank = ACTION_CLASS_RANK[priorActionClass];
  const targetRank = ACTION_CLASS_RANK[input.targetActionClass];

  const scopeTransitionKind: ContinuityHandoff["scopeTransition"]["scopeTransitionKind"] =
    targetRank < priorRank
      ? "reduced"
      : targetRank > priorRank
        ? "escalated_requires_reauth"
        : "unchanged";

  const minimumResumeStage: ContinuityHandoff["minimumResumeStage"] =
    contextExpired
      ? "context_resolution"
      : !capabilityCompatible
        ? "capability_discovery"
        : "governance_evaluation";

  const recoveryMode: ContinuityHandoff["recoveryPolicy"]["recoveryMode"] =
    contextExpired
      ? "recollect_context_and_reverify"
      : scopeTransitionKind === "reduced"
        ? "compensate_and_reverify"
        : "resume_from_checkpoint";

  return validateContinuityHandoff({
    contractId: "AXR-CONTRACT-002",
    contractVersion: "0.1",
    objectType: "ContinuityHandoff",
    handoffId: `handoff-${sourceSnapshot.manifest.providerId}-to-${targetManifest.providerId}-${nowMs}`,
    correlationId: sourceSnapshot.experience.correlationId,
    sourceExperienceId: sourceSnapshot.experience.experienceId,
    durableStateRef: sourceSnapshot.experience.durableStateRef,
    checkpointSequence: input.checkpointSequence,
    handoffReason: input.handoffReason,
    recoveryPolicy: {
      recoveryMode,
      interruptionStage: sourceSnapshot.experience.currentStage,
    },
    contextFreshness: {
      contextCapturedAt: input.contextCapturedAt,
      contextExpiresAt: input.contextExpiresAt,
      contextState: contextExpired
        ? "expired_requires_recollection"
        : "fresh",
    },
    scopeTransition: {
      priorActionClass,
      targetActionClass: input.targetActionClass,
      scopeTransitionKind,
      reason: contextExpired
        ? "Context expired before handoff; rollback to Stage 2 recollection required."
        : scopeTransitionKind === "reduced"
          ? `Scope narrowed from '${priorActionClass}' to '${input.targetActionClass}' on resume.`
          : `Provider swap from '${sourceSnapshot.manifest.providerId}' to '${targetManifest.providerId}' without inherited RPAS permissions.`,
    },
    sourceProvider: {
      providerId: sourceSnapshot.manifest.providerId,
      providerTier: sourceSnapshot.manifest.providerTier,
      manifestId: sourceSnapshot.manifest.manifestId,
    },
    targetProvider: {
      providerId: targetManifest.providerId,
      providerTier: targetManifest.providerTier,
      manifestId: targetManifest.manifestId,
    },
    capabilityCompatibilityVerified: capabilityCompatible,
    preservedIntent: {
      intentId: sourceSnapshot.experience.intent.intentId,
      goal: sourceSnapshot.experience.intent.goal,
      actionClass: input.targetActionClass,
      interpretationMode: sourceSnapshot.experience.intent.interpretationMode,
    },
    nonSensitiveProgress: {
      lastCompletedStage: contextExpired
        ? "intent_resolution"
        : "experience_composition",
      completedSteps: contextExpired
        ? ["capture_intent"]
        : ["capture_intent", "gather_locale_context"],
      pendingSteps: contextExpired
        ? ["context_resolution", "governance_evaluation"]
        : ["governance_evaluation"],
      nonSensitiveDraftState: {
        ...sourceSnapshot.experience.nonSensitiveContext,
      },
    },
    inheritedPermissionsAllowed: false,
    reverificationRequired: true,
    minimumResumeStage,
    fallbackOnUnverifiedResume: "accessible_non_sensitive_fallback",
    createdAt: input.nowIso,
    expiresAt: new Date(nowMs + 15 * 60 * 1000).toISOString(),
  });
}

export interface ResumeFromHandoffInput {
  handoff: ContinuityHandoff;
  targetManifest: ProviderManifest;
  requestedCapabilityId: NormalizedCapabilityId;
  requestedAction: string;
  resourceScope: string;
  subject: RpasSubjectInput;
  policyFixture: RpasPolicyFixture;
  recollectedContext?: Record<string, unknown>;
  downstreamBusinessOutcome?: "achieved" | "not_achieved";
  rpasClient?: RpasBoundaryClient;
  nowIso: string;
}

export async function resumeFromContinuityHandoff(
  input: ResumeFromHandoffInput
): Promise<AxrRunSnapshot> {
  const handoff = validateContinuityHandoff(input.handoff);

  // If context expired and fresh context has not been recollected, fail closed at Stage 2.
  if (
    handoff.contextFreshness.contextState === "expired_requires_recollection" &&
    !input.recollectedContext
  ) {
    return runAxrPipeline({
      experienceId: `${handoff.sourceExperienceId}-resumed`,
      correlationId: handoff.correlationId,
      durableStateRef: handoff.durableStateRef,
      manifest: input.targetManifest,
      requestedCapabilityId: input.requestedCapabilityId,
      requestedAction: input.requestedAction,
      resourceScope: input.resourceScope,
      intent: handoff.preservedIntent,
      rawContext: handoff.nonSensitiveProgress.nonSensitiveDraftState,
      subject: input.subject,
      policyFixture: { mode: "indeterminate_outage" },
      rpasClient: input.rpasClient,
      nowIso: input.nowIso,
    });
  }

  return runAxrPipeline({
    experienceId: `${handoff.sourceExperienceId}-resumed`,
    correlationId: handoff.correlationId,
    durableStateRef: handoff.durableStateRef,
    manifest: input.targetManifest,
    requestedCapabilityId: input.requestedCapabilityId,
    requestedAction: input.requestedAction,
    resourceScope: input.resourceScope,
    intent: handoff.preservedIntent,
    rawContext:
      input.recollectedContext ??
      handoff.nonSensitiveProgress.nonSensitiveDraftState,
    subject: input.subject,
    policyFixture: input.policyFixture,
    downstreamBusinessOutcome: input.downstreamBusinessOutcome,
    rpasClient: input.rpasClient,
    nowIso: input.nowIso,
  });
}
