import type {
  AXRStage,
  AuthorizationDecision,
  ExperienceInstance,
  ProviderManifest,
} from "../generated/contracts";
import { validateAuthorizationDecision } from "../contracts/validators";
import type { NormalizedCapabilityId } from "../catalog/capabilityCatalog";

export interface RpasSubjectInput {
  subjectId: string;
  subjectType: "human" | "service" | "delegated_agent";
  assuranceLevel: "low" | "medium" | "high";
}

export interface RpasPolicyFixture {
  mode: "allow" | "deny" | "indeterminate_outage";
  forceExpiredDecision?: boolean;
}

export interface RpasEvaluationInput {
  experience: ExperienceInstance;
  manifest: ProviderManifest;
  requestedCapabilityId: NormalizedCapabilityId;
  requestedAction: string;
  resourceScope: string;
  subject: RpasSubjectInput;
  evaluatedStage: AXRStage;
  policyFixture: RpasPolicyFixture;
  nowIso: string;
}

/**
 * RPAS: Trusted deterministic governance layer.
 * Separate from AXR experience composition; neither may override the other.
 */
export function evaluateRpasExposureForContext(
  subject: RpasSubjectInput,
  capability: ProviderManifest["capabilities"][number],
  rawContext: Record<string, unknown>
): { clearedContext: Record<string, unknown>; redactedFields: string[] } {
  const exposure = capability.contextRequirements.permittedInformationExposure;
  const redactedFields: string[] = [];
  const clearedContext: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(rawContext)) {
    if (exposure === "none") {
      redactedFields.push(key);
      continue;
    }
    if (
      exposure === "summary_only" &&
      key === "tenantId" &&
      subject.assuranceLevel === "low"
    ) {
      redactedFields.push(key);
      continue;
    }
    clearedContext[key] = value;
  }

  return { clearedContext, redactedFields };
}

export function filterCapabilitiesByRpas(
  manifest: ProviderManifest,
  subject: RpasSubjectInput,
  policyFixture: RpasPolicyFixture
): {
  discoveredCapabilities: Array<ProviderManifest["capabilities"][number]>;
  withheldCapabilities: string[];
} {
  const discoveredCapabilities: Array<ProviderManifest["capabilities"][number]> =
    [];
  const withheldCapabilities: string[] = [];

  for (const cap of manifest.capabilities) {
    if (cap.slotKind === "fallback") {
      discoveredCapabilities.push(cap);
      continue;
    }
    if (policyFixture.mode === "indeterminate_outage") {
      withheldCapabilities.push(cap.capabilityId);
      continue;
    }
    const requiresStepUp =
      cap.authorizationRequirements.approvalRequirements === "step_up_mfa";
    if (requiresStepUp && subject.assuranceLevel !== "high") {
      withheldCapabilities.push(cap.capabilityId);
      continue;
    }
    discoveredCapabilities.push(cap);
  }

  return { discoveredCapabilities, withheldCapabilities };
}

