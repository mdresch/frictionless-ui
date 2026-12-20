# FUI-ADR-001: Intent-Native Adaptive Experience Architecture

- **Status:** Accepted
- **Date:** 2026-12-20
- **Accepted Date:** 2026-12-20
- **Supersedes:** None
- **Ratification Evidence:** [v0.3 Release Handoff](../releases/v0.3-ratified-architecture.md) (`AXR-POC-001` Gates 1–3)
- **Review Record:** [FUI-ADR-001 Architectural Review](reviews/FUI-ADR-001-architectural-review.md)
- **Related:** [FUI-ADR-002](FUI-ADR-002-continuous-fail-closed-governance.md), [AXR-CONTRACT-001](../contracts/AXR-CONTRACT-001.md), [AXR-CONTRACT-002](../contracts/AXR-CONTRACT-002.md)

## Context

In **Traditional UI**, user workflows are modeled as static, build-time routes, screens, and widgets (`Click → Navigate → Filter → Submit`). Component libraries commonly dictate application architecture, coupling domain logic, state navigation, and authorization assumptions directly to a single UI kit. Users bear the cognitive load of learning screen hierarchies and underlying service boundaries.

Moving to **Frictionless UI (FUI)** requires an intent-native architecture where surfaces are dynamically composed at runtime around the user's mental model without discarding or rewriting existing UI ecosystems, while ensuring **Unbounded Experience ≠ Unbounded Authority**.

## Decision

1. **Adopt the Seven-Stage Adaptive Experience Runtime (AXR) Bounded by RPAS:**
   AXR determines **how an experience is composed**, while **RPAS** (the trusted governance layer) governs **what is permitted**. Neither responsibility may implicitly override the other. Experiences execute through seven runtime stages:
   1. **Intent Resolution** — capture and normalize the user's objective.
   2. **Context Resolution** — assemble environmental, session, and non-sensitive workflow context.
   3. **Capability Discovery** — match intent and context against registered UI and action capabilities.
   4. **Experience Composition** — compose adaptive surfaces around capability-compatible slots and interaction primitives.
   5. **Governance Evaluation** — evaluate deterministic RPAS policy, identity, and risk constraints before disclosure or execution.
   6. **Execution Orchestration** — dispatch authorized operations across underlying services.
   7. **Outcome Verification** — verify execution completion and business outcome evidence post-execution.

2. **Re-Layer UI Libraries Behind Capability-Based Compatibility Contracts:**
   Component libraries MUST NOT own workflow state, routing, or authority decisions. Instead, they act as **capability-compatible component providers** declared through static manifests ([AXR-CONTRACT-001](../contracts/AXR-CONTRACT-001.md)):
   - **Unstyled primitives & owned code (`Radix UI`, `shadcn/ui`)** serve as lightweight, flexible runtime substrates with zero visual lock-in.
   - **Structured enterprise systems (`MUI`, `Ant Design`, `Fluent UI`, `Mantine`, `Chakra UI`)** anchor high-density governance, audit, and exception-handling views where strict visual consistency and keyboard accessibility matter most.

---

## Review Recommendations (Non-Amending)

Per the [FUI-ADR-001 Architectural Review](reviews/FUI-ADR-001-architectural-review.md), `FUI-ADR-001` remains **Proposed** (no approval or amendment implied) and incorporates five refinements into downstream specifications:

1. **Governance timing:** Apply authorization checks throughout the pipeline—not exclusively at Stage 5—to prevent unauthorized context exposure during Stage 2 or capability discovery during Stage 3.
2. **Provider interchangeability:** Define capability-based compatibility rather than assuming complete interchangeability, since `MUI`, `Fluent UI`, and `Radix` carry distinct behavioral and accessibility contracts.
3. **Runtime determinism:** Separate probabilistic intent interpretation from deterministic authorization and execution controls; AI-generated interpretations must never become implicit permissions.
4. **Experience continuity:** Introduce durable interaction state covering interruption, recovery, and resumption so cross-application workflows survive component replacement and execution failures.
5. **Outcome verification:** Distinguish execution completion from verified business outcomes, since a technically successful operation does not guarantee the user's objective was achieved.

### Proposed Mandatory Architectural Invariants

1. No dynamically composed component may acquire, infer, delegate, or exercise authority beyond the independently verified authorization scope established by the trusted governance layer (`RPAS`).
2. Failure to establish authorization must prevent protected information disclosure and consequential execution, while allowing an accessible, non-sensitive fallback experience.

## Consequences

### Positive
- **Governed runtime composition:** Shifts innovation from static widget trees to governed composition independent of any single UI library.
- **Capability-based portability:** Enables transitions across `Radix`, `MUI`, and `Fluent UI` based on explicit behavioral and accessibility contracts.
- **Clear authority boundary:** Keeps probabilistic UX composition cleanly isolated from deterministic RPAS governance.

### Negative / Trade-Offs
- **Full six-part provider manifests:** Every provider adapter must declare capability identity, context, authorization, rendering, execution, and evidence requirements.
- **Continuous stage checks:** Per-stage RPAS enforcement introduces latency and resilience requirements across the pipeline.
- **Deterministic fallback surface required:** Every provider must implement an accessible, non-sensitive fallback component.
