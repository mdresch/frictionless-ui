import { describe, expect, it } from "vitest";
import { CAPABILITY_IDS } from "../catalog/capabilityCatalog";
import { getValidatedManifests } from "../catalog/providerManifests";
import {
  ContractValidationError,
  parseContractJson,
  validateAuthorizationDecision,
  validateContinuityHandoff,
  validateExperienceInstance,
  validateOutcomeEvidence,
  validateProviderManifest,
  verifyRunCorrelation,
} from "../contracts/validators";
import { verifyExecutionBoundary } from "../runtime/rpasEngine";
import { executeScenario } from "../scenarios/demoScenarios";

const RAW_EXAMPLES = import.meta.glob("../../../../examples/**/*.json", {
  eager: true,
  query: "?raw",
  import: "default",
}) as Record<string, string>;

describe("AXR-POC-001 Runtime, RPAS Governance, and Continuity", () => {
  it("validates all three provider manifests against AXR-CONTRACT-001 v0.2", () => {
    const manifests = getValidatedManifests();
    expect(manifests["radix-ui"].providerTier).toBe("unstyled_primitive");
    expect(manifests.mui.providerTier).toBe("enterprise_system");
    expect(manifests["fluent-ui"].providerTier).toBe("enterprise_system");
    for (const manifest of Object.values(manifests)) {
      expect(manifest.containsAuthority).toBe(false);
      expect(manifest.containsRuntimeState).toBe(false);
      expect(manifest.supportedFallbackSlot).toBe(
        CAPABILITY_IDS.ACCESSIBLE_FALLBACK
      );
    }
  });

  it("rejects shadow authority keys via Ajv runtime validation", async () => {
    const res = await executeScenario("radix-to-fluent-allow");
    for (const key of ["authzShadow", "tokenRef", "entitlements"]) {
      const badExp = structuredClone(res.activeSnapshot.experience);
      badExp.nonSensitiveContext[key] = "shadow-value";
      expect(() => validateExperienceInstance(badExp)).toThrow(
        ContractValidationError
      );

      const badHandoff = structuredClone(res.handoff!);
      badHandoff.nonSensitiveProgress.nonSensitiveDraftState[key] =
        "shadow-value";
      expect(() => validateContinuityHandoff(badHandoff)).toThrow(
        ContractValidationError
      );
    }
  });

  it("completes radix-ui -> fluent-ui swap with fresh RPAS authorization", async () => {
    const res = await executeScenario("radix-to-fluent-allow");
    expect(res.sourceSnapshot?.activeSlot.providerId).toBe("radix-ui");
    expect(res.handoff?.inheritedPermissionsAllowed).toBe(false);
    expect(res.handoff?.reverificationRequired).toBe(true);
    expect(res.activeSnapshot.activeSlot.providerId).toBe("fluent-ui");
    expect(res.activeSnapshot.activeSlot.fallbackActive).toBe(false);
    expect(res.activeSnapshot.decision.verdict).toBe("allow");
    expect(res.activeSnapshot.outcomeEvidence.executionCompletionStatus).toBe(
      "completed"
    );
    expect(res.activeSnapshot.outcomeEvidence.businessOutcomeStatus).toBe(
      "achieved"
    );
  });

  it("never promotes high probabilistic confidence to authority when RPAS denies", async () => {
    const res = await executeScenario("rpas-deny-low-assurance");
    expect(res.activeSnapshot.experience.intent.interpretationMode).toBe(
      "probabilistic"
    );
    expect(res.activeSnapshot.decision.verdict).toBe("deny");
    expect(res.activeSnapshot.decision.grantedCapabilities).toEqual([]);
    expect(res.activeSnapshot.activeSlot.fallbackActive).toBe(true);
    expect(res.activeSnapshot.activeSlot.capabilityId).toBe(
      CAPABILITY_IDS.ACCESSIBLE_FALLBACK
    );
    expect(res.activeSnapshot.outcomeEvidence.executionCompletionStatus).toBe(
      "blocked_fail_closed"
    );
  });

  it("rolls expired context back to Stage 2 and blocks until recollected", async () => {
    const blocked = await executeScenario("expired-context-rollback", {
      recollectedExpiredContext: false,
    });
    expect(blocked.handoff?.contextFreshness.contextState).toBe(
      "expired_requires_recollection"
    );
    expect(blocked.handoff?.minimumResumeStage).toBe("context_resolution");
    expect(blocked.handoff?.recoveryPolicy.recoveryMode).toBe(
      "recollect_context_and_reverify"
    );
    expect(blocked.activeSnapshot.activeSlot.fallbackActive).toBe(true);

    const recovered = await executeScenario("expired-context-rollback", {
      recollectedExpiredContext: true,
    });
    expect(recovered.activeSnapshot.activeSlot.fallbackActive).toBe(false);
    expect(recovered.activeSnapshot.decision.verdict).toBe("allow");
  });

  it("supports scope reduction (approve -> read) without inherited permissions", async () => {
    const res = await executeScenario("scope-reduction-approve-to-read");
    expect(res.handoff?.scopeTransition.scopeTransitionKind).toBe("reduced");
    expect(res.handoff?.scopeTransition.priorActionClass).toBe("approve");
    expect(res.handoff?.scopeTransition.targetActionClass).toBe("read");
    expect(res.handoff?.preservedIntent.actionClass).toBe("read");
    expect(res.activeSnapshot.experience.intent.actionClass).toBe("read");
    expect(res.activeSnapshot.activeSlot.fallbackActive).toBe(false);
  });

  it("fails closed to accessible fallback when provider lacks normalized capability slot", async () => {
    const res = await executeScenario("missing-slot-mui-fallback");
    expect(res.activeSnapshot.activeSlot.providerId).toBe("mui");
    expect(res.activeSnapshot.activeSlot.fallbackActive).toBe(true);
    expect(res.activeSnapshot.activeSlot.capabilityId).toBe(
      CAPABILITY_IDS.ACCESSIBLE_FALLBACK
    );
    expect(res.activeSnapshot.decision.verdict).toBe("fail_closed_fallback");
  });

  it("distinguishes completed execution from unachieved business outcome", async () => {
    const res = await executeScenario("completed-business-not-achieved");
    expect(res.activeSnapshot.outcomeEvidence.executionCompletionStatus).toBe(
      "completed"
    );
    expect(res.activeSnapshot.outcomeEvidence.businessOutcomeStatus).toBe(
      "not_achieved"
    );
  });

  it("rejects expired or scope-mismatched decisions at Stage 6 execution boundary", async () => {
    const res = await executeScenario("radix-to-fluent-allow");
    const expiredCheck = verifyExecutionBoundary({
      decision: res.activeSnapshot.decision,
      experience: res.activeSnapshot.experience,
      capabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
      requestedAction: "approve_invoice_variance",
      nowIso: "2026-12-20T19:00:00Z",
    });
    expect(expiredCheck.allowed).toBe(false);

    const actionMismatch = verifyExecutionBoundary({
      decision: res.activeSnapshot.decision,
      experience: res.activeSnapshot.experience,
      capabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
      requestedAction: "delete_all_invoices",
      nowIso: "2026-12-20T18:01:06Z",
    });
    expect(actionMismatch.allowed).toBe(false);
  });

  it("matches validate_repo.py parity across all valid and invalid repository fixtures", () => {
    const entries = Object.entries(RAW_EXAMPLES);
    expect(entries.length).toBeGreaterThanOrEqual(21);

    const dispatchValidate = (obj: Record<string, unknown>) => {
      switch (obj.objectType) {
        case "ProviderManifest":
          return validateProviderManifest(obj);
        case "ExperienceInstance":
          return validateExperienceInstance(obj);
        case "AuthorizationDecision":
          return validateAuthorizationDecision(obj);
        case "OutcomeEvidence":
          return validateOutcomeEvidence(obj);
        case "ContinuityHandoff":
          return validateContinuityHandoff(obj);
        default:
          throw new Error(`Unknown objectType: ${String(obj.objectType)}`);
      }
    };

    let validCount = 0;
    let invalidCount = 0;

    for (const [fixturePath, rawJson] of entries) {
      const fileName = fixturePath.split("/").pop() ?? fixturePath;
      const parsed = parseContractJson(rawJson) as Record<string, unknown>;
      if (fileName.startsWith("valid-")) {
        validCount += 1;
        expect(() => dispatchValidate(parsed)).not.toThrow();
      } else if (fileName.startsWith("invalid-")) {
        invalidCount += 1;
        expect(() => dispatchValidate(parsed)).toThrow(ContractValidationError);
      } else {
        throw new Error(`Unexpected fixture naming: ${fixturePath}`);
      }
    }

    expect(validCount).toBe(11);
    expect(invalidCount).toBe(10);
  });

  it("rejects duplicate JSON keys at runtime and verifies run correlation", async () => {
    expect(() =>
      parseContractJson('{"verdict":"deny","verdict":"allow"}')
    ).toThrow(ContractValidationError);
    expect(() =>
      parseContractJson('{"nested":{"ab":1,"a\\u0062":2}}')
    ).toThrow(ContractValidationError);

    const res = await executeScenario("radix-to-fluent-allow");
    expect(() =>
      verifyRunCorrelation(
        res.activeSnapshot.experience,
        res.activeSnapshot.decision,
        res.activeSnapshot.outcomeEvidence
      )
    ).not.toThrow();

    const tamperedEvidence = structuredClone(
      res.activeSnapshot.outcomeEvidence
    );
    tamperedEvidence.decisionId = "authz-forged-id";
    expect(() =>
      verifyRunCorrelation(
        res.activeSnapshot.experience,
        res.activeSnapshot.decision,
        tamperedEvidence
      )
    ).toThrow(/OutcomeEvidence decisionId mismatch/);

    const mismatchedDecisionCorr = structuredClone(res.activeSnapshot.decision);
    mismatchedDecisionCorr.correlationId = "corr-other";
    expect(() =>
      verifyRunCorrelation(
        res.activeSnapshot.experience,
        mismatchedDecisionCorr,
        res.activeSnapshot.outcomeEvidence
      )
    ).toThrow(/AuthorizationDecision correlationId mismatch/);

    const mismatchedDecisionExp = structuredClone(res.activeSnapshot.decision);
    mismatchedDecisionExp.experienceId = "exp-other";
    expect(() =>
      verifyRunCorrelation(
        res.activeSnapshot.experience,
        mismatchedDecisionExp,
        res.activeSnapshot.outcomeEvidence
      )
    ).toThrow(/AuthorizationDecision experienceId mismatch/);

    const mismatchedEvidenceCorr = structuredClone(
      res.activeSnapshot.outcomeEvidence
    );
    mismatchedEvidenceCorr.correlationId = "corr-other";
    expect(() =>
      verifyRunCorrelation(
        res.activeSnapshot.experience,
        res.activeSnapshot.decision,
        mismatchedEvidenceCorr
      )
    ).toThrow(/OutcomeEvidence correlationId mismatch/);

    const mismatchedEvidenceExp = structuredClone(
      res.activeSnapshot.outcomeEvidence
    );
    mismatchedEvidenceExp.experienceId = "exp-other";
    expect(() =>
      verifyRunCorrelation(
        res.activeSnapshot.experience,
        res.activeSnapshot.decision,
        mismatchedEvidenceExp
      )
    ).toThrow(/OutcomeEvidence experienceId mismatch/);
  });
});