export function evaluateRpasGovernance(
  input: RpasEvaluationInput
): AuthorizationDecision {
  const issuedMs = Date.parse(input.nowIso);
  const expiresMs = input.policyFixture.forceExpiredDecision
    ? issuedMs + 1000 // valid structurally at issuance, expired relative to execution clock
    : issuedMs + 5 * 60 * 1000;
  const issuedAt = new Date(issuedMs).toISOString();
  const expiresAt = new Date(expiresMs).toISOString();

  const decisionId = `authz-${input.evaluatedStage}-${issuedMs}`;
  const capability = input.manifest.capabilities.find(
    (c) => c.capabilityId === input.requestedCapabilityId
  );

  // Missing capability slot on provider fails closed per parity contract.
  if (!capability) {
    return validateAuthorizationDecision({
      contractId: "AXR-CONTRACT-001",
      contractVersion: "0.2",
      objectType: "AuthorizationDecision",
      governanceAuthority: "RPAS",
      decisionId,
      correlationId: input.experience.correlationId,
      experienceId: input.experience.experienceId,
      evaluatedStage: input.evaluatedStage,
      subject: input.subject,
      resourceScope: input.resourceScope,
      requestedAction: input.requestedAction,
      verdict: "fail_closed_fallback",
      grantedCapabilities: [],
      fallbackMode: "accessible_non_sensitive_fallback",
      enforcedAtBoundary: ["axr_stage", "data_boundary", "execution_boundary"],
      policyVersion: "policy-finance-2026.12",
      issuedAt,
      expiresAt,
      issuer: "rpas-governance-prod",
      transferableAcrossProviders: false,
    });
  }

  const requiresHighAssurance =
    capability.authorizationRequirements.approvalRequirements === "step_up_mfa" ||
    input.experience.intent.actionClass === "approve" ||
    input.experience.intent.actionClass === "admin";

  const canAllow =
    input.policyFixture.mode === "allow" &&
    (!requiresHighAssurance || input.subject.assuranceLevel === "high");

  const verdict: AuthorizationDecision["verdict"] =
    input.policyFixture.mode === "indeterminate_outage"
      ? "fail_closed_fallback"
      : canAllow
        ? "allow"
        : "deny";

  return validateAuthorizationDecision({
    contractId: "AXR-CONTRACT-001",
    contractVersion: "0.2",
    objectType: "AuthorizationDecision",
    governanceAuthority: "RPAS",
    decisionId,
    correlationId: input.experience.correlationId,
    experienceId: input.experience.experienceId,
    evaluatedStage: input.evaluatedStage,
    subject: input.subject,
    resourceScope: input.resourceScope,
    requestedAction: input.requestedAction,
    verdict,
    grantedCapabilities:
      verdict === "allow" ? [input.requestedCapabilityId] : [],
    fallbackMode:
      verdict === "allow" ? "none" : "accessible_non_sensitive_fallback",
    enforcedAtBoundary: ["axr_stage", "data_boundary", "execution_boundary"],
    policyVersion: "policy-finance-2026.12",
    issuedAt,
    expiresAt,
    issuer: "rpas-governance-prod",
    transferableAcrossProviders: false,
  });
}

/**
 * Stage 6 Execution Boundary Guard:
 * Independently verifies RPAS AuthorizationDecision—never trusts UI state or
 * ExperienceInstance fields alone.
 */
export function verifyExecutionBoundary(params: {
  decision: AuthorizationDecision | null;
  experience: ExperienceInstance;
  capabilityId: NormalizedCapabilityId;
  requestedAction: string;
  nowIso: string;
}): { allowed: boolean; reason: string } {
  const { decision, experience, capabilityId, requestedAction, nowIso } = params;

  if (!decision) {
    return {
      allowed: false,
      reason: "Missing RPAS AuthorizationDecision at execution boundary",
    };
  }
  if (decision.experienceId !== experience.experienceId) {
    return {
      allowed: false,
      reason: "AuthorizationDecision experienceId mismatch",
    };
  }
  if (decision.verdict !== "allow") {
    return {
      allowed: false,
      reason: `RPAS verdict '${decision.verdict}' blocks consequential execution`,
    };
  }
  if (!decision.grantedCapabilities.includes(capabilityId)) {
    return {
      allowed: false,
      reason: `Capability '${capabilityId}' not granted in AuthorizationDecision`,
    };
  }
  if (decision.requestedAction !== requestedAction) {
    return {
      allowed: false,
      reason: `Requested action '${requestedAction}' outside decision scope '${decision.requestedAction}'`,
    };
  }
  if (Date.parse(nowIso) >= Date.parse(decision.expiresAt)) {
    return {
      allowed: false,
      reason: "AuthorizationDecision expired prior to execution boundary check",
    };
  }

  return { allowed: true, reason: "RPAS execution boundary check passed" };
}
