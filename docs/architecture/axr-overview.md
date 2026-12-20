# Adaptive Experience Runtime (AXR) Architecture Overview

Moving **from Traditional UI to Frictionless UI (FUI)** shifts user interaction from static, developer-wired routes and screens to **intent-native, runtime-composed experiences** governed by the **Adaptive Experience Runtime (AXR)** and **RPAS** (the trusted governance layer).

> **AXR determines how an experience is composed. RPAS governs what is permitted. Neither responsibility may implicitly override the other.**

---

## 1. Traditional UI vs. Frictionless UI

| Dimension | Traditional UI | Frictionless UI (FUI) |
| :--- | :--- | :--- |
| **Core Unit** | Screens, routes, and static widgets (`Click → Navigate → Filter → Submit`) | Intent, context, and adaptive surfaces |
| **Assembly Time** | Build-time component composition | Runtime surface and workflow composition |
| **Cognitive Burden** | Human learns application navigation hierarchy and service boundaries | Interface adapts dynamically to the user's mental model |
| **UI Library Role** | Dictates layout, state patterns, and architectural coupling | Acts as a **capability-compatible component provider** |
| **Determinism Boundary** | Static form inputs and routes | Probabilistic intent interpretation separated from deterministic RPAS authorization and execution |
| **Workflow Continuity** | Siloed per screen, route, or client | Durable interaction state across interruptions, execution failures, and provider replacement |
| **Authorization Model** | Perimeter gates + disabled UI controls | Continuous, fail-closed RPAS checks across all 7 AXR stages (`FUI-ADR-002`) |
| **Outcome Model** | HTTP `200 OK` / client callback | Execution completion tracked separately from verified business outcome |

---

## 2. Re-Layering UI Libraries via Capability-Based Compatibility

Frictionless UI does not discard existing UI ecosystems—it **re-layers** them behind declarative capability contracts (`ProviderManifest` in [AXR-CONTRACT-001](../contracts/AXR-CONTRACT-001.md)).

Rather than assuming naive full interchangeability—because `Radix`, `MUI`, and `Fluent UI` have distinct behavioral, density, and accessibility contracts—AXR evaluates **capability-based compatibility** across six provider dimensions: capability identity, context requirements, authorization requirements, rendering requirements, execution boundaries, and evidence requirements.

### Provider Tiers

1. **Unstyled Primitives & Owned Code (`Radix UI`, `shadcn/ui`)**
   - Act as lightweight, flexible runtime substrates with zero visual lock-in.
   - Well suited for rapid intent-driven surfaces, inline adaptations, and custom accessible interactions.
2. **Structured Enterprise Systems (`MUI`, `Ant Design`, `Fluent UI`, `Mantine`, `Chakra UI`)**
   - Anchor high-density governance, audit, compliance, and exception-handling views.
   - Selected when strict visual consistency, dense tabular affordances, and deterministic keyboard accessibility contracts matter most.

When an active workflow transitions between providers (for example, from a `Radix` substrate to a `Fluent UI` or `MUI` enterprise governance view), AXR executes a durable [AXR-CONTRACT-002](../contracts/AXR-CONTRACT-002.md) handoff without inheriting prior RPAS permissions.

---

## 3. The Seven AXR Runtime Stages

```mermaid
flowchart LR
    S1["1. Intent Resolution"] --> S2["2. Context Resolution"]
    S2 --> S3["3. Capability Discovery"]
    S3 --> S4["4. Experience Composition"]
    S4 --> S5["5. Governance Evaluation"]
    S5 --> S6["6. Execution Orchestration"]
    S6 --> S7["7. Outcome Verification"]
    S2 -.->|RPAS Exposure Check| FB["Accessible Non-Sensitive Fallback"]
    S3 -.->|RPAS Discovery Filter| FB
    S5 -.->|RPAS Deny / Indeterminate| FB
    S6 -.->|Boundary Reject| FB
```

| Stage | AXR Composition Role | RPAS Governance / Determinism Guardrail |
| :--- | :--- | :--- |
| **1. Intent Resolution** | Interpret user objective (probabilistic or explicit) into a normalized intent payload | Probabilistic AI interpretations MUST NOT generate or infer permissions |
| **2. Context Resolution** | Gather environmental, session, and workflow context | RPAS enforces `dataClassification` and `permittedInformationExposure` before sensitive context enters the pipeline |
| **3. Capability Discovery** | Query registered provider manifests for capability-compatible components | RPAS filters discovery results so restricted capabilities and sensitive metadata remain unexposed |
| **4. Experience Composition** | Bind abstract slots to compatible providers with rendering & fallback metadata | Composition yields an unprivileged plan (`ExperienceInstance`); no component acquires or delegates authority |
| **5. Governance Evaluation** | Request explicit stage/resource authorization | RPAS issues a deterministic, time-bounded `AuthorizationDecision` or fails closed into an accessible fallback |
| **6. Execution Orchestration** | Invoke permitted backend actions with execution correlation IDs | Data and execution boundaries independently verify `AuthorizationDecision` and enforce recovery policies |
| **7. Outcome Verification** | Verify technical completion, provenance, and user-objective achievement | `OutcomeEvidence` distinguishes `executionCompletionStatus` from `businessOutcomeStatus` and records attestations |

---

## 4. Mandatory Architectural Invariants (`Unbounded Experience ≠ Unbounded Authority`)

Per [FUI-ADR-001](../adr/FUI-ADR-001-axr-runtime-layering.md) and its [Architectural Review](../adr/reviews/FUI-ADR-001-architectural-review.md):

1. **Non-Acquisition of Authority:**
   No dynamically composed component may acquire, infer, delegate, or exercise authority beyond the independently verified authorization scope established by the trusted governance layer (`RPAS`).
2. **Fail-Closed Disclosure & Execution Boundary:**
   Failure to establish authorization must prevent protected information disclosure and consequential execution, while allowing an accessible, non-sensitive fallback experience.

These invariants are reinforced by:
- **Continuous pipeline governance ([FUI-ADR-002](../adr/FUI-ADR-002-continuous-fail-closed-governance.md)):** RPAS checks apply across every stage (especially Stages 2, 3, 5, and 6) and at backend data/execution boundaries.
- **Four-object separation ([AXR-CONTRACT-001 v0.2](../contracts/AXR-CONTRACT-001.md)):** `ProviderManifest`, `ExperienceInstance`, `AuthorizationDecision`, and `OutcomeEvidence` are structurally isolated.
- **Durable continuity without inherited authority ([AXR-CONTRACT-002](../contracts/AXR-CONTRACT-002.md)):** Interruption, recovery, and provider replacement preserve durable intent and non-sensitive state while requiring fresh RPAS verification.

---

## 5. Recommended Evolution Sequence

1. **FUI-ADR-001:** Intent-Native Adaptive Experience Architecture (`Accepted` in [`v0.3`](../releases/v0.3-ratified-architecture.md)).
2. **AXR-CONTRACT-001:** Component Provider Contract (`v0.1` six-part capability specification → `v0.2` four-object isolation).
3. **FUI-ADR-002:** Fail-Closed Governance and Authorization Boundary (`Accepted` in [`v0.3`](../releases/v0.3-ratified-architecture.md)).
4. **AXR-CONTRACT-002:** Experience State and Continuity.
5. **[AXR-POC-001](../../poc/axr-poc-001/README.md):** Reference implementation using `Radix` primitives with `MUI` and `Fluent UI` provider adapters.
