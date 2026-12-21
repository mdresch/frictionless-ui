# AXR-POC-001: Reference Runtime & Provider Adapters

Interactive React + Vite + TypeScript reference implementation demonstrating **AXR** (7-stage runtime composition across `Radix UI`, `MUI`, and `Fluent UI`) governed by **RPAS** (`AXR-CONTRACT-001 v0.2` and `AXR-CONTRACT-002`) through [`v0.4`](../../docs/releases/v0.4-production-hardening.md).

## Key Capabilities

- **Generated Types + Ajv Runtime Enforcement:** TypeScript interfaces in `src/generated/contracts.ts` are generated directly from [`../../schemas/`](../../schemas/README.md) via `npm run codegen`, paired with Ajv Draft 2020-12 and cross-field semantic validators (including canonical `OutcomeEvidence.evidenceDigest` SHA-256 verification) in [`src/contracts/validators.ts`](src/contracts/validators.ts) and [`src/runtime/outcomeDigest.ts`](src/runtime/outcomeDigest.ts).
- **Pluggable Probabilistic Stage 1 Intake Boundary (`v0.3`–`v0.5`):** [`src/runtime/intentIntake.ts`](src/runtime/intentIntake.ts) defines the async `Stage1IntentClassifier` interface (`AbortController` timeouts), `createHttpStage1Classifier` (external HTTP JSON-schema proxy parsed via `parseContractJson` with strict `Content-Type` checks and zero RPAS Bearer token forwarding; testable via `#stage1-classifier-url-input`), and the default `RegexStage1Classifier` fixture, failing Stage 1 closed (`blocked_fail_closed`) on injected authority keys, `"deterministic"` claims, unlisted capabilities, prompt/action bypass phrasing, low confidence, HTTP errors, duplicate keys, timeouts, or runtime errors without silent regex fallback.
- **Shared Normalized Capability Catalog:** Providers share canonical capability IDs (`cap.intent.input.dialog`, `cap.governance.exception-review`, `cap.audit.trail`, `cap.fallback.accessible`). Missing slots fail closed to the provider's accessible fallback.
- **Out-of-Process RPAS & Downstream Boundaries (`v0.4` Asymmetric Trust):**
  - [`server/rpasServer.mjs`](server/rpasServer.mjs) validates Bearer sessions via pinned `EdDSA` (`OKP`) / `RS256` (`RSA`) **OIDC/JWKS** ([`createOidcSessionVerifier`](server/cryptoTokens.mjs)) supporting `/.well-known/openid-configuration` discovery (or explicit `OIDC_JWKS_URL` override) with mix-up/SSRF origin pinning, `iss`/`aud`/`nbf`/`exp` clock-skew bounds, and conservative `acr`/`amr` → `assuranceLevel` mapping; signs `AuthorizationDecision` `decisionToken`s using per-instance **Ed25519 (`EdDSA`)** keys; and serves public keys on `GET /.well-known/jwks.json`.
  - `/v1/auth/dev-session` fails closed (`403`) by default and in `NODE_ENV=production`; local development minting requires opting in via `npm run rpas:server:dev` (`--allow-dev-session` or `AXR_ALLOW_DEV_SESSION=1` outside production) or pasting a verified OIDC token into `#oidc-bearer-token-input` in HTTP mode.
  - [`server/downstreamServer.mjs`](server/downstreamServer.mjs) holds **zero shared secrets** or imports from `rpasServer.mjs`; it verifies `decisionToken`s strictly via `RPAS_JWKS_URL` (`GET /.well-known/jwks.json`), enforces atomic single-use `decisionId` replay protection and ledger mutation persistence via [`server/downstreamStore.mjs`](server/downstreamStore.mjs) (`node:sqlite` default at `.axr-runtime/downstream-ledger.sqlite`, or pluggable Postgres/Redis adapters), and returns dynamically computed canonical SHA-256 `evidenceDigest`s.
