# Architecture Decision Records (ADRs)

This directory captures the architectural decisions and formal reviews shaping **Frictionless UI (FUI)**, the **Adaptive Experience Runtime (AXR)**, and its governance boundary with **RPAS**.

## Recommended Sequence & Index

| Order | ID | Title | Status | Related Artifacts |
| :--- | :--- | :--- | :--- | :--- |
| 1 | [FUI-ADR-001](FUI-ADR-001-axr-runtime-layering.md) | Intent-Native Adaptive Experience Architecture | Accepted | [FUI-ADR-001 Review](reviews/FUI-ADR-001-architectural-review.md), [AXR-CONTRACT-001](../contracts/AXR-CONTRACT-001.md) |
| 2 | [AXR-CONTRACT-001](../contracts/AXR-CONTRACT-001.md) | Component Provider Contract (`v0.1` → `v0.2`) | Specification | [schemas/axr-contract-001](../../schemas/README.md#axr-contract-001-v02) |
| 3 | [FUI-ADR-002](FUI-ADR-002-continuous-fail-closed-governance.md) | Fail-Closed Governance and Authorization Boundary | Accepted | [AXR-CONTRACT-001](../contracts/AXR-CONTRACT-001.md), [AXR-CONTRACT-002](../contracts/AXR-CONTRACT-002.md) |
| 4 | [AXR-CONTRACT-002](../contracts/AXR-CONTRACT-002.md) | Experience State and Continuity | Specification | [schemas/axr-contract-002](../../schemas/README.md#axr-contract-002-v01) |
| 5 | [AXR-POC-001](../../poc/axr-poc-001/README.md) | Reference implementation (`Radix` primitives + `MUI` & `Fluent UI` adapters) | Implemented | [AXR Overview](../architecture/axr-overview.md#5-recommended-evolution-sequence) |

## Lifecycle Statuses

- **Proposed:** Baseline architectural direction open for technical specification and review refinement.
- **Accepted:** Formally ratified decision after specification and reference verification.
- **Superseded:** Replaced by a newer ADR (retained for traceability).
