# AXR-CONTRACT-002 (v0.1): Experience State and Continuity

- **Contract ID:** `AXR-CONTRACT-002`
- **Version:** `0.1`
- **Status:** Specification
- **Governing ADRs:** [FUI-ADR-001](../adr/FUI-ADR-001-axr-runtime-layering.md), [FUI-ADR-001 Review](../adr/reviews/FUI-ADR-001-architectural-review.md), [FUI-ADR-002](../adr/FUI-ADR-002-continuous-fail-closed-governance.md)
- **Related Contracts:** [AXR-CONTRACT-001 (v0.2)](AXR-CONTRACT-001.md)

## Purpose

`AXR-CONTRACT-002` governs **durable experience state, interruption, recovery, scope reduction, and resumption** across workflows—including component replacement or provider swaps (such as transitioning between `Radix`, `MUI`, and `Fluent UI`) and execution failures—**without ever inheriting previously granted RPAS permissions**.

```mermaid
sequenceDiagram
    participant Src as Source Provider (Radix)
    participant AXR as AXR Durable State
    participant RPAS as RPAS Governance Layer
    participant Dst as Target Provider (Fluent UI)

    Src->>AXR: Interruption / Failure / Provider Swap
    AXR->>AXR: Persist Durable Non-Sensitive Checkpoint (Strip RPAS Grants)
    AXR->>Dst: Emit ContinuityHandoff (Intent + Freshness + Scope Transition)
    Dst->>RPAS: Request Fresh AuthorizationDecision
    alt Context Expired
        AXR->>Dst: Roll back to Stage 2 (context_resolution) before governance
    else RPAS Verification Succeeds
        RPAS-->>Dst: AuthorizationDecision (allow within target scope)
        Dst->>Dst: Resume & Disclose Authorized Surface
    else Verification Fails or Indeterminate
        RPAS-->>AXR: AuthorizationDecision (fail_closed_fallback)
        AXR-->>Dst: Render Deterministic Accessible Fallback
    end
```

---

## Contract Object: `ContinuityHandoff`

- **Schema:** [continuity-handoff.schema.json](../../schemas/axr-contract-002/continuity-handoff.schema.json)

### Durable State, Freshness & Scope Transition Fields
- `handoffReason`: `provider_swap` | `session_interruption` | `device_handoff` | `exception_escalation` | `execution_failure_recovery` | `scope_reduction`.
- `durableStateRef` & `checkpointSequence`: Durable checkpoint identity and monotonic sequence for crash-safe resumption.
- `recoveryPolicy`: Declares `recoveryMode` (`resume_from_checkpoint` | `compensate_and_reverify` | `recollect_context_and_reverify` | `restart_non_sensitive`) and `interruptionStage`.
- `contextFreshness`: Tracks `contextCapturedAt`, `contextExpiresAt`, and `contextState` (`fresh` | `expired_requires_recollection`).
- `scopeTransition`: Explicitly captures `priorActionClass`, `targetActionClass`, and `scopeTransitionKind` (`unchanged` | `reduced` | `escalated_requires_reauth`).
- `sourceProvider` / `targetProvider`: Declares provider tier, manifest ID, and capability compatibility check status (`capabilityCompatibilityVerified`: boolean).
- `preservedIntent`: Preserves `intentId`, `goal`, `actionClass`, and `interpretationMode` (`probabilistic` | `deterministic`).

### Explicit Authority Prohibitions
- Any `AuthorizationDecision`, permission grant, token, role list, or protected data MUST NOT appear in a `ContinuityHandoff`.
- `inheritedPermissionsAllowed` MUST be `false`.
- `reverificationRequired` MUST be `true`.
- `nonSensitiveDraftState` enforces recursive key filtering (`#/$defs/nonSensitiveObject`) so renamed or nested permission, role, token, credential, secret, scope, or RPAS decision keys cannot sneak through.

### Resumption & Edge-Case Rules
1. **No Unverified Execution Jump:** `minimumResumeStage` MUST be `governance_evaluation` or an earlier stage (`intent_resolution`, `context_resolution`, `capability_discovery`, `experience_composition`). Resumption MUST NOT jump straight to `execution_orchestration` or `outcome_verification`.
2. **Expired Context Guard:** If `contextFreshness.contextState` is `expired_requires_recollection` (or `contextExpiresAt <= createdAt`), `minimumResumeStage` MUST roll back to `context_resolution` or `intent_resolution`, and `recoveryMode` MUST NOT blindly resume from checkpoint without recollecting context.
3. **Unverified Provider Compatibility Guard:** If `capabilityCompatibilityVerified` is `false`, `minimumResumeStage` MUST roll back to `capability_discovery` (or earlier) to re-evaluate provider compatibility.
4. **Scope Reduction Consistency:** When `scopeTransitionKind` is `reduced`, `targetActionClass` MUST be strictly narrower than `priorActionClass`, and `preservedIntent.actionClass` MUST reflect the narrowed `targetActionClass`.
5. **Accessible Fail-Closed Fallback:** Until RPAS verification succeeds, the target provider renders `accessible_non_sensitive_fallback` (`fallbackOnUnverifiedResume`).
