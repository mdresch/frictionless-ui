# AXR Runtime Contracts

The **Adaptive Experience Runtime (AXR)** and **RPAS** (trusted governance layer) enforce clean architectural boundaries through formal contracts backed by Draft 2020-12 JSON Schemas.

## Contract Index

| Contract | Version | Scope | Schemas |
| :--- | :--- | :--- | :--- |
| [AXR-CONTRACT-001](AXR-CONTRACT-001.md) | `0.2` | Component Provider Contract (6 capability facets) & 4-object isolation (`ProviderManifest`, `ExperienceInstance`, `AuthorizationDecision`, `OutcomeEvidence`) | [schemas/axr-contract-001](../../schemas/README.md#axr-contract-001-v02) |
| [AXR-CONTRACT-002](AXR-CONTRACT-002.md) | `0.1` | Durable experience state, interruption recovery, and cross-provider `ContinuityHandoff` without inherited RPAS authority | [schemas/axr-contract-002](../../schemas/README.md#axr-contract-002-v01) |

## Shared Design Invariants

1. **Non-Acquisition of Authority:** No dynamically composed component may acquire, infer, delegate, or exercise authority beyond the independently verified RPAS `AuthorizationDecision`.
2. **Probabilistic vs. Deterministic Separation:** Probabilistic intent interpretation never confers permissions; authorization and execution boundaries remain deterministic.
3. **Fail-Closed Verification:** Any missing, expired, or unverified `AuthorizationDecision` blocks disclosure and consequential execution while rendering an accessible, non-sensitive fallback per [FUI-ADR-002](../adr/FUI-ADR-002-continuous-fail-closed-governance.md).
4. **Closed Object Envelopes:** All contract schemas enforce `additionalProperties: false` so undeclared authority fields are rejected structurally.
