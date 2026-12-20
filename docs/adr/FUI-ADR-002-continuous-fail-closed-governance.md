# FUI-ADR-002: Fail-Closed Governance and Authorization Boundary

- **Status:** Accepted
- **Date:** 2026-12-20
- **Accepted Date:** 2026-12-20
- **Supersedes:** None
- **Ratification Evidence:** [v0.3 Release Handoff](../releases/v0.3-ratified-architecture.md) (`AXR-POC-001` Gates 1–3)
- **Related:** [FUI-ADR-001](FUI-ADR-001-axr-runtime-layering.md), [FUI-ADR-001 Review](reviews/FUI-ADR-001-architectural-review.md), [AXR-CONTRACT-001](../contracts/AXR-CONTRACT-001.md), [AXR-CONTRACT-002](../contracts/AXR-CONTRACT-002.md)

## Context

In dynamic, runtime-composed interfaces, **unbounded experience ≠ unbounded authority**. AXR determines how an experience is composed, while **RPAS** governs what is permitted. Traditional UI often conflates authentication gates at route entry—or visual suppression such as disabling buttons—with real security enforcement. When AXR interprets probabilistic user intent, exposes context, discovers capabilities, swaps component providers, or resumes interrupted workflows, a single Stage 5 gate or client-side control check creates critical privilege-escalation and data-disclosure risks.

## Decision

FUI mandates **continuous, fail-closed RPAS governance** enforced **throughout all seven AXR stages** (not exclusively at Stage 5) and independently verified at **data and execution boundaries**.

### Normative Rules

1. **Continuous Pipeline Governance (Stages 1–7):**
   Authorization and exposure checks MUST apply across the entire pipeline:
   - **Stage 1 (`Intent Resolution`):** Separate probabilistic AI/NLP intent interpretation from deterministic controls; probabilistic intent interpretations MUST NOT confer implicit permissions.
   - **Stage 2 (`Context Resolution`):** Enforce RPAS exposure checks before retrieving or attaching context attributes (`dataClassification`, `permittedInformationExposure`) to prevent unauthorized context disclosure.
   - **Stage 3 (`Capability Discovery`):** Filter candidate provider capabilities through RPAS visibility rules so unauthorized capabilities and metadata are not disclosed during discovery.
   - **Stage 4 (`Experience Composition`):** Emit an unprivileged composition plan (`ExperienceInstance`) using capability-compatible providers; composed components MUST NOT acquire, infer, delegate, or exercise authority.
   - **Stage 5 (`Governance Evaluation`):** Obtain an explicit, deterministic, stage-scoped, time-bounded `AuthorizationDecision` from RPAS.
   - **Stage 6 (`Execution Orchestration`):** Enforce RPAS `AuthorizationDecision` verification at backend **data and execution boundaries** with mandatory execution correlation identifiers—never relying on UI state or disabled buttons.
   - **Stage 7 (`Outcome Verification`):** Record immutable `OutcomeEvidence` distinguishing **execution completion** from **verified business outcomes**, including provenance and attestation references.

2. **Fail-Closed Default Into an Accessible, Non-Sensitive Fallback:**
   Failure to establish authorization at any stage or boundary (missing, expired, malformed, mismatched, or indeterminate RPAS decision) MUST:
   - Prevent protected information disclosure and block consequential execution.
   - Transition cleanly to a deterministic, accessible, non-sensitive fallback component (`WCAG`-compliant, keyboard-navigable, screen-reader announced) with zero leaked policy secrets.

3. **Strict Object Isolation & Non-Inherited Continuity:**
   - Static provider requirements (`ProviderManifest`), runtime state (`ExperienceInstance`), RPAS permissions (`AuthorizationDecision`), and verification records (`OutcomeEvidence`) MUST remain separated per [AXR-CONTRACT-001](../contracts/AXR-CONTRACT-001.md).
   - Workflow interruptions, recoveries, and cross-provider replacements MUST follow [AXR-CONTRACT-002](../contracts/AXR-CONTRACT-002.md), preserving durable non-sensitive state without inheriting prior RPAS permissions.

## Stage-by-Stage RPAS Enforcement Summary

| Stage | Primary Risk Prevented | Fail-Closed Outcome |
| :--- | :--- | :--- |
| `intent_resolution` | Probabilistic intent treated as implicit authority | Downgrade to deterministic clarification or non-sensitive fallback |
| `context_resolution` | Unauthorized context attribute disclosure | Redact or block sensitive attributes; retain safe context only |
| `capability_discovery` | Discovery of restricted capabilities or sensitive metadata | Omit restricted capabilities; expose public/fallback slots only |
| `experience_composition` | Component acquiring/delegating unverified authority | Reject invalid composition plan; render deterministic fallback |
| `governance_evaluation` | Stale, missing, or indeterminate RPAS decision | Emit `deny` / `fail_closed_fallback`; block disclosure |
| `execution_orchestration` | Execution bypass or missing correlation/scope verification | Reject at data/execution boundary; apply failure recovery path |
| `outcome_verification` | Equating technical execution completion with business objective | Record distinct `executionCompletionStatus` & `businessOutcomeStatus` |

## Consequences

### Positive
- Eliminates Stage 2 context leaks, Stage 3 capability enumeration leaks, and UI-only button-disabling illusions.
- Enforces strict separation between probabilistic intent interpretation and deterministic RPAS controls.
- Guarantees accessible, non-sensitive degradation when authorization cannot be proven.

### Negative / Trade-Offs
- Requires low-latency RPAS policy evaluation hooks across Stages 2, 3, 5, and 6.
- Requires explicit provider fallback declarations and dual execution/business verification in Stage 7.
