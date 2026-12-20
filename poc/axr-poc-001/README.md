# AXR-POC-001: Reference Runtime & Provider Adapters

Interactive React + Vite + TypeScript reference implementation demonstrating **AXR** (7-stage runtime composition across `Radix UI`, `MUI`, and `Fluent UI`) governed by **RPAS** (`AXR-CONTRACT-001 v0.2` and `AXR-CONTRACT-002`).

## Key Capabilities

- **Generated Types + Ajv Runtime Enforcement:** TypeScript interfaces in `src/generated/contracts.ts` are generated directly from [`../../schemas/`](../../schemas/README.md) via `npm run codegen`, paired with Ajv Draft 2020-12 and cross-field semantic validators in [`src/contracts/validators.ts`](src/contracts/validators.ts).
- **Shared Normalized Capability Catalog:** Providers share canonical capability IDs (`cap.intent.input.dialog`, `cap.governance.exception-review`, `cap.audit.trail`, `cap.fallback.accessible`). Missing slots fail closed to the provider's accessible fallback.
- **Out-of-Process RPAS & Downstream Boundaries (`v0.2` → `v0.3` Gates 1–2):** [`server/rpasServer.mjs`](server/rpasServer.mjs) enforces HMAC-SHA256 Bearer session verification ([`server/cryptoTokens.mjs`](server/cryptoTokens.mjs)), Ajv validation across all endpoints including `/v1/rpas/context-exposure`, server-side policy evaluation, and signed `decisionToken` issuance; [`server/downstreamServer.mjs`](server/downstreamServer.mjs) enforces `decisionToken` signature and single-use `decisionId` replay protection before mutating ledger state.
- **Persistent `durableStateRef` Checkpoints:** [`server/durableCheckpointStore.mjs`](server/durableCheckpointStore.mjs) persists sanitized `ContinuityHandoff` checkpoints to an append-only JSONL file (`.axr-runtime/checkpoints.jsonl`, gitignored) with monotonic `checkpointSequence` and zero persisted authorization grants, paired with [`src/runtime/durableStore.ts`](src/runtime/durableStore.ts).
- **Eager Fallback & Lazy Provider Splitting:** [`src/adapters/EagerAccessibleFallback.tsx`](src/adapters/EagerAccessibleFallback.tsx) renders fail-closed states synchronously, while [`src/adapters/ProviderSurfaceRenderer.tsx`](src/adapters/ProviderSurfaceRenderer.tsx) lazy-loads Radix, MUI, and Fluent UI chunks.
- **Continuous RPAS Boundary Governance:** Context exposure (Stage 2), capability visibility (Stage 3), governance verdicts (Stage 5), independent execution verification (Stage 6), and separated completion vs. business outcome evidence (Stage 7).
- **Durable Continuity (`AXR-CONTRACT-002`):** Supports `radix-ui` → `fluent-ui` swaps, `approve` → `read` scope reduction, and `expired_requires_recollection` Stage 2 rollback without inherited RPAS permissions.

## Commands

```bash
npm install
npm run rpas:server       # Start HTTP RPAS boundary on http://127.0.0.1:4180
npm run downstream:server # Start downstream mutating finance API on http://127.0.0.1:4181
npm run dev               # Start Vite UI (select "HTTP RPAS" in the UI to call both servers)
npm run codegen       # Regenerate TypeScript interfaces from schemas/
npm run codegen:check # Verify generated types match schemas/
npm run typecheck
npm test
npm run build
```
