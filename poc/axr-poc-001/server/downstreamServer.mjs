import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ContractValidationError } from "../src/contracts/jsonGuard.mjs";
import { verifyExecutionBoundary } from "../src/runtime/rpasCore.mjs";
import {
  computeCanonicalSha256,
  createJwksDecisionVerifier,
} from "./cryptoTokens.mjs";
import {
  ReplayDetectedError,
  createSqliteDownstreamStore,
  resolveDownstreamStoreFromEnv,
} from "./downstreamStore.mjs";
import {
  PayloadTooLargeError,
  assertValid,
  compileRepoSchema,
  handlePreflight,
  listenHttpServer,
  readJsonPostBody,
  sendJson,
} from "./httpUtils.mjs";

const __filename = fileURLToPath(import.meta.url);

const validateExperience = compileRepoSchema(
  "schemas/axr-contract-001/experience-instance.schema.json"
);
const validateDecision = compileRepoSchema(
  "schemas/axr-contract-001/authorization-decision.schema.json"
);

/**
 * Independent Downstream Finance/Audit Mutating Boundary.
 * Verifies RPAS Ed25519 decision tokens strictly via public JWKS keys—never shared secrets
 * or imports from the RPAS authority module—and enforces atomic replay + ledger persistence.
 */
export function createDownstreamHttpServer(options = {}) {
  const maxBodyBytes = options.maxBodyBytes ?? 64 * 1024;
  const decisionVerifier = createJwksDecisionVerifier({
    jwksUrl: options.jwksUrl,
    publicJwks: options.publicJwks,
    cacheTtlMs: options.jwksCacheTtlMs,
    timeoutMs: options.jwksTimeoutMs,
    fetchFn: options.fetchFn,
  });

  const downstreamStore =
    options.downstreamStore ??
    createSqliteDownstreamStore({
      dbPath: options.dbPath ?? options.sqlitePath ?? ":memory:",
      erpHoldActive: options.erpHoldActive,
    });

  const server = http.createServer(async (req, res) => {
    if (handlePreflight(req, res)) {
      return;
    }

    if (req.method === "GET" && req.url === "/healthz") {
      sendJson(res, 200, { status: "ok", service: "downstream-finance-api" });
      return;
    }

    if (req.method === "GET" && req.url === "/v1/invoices/4821") {
      try {
        const invoice = await downstreamStore.getInvoiceState("4821");
        if (!invoice) {
          sendJson(res, 404, { error: "Invoice 4821 not found" });
          return;
        }
        sendJson(res, 200, invoice);
      } catch (err) {
        sendJson(res, 500, {
          error: err instanceof Error ? err.message : "Downstream ledger read failed",
        });
      }
      return;
    }

    if (req.method !== "POST") {
      sendJson(res, 405, { error: "Method not allowed" });
      return;
    }

    try {
      const payload = await readJsonPostBody(req, res, maxBodyBytes);
      if (payload === null) {
        return;
      }

      if (req.url === "/v1/downstream/execute") {
        assertValid(validateExperience, "ExperienceInstance", payload.experience);
        if (!payload.decision || typeof payload.decision !== "object") {
          sendJson(res, 403, {
            executed: false,
            reason: "Missing AuthorizationDecision at downstream mutating boundary",
          });
          return;
        }
        assertValid(validateDecision, "AuthorizationDecision", payload.decision);

        try {
          await decisionVerifier.verifyDecisionTokenAsync(
            payload.decisionToken,
            payload.decision
          );
        } catch (sigErr) {
          sendJson(res, 403, {
            executed: false,
            reason: `Invalid RPAS decision signature: ${
              sigErr instanceof Error ? sigErr.message : "verification failed"
            }`,
          });
          return;
        }

        const boundaryVerdict = verifyExecutionBoundary({
          decision: payload.decision,
          experience: payload.experience,
          capabilityId: payload.capabilityId,
          requestedAction: payload.requestedAction,
          nowIso: payload.nowIso,
        });

        if (!boundaryVerdict.allowed) {
          sendJson(res, 403, {
            executed: false,
            reason: boundaryVerdict.reason,
          });
          return;
        }

        let mutation;
        try {
          mutation = await downstreamStore.consumeDecisionAndMutate({
            decisionId: payload.decision.decisionId,
            experienceId: payload.experience.experienceId,
            correlationId: payload.experience.correlationId,
            invoiceId: "4821",
            requestedAction: payload.requestedAction,
            actorId: payload.decision.subject.subjectId,
            executedAt: payload.nowIso,
          });
        } catch (storeErr) {
          if (storeErr instanceof ReplayDetectedError) {
            sendJson(res, 403, {
              executed: false,
              reason: storeErr.message,
            });
            return;
          }
          throw storeErr;
        }

        const attestedArtifact = {
          correlationId: payload.experience.correlationId,
          experienceId: payload.experience.experienceId,
          decisionId: payload.decision.decisionId,
          executionRecordId: mutation.executionRecordId,
          requestedAction: payload.requestedAction,
          actorId: payload.decision.subject.subjectId,
          executedAt: payload.nowIso,
          invoiceStatus: mutation.invoiceStatus,
          executionCompletionStatus: "completed",
          businessOutcomeAchieved: mutation.businessOutcomeAchieved,
        };
        const evidenceDigest = computeCanonicalSha256(attestedArtifact);
        const attestationRef = `urn:fui:attestation:downstream:${mutation.executionRecordId}`;

        sendJson(res, 200, {
          executed: true,
          executionCompletionStatus: "completed",
          businessOutcomeAchieved: mutation.businessOutcomeAchieved,
          executionRecordId: mutation.executionRecordId,
          invoiceStatus: mutation.invoiceStatus,
          outcomeSummary: mutation.outcomeSummary,
          attestationRef,
          attestedArtifact,
          evidenceDigest,
        });
        return;
      }

      sendJson(res, 404, { error: "Unknown downstream endpoint" });
    } catch (err) {
      if (err instanceof PayloadTooLargeError) {
        sendJson(res, 413, { error: err.message });
        return;
      }
      if (err instanceof ContractValidationError) {
        sendJson(res, 400, { error: err.message, details: err.details });
        return;
      }
      sendJson(res, 500, {
        error: err instanceof Error ? err.message : "Downstream internal failure",
      });
    }
  });

  server.closeStore = () => downstreamStore.close?.();
  return server;
}

