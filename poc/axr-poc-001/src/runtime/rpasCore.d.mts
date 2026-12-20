import type {
  AXRStage,
  AuthorizationDecision,
  ExperienceInstance,
  ProviderManifest,
} from "../generated/contracts";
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

export declare function evaluateRpasExposureForContext(
  subject: RpasSubjectInput,
  capability: ProviderManifest["capabilities"][number],
  rawContext: Record<string, unknown>
): { clearedContext: Record<string, unknown>; redactedFields: string[] };

export declare function filterCapabilitiesByRpas(
  manifest: ProviderManifest,
  subject: RpasSubjectInput,
  policyFixture: RpasPolicyFixture
): {
  discoveredCapabilities: Array<ProviderManifest["capabilities"][number]>;
  withheldCapabilities: string[];
};

export declare function buildRpasAuthorizationDecision(
  input: RpasEvaluationInput
): AuthorizationDecision;

export declare function verifyExecutionBoundary(params: {
  decision: AuthorizationDecision | null;
  experience: ExperienceInstance;
  capabilityId: NormalizedCapabilityId;
  requestedAction: string;
  nowIso: string;
}): { allowed: boolean; reason: string };
