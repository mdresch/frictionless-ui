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
 * or imports from the RPAS authority module.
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

  const ledgerState = {
    invoice4821: {
      invoiceId: "4821",
      status: options.erpHoldActive ? "erp_hold" : "pending_exception",
      erpHoldActive: Boolean(options.erpHoldActive),
      mutations: [],
    },
  };
  const consumedDecisionIds = new Set();

  return http.createServer(async (req, res) => {
    if (handlePreflight(req, res)) {
      return;
    }

    if (req.method === "GET" && req.url === "/healthz") {
      sendJson(res, 200, { status: "ok", service: "downstream-finance-api" });
      return;
    }

    if (req.method === "GET" && req.url === "/v1/invoices/4821") {
      sendJson(res, 200, ledgerState.invoice4821);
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

        if (consumedDecisionIds.has(payload.decision.decisionId)) {
          sendJson(res, 403, {
            executed: false,
            reason: `Replay detected: AuthorizationDecision '${payload.decision.decisionId}' was already consumed`,
          });
          return;
        }
        consumedDecisionIds.add(payload.decision.decisionId);

        const executionRecordId = `exec-rec-${ledgerState.invoice4821.mutations.length + 1}-${Date.parse(payload.nowIso)}`;
        ledgerState.invoice4821.mutations.push({
          executionRecordId,
          decisionId: payload.decision.decisionId,
          correlationId: payload.experience.correlationId,
          requestedAction: payload.requestedAction,
          actorId: payload.decision.subject.subjectId,
          executedAt: payload.nowIso,
        });

        let businessOutcomeAchieved = true;
        let outcomeSummary = `Downstream execution '${payload.requestedAction}' committed.`;

        if (payload.requestedAction === "approve_invoice_variance") {
          if (ledgerState.invoice4821.erpHoldActive) {
            ledgerState.invoice4821.status = "erp_hold";
            businessOutcomeAchieved = false;
            outcomeSummary =
              "Approval request committed, but downstream ERP hold kept invoice 4821 in 'erp_hold'.";
          } else {
            ledgerState.invoice4821.status = "approved";
            outcomeSummary = "Invoice 4821 approved and settled in downstream ledger.";
          }
        }

        const attestedArtifact = {
          correlationId: payload.experience.correlationId,
          experienceId: payload.experience.experienceId,
          decisionId: payload.decision.decisionId,
          executionRecordId,
          requestedAction: payload.requestedAction,
          actorId: payload.decision.subject.subjectId,
          executedAt: payload.nowIso,
          invoiceStatus: ledgerState.invoice4821.status,
          executionCompletionStatus: "completed",
          businessOutcomeAchieved,
        };
        const evidenceDigest = computeCanonicalSha256(attestedArtifact);
        const attestationRef = `urn:fui:attestation:downstream:${executionRecordId}`;

        sendJson(res, 200, {
          executed: true,
          executionCompletionStatus: "completed",
          businessOutcomeAchieved,
          executionRecordId,
          invoiceStatus: ledgerState.invoice4821.status,
          outcomeSummary,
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
}

export async function startDownstreamServer(options = {}) {
  const host = options.host ?? "127.0.0.1";
  const port = options.port ?? 0;
  const server = createDownstreamHttpServer(options);
  return listenHttpServer(server, host, port);
}

const isEntrypoint =
  process.argv[1] && path.resolve(process.argv[1]) === __filename;

if (isEntrypoint) {
  const port = Number(process.env.DOWNSTREAM_PORT ?? 4181);
  const host = process.env.DOWNSTREAM_HOST ?? "127.0.0.1";
  const jwksUrl =
    process.env.RPAS_JWKS_URL ??
    `http://${process.env.RPAS_HOST ?? "127.0.0.1"}:${process.env.RPAS_PORT ?? 4180}/.well-known/jwks.json`;
  const handle = await startDownstreamServer({ host, port, jwksUrl });
  console.log(
    `[Downstream] Mutating finance boundary listening at ${handle.url} (JWKS: ${jwksUrl})`
  );
}