export async function startDownstreamServer(options = {}) {
  const host = options.host ?? "127.0.0.1";
  const port = options.port ?? 0;
  const server = createDownstreamHttpServer(options);
  const handle = await listenHttpServer(server, host, port);
  return {
    ...handle,
    async close() {
      await handle.close();
      await server.closeStore?.();
    },
  };
}

const isEntrypoint =
  process.argv[1] && path.resolve(process.argv[1]) === __filename;

if (isEntrypoint) {
  const port = Number(process.env.DOWNSTREAM_PORT ?? 4181);
  const host = process.env.DOWNSTREAM_HOST ?? "127.0.0.1";
  const jwksUrl =
    process.env.RPAS_JWKS_URL ??
    `http://${process.env.RPAS_HOST ?? "127.0.0.1"}:${process.env.RPAS_PORT ?? 4180}/.well-known/jwks.json`;
  const dbPath =
    process.env.DOWNSTREAM_DB_PATH ??
    path.resolve(
      path.dirname(__filename),
      "../.axr-runtime/downstream-ledger.sqlite"
    );
  const downstreamStore = await resolveDownstreamStoreFromEnv({
    env: process.env,
    dbPath,
  });
  const handle = await startDownstreamServer({
    host,
    port,
    jwksUrl,
    downstreamStore,
    dbPath,
  });
  console.log(
    `[Downstream] Mutating finance boundary listening at ${handle.url} (JWKS: ${jwksUrl}, ledgerBackend=${downstreamStore.backend ?? "sqlite"})`
  );
}
