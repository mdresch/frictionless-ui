import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ContractValidationError } from "../src/contracts/jsonGuard.mjs";
import {
  buildRpasAuthorizationDecision,
  evaluateRpasExposureForContext,
  filterCapabilitiesByRpas,
  verifyExecutionBoundary,
} from "../src/runtime/rpasCore.mjs";
import {
  issueSessionToken,
  signDecisionToken,
  verifyDecisionToken,
  verifySessionToken,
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

export const DEV_SESSION_SECRET = "dev-only-idp-session-secret";
export const DEV_DECISION_SECRET = "dev-only-rpas-signing-secret";

const validateManifest = compileRepoSchema(
  "schemas/axr-contract-001/provider-manifest.schema.json"
);
const validateExperience = compileRepoSchema(
  "schemas/axr-contract-001/experience-instance.schema.json"
);
const validateDecision = compileRepoSchema(
  "schemas/axr-contract-001/authorization-decision.schema.json"
);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function evaluateServerPolicy(verifiedSubject, resourceScope, requestedAction, options) {
  if (options.policyMode === "indeterminate_outage") {
    return {
      mode: "indeterminate_outage",
      forceExpiredDecision: options.forceExpiredDecision ?? false,
    };
  }
  if (options.policyMode === "deny") {
    return {
      mode: "deny",
      forceExpiredDecision: options.forceExpiredDecision ?? false,
    };
  }

  const isFinanceReviewer =
    verifiedSubject.subjectId === "user:finance-reviewer-104" &&
    resourceScope.startsWith("urn:fui:finance:invoice:") &&
    ["capture_draft_intent", "approve_invoice_variance", "escalate_exception"].includes(
      requestedAction
    );

  const isAuditor =
    verifiedSubject.subjectId === "user:auditor-201" &&
    resourceScope === "urn:fui:audit:ledger:read" &&
    requestedAction === "query_audit_entries";

  return {
    mode: isFinanceReviewer || isAuditor ? "allow" : "deny",
    forceExpiredDecision: options.forceExpiredDecision ?? false,
  };
}

function extractVerifiedSubject(req, sessionSecret) {
  const authHeader = String(req.headers.authorization ?? "");
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    throw new UnauthorizedError("Missing Bearer session token");
  }
  try {
    return verifySessionToken(match[1].trim(), sessionSecret);
  } catch (err) {
    throw new UnauthorizedError(
      err instanceof Error ? err.message : "Invalid session token"
    );
  }
}

class UnauthorizedError extends Error {
  constructor(message) {
    super(message);
    this.name = "UnauthorizedError";
  }
}

class ForbiddenSubjectMismatchError extends Error {
  constructor(message) {
    super(message);
    this.name = "ForbiddenSubjectMismatchError";
  }
}

function assertNoSubjectSpoof(payload, verifiedSubject) {
  if (!payload.subject) {
    return;
  }
  const claimed = payload.subject;
  if (
    claimed.subjectId !== verifiedSubject.subjectId ||
    claimed.subjectType !== verifiedSubject.subjectType ||
    claimed.assuranceLevel !== verifiedSubject.assuranceLevel
  ) {
    throw new ForbiddenSubjectMismatchError(
      "Caller subject claim does not match verified session token"
    );
  }
}

