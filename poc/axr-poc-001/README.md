# AXR-POC-001: Reference Runtime & Provider Adapters

Interactive React + Vite + TypeScript reference implementation demonstrating **AXR** (7-stage runtime composition across `Radix UI`, `MUI`, and `Fluent UI`) governed by **RPAS** (`AXR-CONTRACT-001 v0.2` and `AXR-CONTRACT-002`).

## Key Capabilities

- **Generated Types + Ajv Runtime Enforcement:** TypeScript interfaces in `src/generated/contracts.ts` are generated directly from [`../../schemas/`](../../schemas/README.md) via `npm run codegen`, paired with Ajv Draft 2020-12 and cross-field semantic validators in [`src/contracts/validators.ts`](src/contracts/validators.ts).
- **Shared Normalized Capability Catalog:** Providers share canonical capability IDs (`cap.intent.input.dialog`, `cap.governance.exception-review`, `cap.audit.trail`, `cap.fallback.accessible`). Missing slots fail closed to the provider's accessible fallback.
- **Out-of-Process RPAS Boundary (`v0.2`):** [`server/rpasServer.mjs`](server/rpasServer.mjs) exposes the HTTP RPAS service (`/healthz`, `/v1/rpas/context-exposure`, `/v1/rpas/capability-discovery`, `/v1/rpas/evaluate`, `/v1/rpas/verify-execution`), paired with [`src/runtime/rpasClient.ts`](src/runtime/rpasClient.ts) (`HttpRpasTransport` + `InProcessRpasTransport`, `AbortController` timeouts, duplicate-key JSON rejection, and fail-closed defaults).
- **Continuous RPAS Boundary Governance:** Context exposure (Stage 2), capability visibility (Stage 3), governance verdicts (Stage 5), independent execution verification (Stage 6), and separated completion vs. business outcome evidence (Stage 7).
- **Durable Continuity (`AXR-CONTRACT-002`):** Supports `radix-ui` → `fluent-ui` swaps, `approve` → `read` scope reduction, and `expired_requires_recollection` Stage 2 rollback without inherited RPAS permissions.

## Commands

```bash
npm install
npm run rpas:server   # Start out-of-process HTTP RPAS boundary on http://127.0.0.1:4180
npm run dev           # Start Vite UI (select "HTTP RPAS" in the UI to call rpas:server)
npm run codegen       # Regenerate TypeScript interfaces from schemas/
npm run codegen:check # Verify generated types match schemas/
npm run typecheck
npm test
npm run build
```
