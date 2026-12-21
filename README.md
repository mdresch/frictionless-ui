# Frictionless UI (FUI)

**Frictionless UI (FUI)** is an architectural paradigm and specification suite for moving from **static, screen-bound interfaces** to **intent-native, runtime-composed experiences**—where the interface adapts to the human rather than forcing the human to learn the interface.

Instead of hardcoding navigation hierarchies (`Click → Navigate → Filter → Submit`) directly to a single UI component library, FUI establishes a strict separation between composition and authority:

> **Unbounded Experience ≠ Unbounded Authority**
> **AXR** determines how an experience is composed. **RPAS** governs what is permitted. Neither responsibility may implicitly override the other.

## Core Principles

1. **Intent-Driven, Not Component-Driven:** Users express objectives; AXR separates probabilistic intent interpretation from deterministic authorization and execution controls.
2. **Capability-Based Component Providers:** Existing UI ecosystems (`Radix UI`, `shadcn/ui`, `MUI`, `Ant Design`, `Fluent UI`, `Mantine`, `Chakra UI`) act as **capability-compatible providers** governed by explicit behavioral, rendering, and accessibility contracts rather than assuming naive interchangeability.
3. **Continuous, Fail-Closed RPAS Governance:** Authorization and exposure checks apply throughout all seven AXR stages—preventing unauthorized context exposure in Stage 2 or capability discovery in Stage 3—and fail closed into an accessible, non-sensitive fallback (`FUI-ADR-002`).
4. **Durable Continuity & Business Outcome Verification:** Workflows persist durable non-sensitive state across interruptions, execution failures, and provider swaps without inheriting prior permissions (`AXR-CONTRACT-002`), and Stage 7 distinguishes technical execution completion from verified business outcomes.

## The Seven AXR Runtime Stages

```text
Intent Resolution
  → Context Resolution
  → Capability Discovery
  → Experience Composition
  → Governance Evaluation
  → Execution Orchestration
  → Outcome Verification
```

## Specification Sequence & Repository Structure

| Artifact / Path | Role | Status / Scope |
| :--- | :--- | :--- |
| [docs/architecture/axr-overview.md](docs/architecture/axr-overview.md) | Paradigm shift, AXR/RPAS boundary, 7-stage pipeline, and `AXR-POC-001` roadmap | Architecture overview |
| [FUI-ADR-001](docs/adr/FUI-ADR-001-axr-runtime-layering.md) | Intent-Native Adaptive Experience Architecture | `Accepted` (see [Review](docs/adr/reviews/FUI-ADR-001-architectural-review.md)) |
| [AXR-CONTRACT-001](docs/contracts/AXR-CONTRACT-001.md) | Component Provider Contract (`v0.1` 6-part spec → `v0.2` 4-object isolation) | Specification |
| [FUI-ADR-002](docs/adr/FUI-ADR-002-continuous-fail-closed-governance.md) | Fail-Closed Governance and Authorization Boundary | `Accepted` |
| [AXR-CONTRACT-002](docs/contracts/AXR-CONTRACT-002.md) | Experience State and Continuity (`ContinuityHandoff`) | Specification |
| [schemas/README.md](schemas/README.md) | Draft 2020-12 JSON Schemas enforcing contract invariants | Validation schemas |
| [examples/](examples/) | Valid and intentionally invalid reference payloads | Contract verification |
| [poc/axr-poc-001/README.md](poc/axr-poc-001/README.md) | `AXR-POC-001`: React + Vite + Vitest reference runtime & Radix/MUI/Fluent UI adapters | Reference POC |
| [docs/releases/v0.1-axr-poc-001.md](docs/releases/v0.1-axr-poc-001.md) | `v0.1` release handoff notes, verification counts, and known POC boundaries | Release `v0.1` |
| [docs/releases/v0.2-rpas-boundary-and-splitting.md](docs/releases/v0.2-rpas-boundary-and-splitting.md) | `v0.2` handoff notes, HTTP RPAS boundary, split chunk metrics, and ADR promotion audit | Release `v0.2` |
| [docs/releases/v0.3-ratified-architecture.md](docs/releases/v0.3-ratified-architecture.md) | `v0.3` handoff notes closing Gates 1–3 and promoting `FUI-ADR-001` & `FUI-ADR-002` to `Accepted` | Release `v0.3` |
| [docs/releases/v0.4-production-hardening.md](docs/releases/v0.4-production-hardening.md) | `v0.4` hardening notes: Ed25519/JWKS decision signing, OIDC/JWKS session auth, and async Stage 1 classifier boundary | Release `v0.4` |
| [docs/releases/v0.5-production-wiring.md](docs/releases/v0.5-production-wiring.md) | `v0.5` wiring notes: `node:sqlite` / Postgres / Redis durable & replay stores, HTTP Stage 1 classifier adapter, and OIDC discovery | Release `v0.5` |
| [docs/releases/v0.6-external-validation-and-proxy.md](docs/releases/v0.6-external-validation-and-proxy.md) | `v0.6` validation notes: atomic Redis Lua guard, optional dynamic drivers, live Postgres/Redis & OIDC/Stage 1 Chrome smoke pass | Release `v0.6` |
| [scripts/validate_repo.py](scripts/validate_repo.py) | Automated validator for schemas, examples, and documentation links | Tooling |

## Validating Contracts & Schemas

Requires Python 3 with `jsonschema` installed:

```bash
python scripts/validate_repo.py
```