- **Persistent `durableStateRef` Checkpoints & Managed Replay Store (`v0.5` Step 1):** [`server/durableCheckpointStore.mjs`](server/durableCheckpointStore.mjs) persists sanitized `ContinuityHandoff` checkpoints via an async `CheckpointStore` contract (`node:sqlite` WAL default at `.axr-runtime/rpas-checkpoints.sqlite`, plus `createPgCheckpointStore` / `createRedisCheckpointStore` adapters and JSONL legacy support) with monotonic `checkpointSequence` and zero persisted authorization grants, paired with [`src/runtime/durableStore.ts`](src/runtime/durableStore.ts). [`server/downstreamStore.mjs`](server/downstreamStore.mjs) maintains separate `downstream_consumed_decisions` and `downstream_ledger` persistence across restarts and concurrent instances.
- **Eager Fallback & Lazy Provider Splitting:** [`src/adapters/EagerAccessibleFallback.tsx`](src/adapters/EagerAccessibleFallback.tsx) renders fail-closed states synchronously, while [`src/adapters/ProviderSurfaceRenderer.tsx`](src/adapters/ProviderSurfaceRenderer.tsx) lazy-loads Radix, MUI, and Fluent UI chunks.
- **Continuous RPAS Boundary Governance & Continuity:** Context exposure (Stage 2), capability visibility (Stage 3), governance verdicts (Stage 5), independent execution verification (Stage 6), Stage 7 business outcome digests, and `AXR-CONTRACT-002` swaps without inherited permissions.

## Commands & Environment Configuration

```bash
npm install

# Hardened RPAS server on http://127.0.0.1:4180 (/v1/auth/dev-session returns 403 fail-closed;
# configure OIDC_ISSUER + OIDC_AUDIENCE for OIDC discovery, or optional OIDC_JWKS_URL / OIDC_ALLOWED_JWKS_ORIGINS)
npm run rpas:server

# Explicit non-production dev RPAS server (enables POST /v1/auth/dev-session via --allow-dev-session)
npm run rpas:server:dev

# Downstream mutating finance API on http://127.0.0.1:4181
# (defaults RPAS_JWKS_URL to http://127.0.0.1:4180/.well-known/jwks.json
#  and DOWNSTREAM_DB_PATH to .axr-runtime/downstream-ledger.sqlite)
npm run downstream:server

# Companion Stage 1 JSON-schema CORS proxy on http://127.0.0.1:4182
# (optional STAGE1_LLM_API_URL / STAGE1_LLM_API_KEY or STAGE1_GEMINI_API_KEY; defaults to fixture mode)
npm run classifier:proxy

npm run dev               # Start Vite UI (HTTP mode supports #oidc-bearer-token-input or dev opt-in)
npm run codegen           # Regenerate TypeScript interfaces from schemas/
npm run codegen:check     # Verify generated types match schemas/
npm run typecheck
npm test
npm run test:external     # Opt-in external Postgres / Redis harness (skips when unconfigured)
npm run build
```

## Opt-In External Postgres & Redis Verification (`v0.6`)

The base package remains dependency-free of external DB clients (`node:sqlite` WAL is the default). Both servers dynamically load optional peer drivers (`pg`, or `redis` / `ioredis`) on demand when `AXR_PG_URL` or `AXR_REDIS_URL` is configured (or when selected via `AXR_STORE_BACKEND`):

```bash
# 1. Start local Postgres 16 + Redis 7 via Docker Compose (override ports if 5432/6379 are busy)
AXR_PG_PORT=15432 AXR_REDIS_PORT=16379 docker compose up -d --wait

# 2. Install optional drivers outside the tracked package-lock.json when testing externally
npm install --no-save --no-package-lock pg redis

# 3. Verify live checkpoints, atomic Redis Lua ledger updates, concurrency, and replay rejection
AXR_PG_URL="postgres://axr:axr@127.0.0.1:15432/axr_fui" \
AXR_REDIS_URL="redis://127.0.0.1:16379" \
npm run test:external -- --require
```

> [!NOTE]
> Running `npm run rpas:server` without `OIDC_*` configuration or `--allow-dev-session` (`npm run rpas:server:dev`) intentionally causes `"HTTP RPAS (127.0.0.1:4180)"` in the UI to receive `403` on `/v1/auth/dev-session` and stay in an explicit unauthenticated fail-closed fallback state (`role="alert"`) rather than reverting to in-process mode.
