# AXR JSON Schemas

All schemas in this directory follow **JSON Schema Draft 2020-12** and enforce `additionalProperties: false` on contract envelopes so authority leakage and cross-boundary override are structurally invalid.

## AXR-CONTRACT-001 (v0.2)

- [provider-manifest.schema.json](axr-contract-001/provider-manifest.schema.json) — Static UI provider capabilities declaring all 6 Component Provider Contract facets (`ProviderManifest`)
- [experience-instance.schema.json](axr-contract-001/experience-instance.schema.json) — Active workflow state separating probabilistic/deterministic intent from authority (`ExperienceInstance`)
- [authorization-decision.schema.json](axr-contract-001/authorization-decision.schema.json) — RPAS-issued, stage-scoped, fail-closed permission decision (`AuthorizationDecision`)
- [outcome-evidence.schema.json](axr-contract-001/outcome-evidence.schema.json) — Post-execution verification distinguishing execution completion from verified business outcomes (`OutcomeEvidence`)
- [screen-layout.schema.json](axr-contract-001/screen-layout.schema.json) — Strict Studio UI screen layout schema combining the 12 `DesignBlock` primitives with required WAI-ARIA metadata and W3C DTCG v2025.10 design tokens (`ScreenLayout`)

## AXR-CONTRACT-002 (v0.1)

- [continuity-handoff.schema.json](axr-contract-002/continuity-handoff.schema.json) — Durable workflow recovery and cross-provider continuity envelope without inherited RPAS authority (`ContinuityHandoff`)

## Validation

Run the repository validator against all schemas and positive/negative example payloads:

```bash
python scripts/validate_repo.py
```