export function createRpasHttpServer(options = {}) {
  const maxBodyBytes = options.maxBodyBytes ?? 64 * 1024;
  const artificialDelayMs = options.artificialDelayMs ?? 0;
  const corruptedEvaluateBody = options.corruptedEvaluateBody ?? null;
  const sessionSecret = options.sessionSecret ?? DEV_SESSION_SECRET;
  const decisionSecret = options.decisionSecret ?? DEV_DECISION_SECRET;
  const enableDevSessionEndpoint = options.enableDevSessionEndpoint ?? false;

  return http.createServer(async (req, res) => {
    if (handlePreflight(req, res)) {
      return;
    }

    if (req.method === "GET" && req.url === "/healthz") {
      sendJson(res, 200, { status: "ok", service: "rpas-boundary" });
      return;
    }

    if (req.method !== "POST") {
      sendJson(res, 405, { error: "Method not allowed" });
      return;
    }

    try {
      if (artificialDelayMs > 0) {
        await sleep(artificialDelayMs);
      }

      const payload = await readJsonPostBody(req, res, maxBodyBytes);
      if (payload === null) {
        return;
      }

      if (enableDevSessionEndpoint && req.url === "/v1/auth/dev-session") {
        const subject = payload.subject;
        if (
          !subject ||
          typeof subject.subjectId !== "string" ||
          !["human", "service", "delegated_agent"].includes(subject.subjectType) ||
          !["low", "medium", "high"].includes(subject.assuranceLevel)
        ) {
          throw new ContractValidationError("SessionRequest", [
            "Valid subject claims required",
          ]);
        }
        const sessionToken = issueSessionToken(subject, sessionSecret);
        sendJson(res, 200, { sessionToken, subject });
        return;
      }

      if (req.url === "/v1/rpas/verify-execution") {
        assertValid(validateExperience, "ExperienceInstance", payload.experience);
        if (payload.decision !== null && payload.decision !== undefined) {
          assertValid(validateDecision, "AuthorizationDecision", payload.decision);
          try {
            verifyDecisionToken(
              payload.decisionToken,
              payload.decision,
              decisionSecret
            );
          } catch (sigErr) {
            sendJson(res, 403, {
              allowed: false,
              reason: `Invalid or missing RPAS decision signature: ${
                sigErr instanceof Error ? sigErr.message : "verification failed"
              }`,
            });
            return;
          }
        }
        const verdict = verifyExecutionBoundary(payload);
        sendJson(res, verdict.allowed ? 200 : 403, verdict);
        return;
      }

      const verifiedSubject = extractVerifiedSubject(req, sessionSecret);
      assertNoSubjectSpoof(payload, verifiedSubject);

      if (req.url === "/v1/rpas/context-exposure") {
        const result = evaluateRpasExposureForContext(
          verifiedSubject,
          payload.capability,
          payload.rawContext ?? {}
        );
        sendJson(res, 200, result);
        return;
      }

      if (req.url === "/v1/rpas/capability-discovery") {
        assertValid(validateManifest, "ProviderManifest", payload.manifest);
        const serverPolicy = {
          mode: options.policyMode ?? "allow",
          forceExpiredDecision: options.forceExpiredDecision ?? false,
        };
        const result = filterCapabilitiesByRpas(
          payload.manifest,
          verifiedSubject,
          serverPolicy
        );
        sendJson(res, 200, result);
        return;
      }

      if (req.url === "/v1/rpas/evaluate") {
        if (corruptedEvaluateBody !== null) {
          sendJson(res, 200, corruptedEvaluateBody);
          return;
        }
        assertValid(validateExperience, "ExperienceInstance", payload.experience);
        assertValid(validateManifest, "ProviderManifest", payload.manifest);
        const serverPolicy = evaluateServerPolicy(
          verifiedSubject,
          String(payload.resourceScope ?? ""),
          String(payload.requestedAction ?? ""),
          options
        );
        const decision = buildRpasAuthorizationDecision({
          ...payload,
          subject: verifiedSubject,
          policyFixture: serverPolicy,
        });
        assertValid(validateDecision, "AuthorizationDecision", decision);
        const decisionToken = signDecisionToken(decision, decisionSecret);
        sendJson(res, 200, { decision, decisionToken });
        return;
      }

      sendJson(res, 404, { error: "Unknown RPAS endpoint" });
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        sendJson(res, 401, { error: err.message });
        return;
      }
      if (err instanceof ForbiddenSubjectMismatchError) {
        sendJson(res, 403, { error: err.message });
        return;
      }
      if (err instanceof PayloadTooLargeError) {
        sendJson(res, 413, { error: err.message });
        return;
      }
      if (err instanceof ContractValidationError) {
        sendJson(res, 400, { error: err.message, details: err.details });
        return;
      }
      sendJson(res, 500, {
        error: err instanceof Error ? err.message : "RPAS internal failure",
      });
    }
  });
}

export async function startRpasServer(options = {}) {
  const host = options.host ?? "127.0.0.1";
  const port = options.port ?? 0;
  const server = createRpasHttpServer(options);
  return listenHttpServer(server, host, port);
}

const isEntrypoint =
  process.argv[1] && path.resolve(process.argv[1]) === __filename;

if (isEntrypoint) {
  const port = Number(process.env.RPAS_PORT ?? 4180);
  const host = process.env.RPAS_HOST ?? "127.0.0.1";
  const handle = await startRpasServer({
    host,
    port,
    enableDevSessionEndpoint: true,
  });
  console.log(
    `[RPAS] Out-of-process governance boundary listening at ${handle.url}`
  );
}
