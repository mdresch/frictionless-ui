# AXR-CONTRACT-001 (v0.2): Component Provider Contract & Four-Object Isolation

- **Contract ID:** `AXR-CONTRACT-001`
- **Version:** `0.2` (incorporates the 6-part Component Provider Contract defined in `v0.1` with strict four-object isolation)
- **Status:** Specification
- **Governing ADRs:** [FUI-ADR-001](../adr/FUI-ADR-001-axr-runtime-layering.md), [FUI-ADR-001 Review](../adr/reviews/FUI-ADR-001-architectural-review.md), [FUI-ADR-002](../adr/FUI-ADR-002-continuous-fail-closed-governance.md)

## Purpose

`AXR-CONTRACT-001` serves two coupled architectural goals:
1. Define the **six technical facets** required of every **AXR Component Provider** (`Radix`, `MUI`, `Fluent UI`, etc.) so compatibility is capability-based rather than assumed.
2. Separate **static component capabilities**, **active workflow state**, **trusted RPAS permissions**, and **verification records** into four strictly isolated objects so runtime composition or provider replacement never creates implicit authority.

```mermaid
flowchart LR
    PM["ProviderManifest (6-Facet Static Capabilities)"] -->|Stage 3 Compatibility + RPAS Filter| EI["ExperienceInstance (Unprivileged Workflow State)"]
    EI -->|Evaluated by RPAS| AD["AuthorizationDecision (Trusted RPAS Permissions)"]
    AD -->|Enforced at Stage 6 Boundary| OE["OutcomeEvidence (Execution & Business Verification)"]
```

---

## Six Component Provider Contract Facets (in `ProviderManifest`)

Per the [FUI-ADR-001 Architectural Review](../adr/reviews/FUI-ADR-001-architectural-review.md), every provider capability declared in `ProviderManifest` specifies six static facets (with **zero** embedded runtime state or granted authority):

1. **Capability Identity (`capabilityIdentity`):**
   - Provider identifier (`providerId`), component identifier (`componentId` / `capabilityId`), contract version (`contractVersion`), and supported interaction capabilities (`supportedInteractionCapabilities`).
2. **Context Requirements (`contextRequirements`):**
   - Required context attributes (`requiredContextAttributes`), `dataClassification` (`public` | `internal` | `confidential` | `restricted`), and `permittedInformationExposure` (`none` | `summary_only` | `redacted` | `full_authorized`) evaluated before Stage 2/3 exposure.
3. **Authorization Requirements (`authorizationRequirements`):**
   - Declared `requiredPermissions`, `actionScope`, and `approvalRequirements` (`none` | `single_approver` | `dual_control` | `step_up_mfa`). Declaring requirements is static metadata for RPAS evaluation—it NEVER grants authority.
4. **Rendering Requirements (`renderingRequirements`):**
   - `accessibilitySemantics` (WCAG level, keyboard navigability, screen-reader announcement), `supportedInteractionModes` (`pointer`, `keyboard`, `touch`, `voice`, `assistive_tech`), `responsiveBehavior`, and `deterministicFallbackComponent`.
5. **Execution Boundaries (`executionBoundaries`):**
   - `permittedActions`, `sideEffectClassification` (`read_only` | `idempotent_write` | `state_mutating` | `irreversible`), `requiresExecutionCorrelationId` (`true`), and `failureAndRecoveryBehavior`.
6. **Evidence Requirements (`evidenceRequirements`):**
   - Boolean requirements for `provenanceRequired`, `executionRecordRequired`, `verificationStatusRequired`, and `outcomeAttestationRefRequired`.

---

## The Four Contract Objects (`v0.2`)

### 1. `ProviderManifest` (Static Component Capabilities)
- **Schema:** [provider-manifest.schema.json](../../schemas/axr-contract-001/provider-manifest.schema.json)
- **Invariants:**
  - `containsRuntimeState` MUST be `false`.
  - `containsAuthority` MUST be `false`.
  - MUST include at least one accessible, keyboard-navigable fallback capability matching `supportedFallbackSlot`.
  - Declares authorization and context *requirements* only; never holds grants, user context, or session state.
  - **Shared Normalized Capability-ID Parity:** Providers share a normalized capability catalog (`capabilityId`, such as `cap.intent.input.dialog`, `cap.governance.exception-review`, `cap.audit.trail`, and `cap.fallback.accessible`). When a selected provider lacks a requested capability slot, AXR MUST fail closed to the provider's accessible fallback (`supportedFallbackSlot`) rather than substituting an unverified action.

### 2. `ExperienceInstance` (Active Workflow State)
- **Schema:** [experience-instance.schema.json](../../schemas/axr-contract-001/experience-instance.schema.json)
- **Invariants:**
  - `intent.interpretationMode` MUST distinguish `"probabilistic"` (AI/NLP inferred) from `"deterministic"` (explicit structured input); probabilistic interpretations NEVER create implicit permissions.
  - MAY hold an opaque `authorizationDecisionRef` string (or `null`) for correlation, but MUST NOT embed `AuthorizationDecision` objects, roles, or granted permissions.
  - `nonSensitiveContext` MUST NOT store restricted permission/token/role/scope keys at any nesting depth (enforced recursively by `#/$defs/nonSensitiveObject`) and reflects only RPAS-cleared exposure.

### 3. `AuthorizationDecision` (Trusted RPAS Permissions)
- **Schema:** [authorization-decision.schema.json](../../schemas/axr-contract-001/authorization-decision.schema.json)
- **Invariants:**
  - Issued by `RPAS` (`governanceAuthority: "RPAS"`) for a specific stage (`evaluatedStage`), subject, `resourceScope`, and expiry window (`issuedAt` → `expiresAt`).
  - `verdict` MUST be `allow`, `deny`, or `fail_closed_fallback`.
  - Whenever `verdict` is `deny` or `fail_closed_fallback`, `grantedCapabilities` MUST be `[]` and `fallbackMode` MUST be `accessible_non_sensitive_fallback`.
  - `transferableAcrossProviders` MUST be `false` (`AXR-CONTRACT-002`).

### 4. `OutcomeEvidence` (Execution & Business Verification Records)
- **Schema:** [outcome-evidence.schema.json](../../schemas/axr-contract-001/outcome-evidence.schema.json)
- **Invariants:**
  - `verifiedStage` MUST be `outcome_verification`.
  - Separates `executionCompletionStatus` (`completed` | `failed` | `blocked_fail_closed` | `not_executed`) from `businessOutcomeStatus` (`achieved` | `partially_achieved` | `not_achieved` | `indeterminate` | `blocked`) so technical execution completion is never conflated with achieving the user's objective.
  - Includes `executionCorrelationId`, `provenance`, and `outcomeAttestationRefs`.
  - `grantsFutureAuthority` MUST be `false`.
