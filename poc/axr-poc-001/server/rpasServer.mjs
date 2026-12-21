import crypto from "node:crypto";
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
  createOidcSessionVerifier,
  generateDecisionKeyPair,
  issueSessionToken,
  parseJwtEnvelope,
  parsePublicEd25519Jwk,
  signDecisionToken,
  verifyDecisionToken,
  verifySessionToken,
} from "./cryptoTokens.mjs";
import {
  createDurableCheckpointStore,
  resolveCheckpointStoreFromEnv,
} from "./durableCheckpointStore.mjs";
import {
  PayloadTooLargeError,
  assertValid,
  compileCustomSchema,
  compileRepoSchema,
  handlePreflight,
  listenHttpServer,
  loadRepoSchemaJson,
  readJsonPostBody,
  sendJson,
} from "./httpUtils.mjs";

const __filename = fileURLToPath(import.meta.url);

export const DEV_SESSION_SECRET = "dev-only-idp-session-secret";

const rawManifestSchema = loadRepoSchemaJson(
  "schemas/axr-contract-001/provider-manifest.schema.json"
);
const rawExperienceSchema = loadRepoSchemaJson(
  "schemas/axr-contract-001/experience-instance.schema.json"
);
const rawDecisionSchema = loadRepoSchemaJson(
  "schemas/axr-contract-001/authorization-decision.schema.json"
);

const validateManifest = compileRepoSchema(
  "schemas/axr-contract-001/provider-manifest.schema.json"
);
const validateExperience = compileRepoSchema(
  "schemas/axr-contract-001/experience-instance.schema.json"
);
const validateDecision = compileRepoSchema(
  "schemas/axr-contract-001/authorization-decision.schema.json"
);
const validateContextExposureRequest = compileCustomSchema({
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: "https://fui.architecture/schemas/derived/context-exposure-request.schema.json",
  type: "object",
  additionalProperties: false,
  required: ["subject", "capability", "rawContext"],
  properties: {
    subject: rawDecisionSchema.properties.subject,
    capability: rawManifestSchema.properties.capabilities.items,
    rawContext: { type: "object" },
  },
});
const validateContextExposureResponse = compileCustomSchema({
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: "https://fui.architecture/schemas/derived/context-exposure-response.schema.json",
  $defs: rawExperienceSchema.$defs,
  type: "object",
  additionalProperties: false,
  required: ["clearedContext", "redactedFields"],
  properties: {
    clearedContext: { $ref: "#/$defs/nonSensitiveObject" },
    redactedFields: {
      type: "array",
      items: { type: "string", minLength: 1 },
    },
  },
});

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

async function extractVerifiedSubject(req, authConfig) {
  const authHeader = String(req.headers.authorization ?? "");
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    throw new UnauthorizedError("Missing Bearer session token");
  }
  const token = match[1].trim();
  const allowedAlgs = authConfig.allowDevSessionAuth
    ? ["EdDSA", "RS256", "HS256"]
    : ["EdDSA", "RS256"];

  let envelope;
  try {
    envelope = parseJwtEnvelope(token, allowedAlgs, ["JWT", "at+jwt", "AXR"]);
  } catch (err) {
    throw new UnauthorizedError(
      err instanceof Error ? err.message : "Invalid Bearer token header"
    );
  }

  try {
    if (envelope.alg === "HS256") {
      if (!authConfig.allowDevSessionAuth || !authConfig.sessionSecret) {
        throw new Error("Dev HS256 session authentication is disabled");
      }
      return verifySessionToken(token, authConfig.sessionSecret);
    }

    if (!authConfig.oidcVerifier) {
      throw new Error("OIDC session verifier is not configured");
    }
    return await authConfig.oidcVerifier.verifySessionTokenAsync(token);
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
  const corruptJwksBody = options.corruptJwksBody ?? null;
  const jwksStatusCode = options.jwksStatusCode ?? 200;
  const jwksDelayMs = options.jwksDelayMs ?? 0;
  const runtimeEnv = options.nodeEnv ?? process.env.NODE_ENV;
  const isProduction = runtimeEnv === "production";
  const sessionSecret = options.sessionSecret ?? DEV_SESSION_SECRET;
  const devSessionMintEnabled =
    !isProduction && (options.enableDevSessionEndpoint ?? false);
  const oidcVerifier = options.oidc
    ? createOidcSessionVerifier(options.oidc)
    : null;
  const allowDevSessionAuth =
    !isProduction && (options.allowDevSessionAuth ?? !oidcVerifier);
  const authConfig = {
    oidcVerifier,
    allowDevSessionAuth,
    sessionSecret,
  };
  const checkpointStore =
    options.checkpointStore ??
    createDurableCheckpointStore({
      dbPath: options.checkpointDbPath ?? null,
      filePath: options.checkpointFilePath ?? null,
    });

  let activeKeyPair = options.decisionKeyPair ?? generateDecisionKeyPair();
  const serverInstanceId = crypto.randomBytes(4).toString("hex");
  let issuedDecisionSeq = 0;
  const publicKeyRing = new Map([[activeKeyPair.kid, activeKeyPair.publicJwk]]);
  if (Array.isArray(options.extraPublicJwks)) {
    for (const rawJwk of options.extraPublicJwks) {
      const parsed = parsePublicEd25519Jwk(rawJwk);
      if (parsed) {
        publicKeyRing.set(parsed.kid, parsed.publicJwk);
      }
    }
  }

  function rotateDecisionKey(nextKeyPair = generateDecisionKeyPair(), rotateOptions = {}) {
    const retainPrevious = rotateOptions.retainPrevious ?? true;
    if (!retainPrevious) {
      publicKeyRing.clear();
    }
    activeKeyPair = nextKeyPair;
    publicKeyRing.set(activeKeyPair.kid, activeKeyPair.publicJwk);
    return {
      kid: activeKeyPair.kid,
      publicJwk: activeKeyPair.publicJwk,
    };
  }

  const server = http.createServer(async (req, res) => {
    if (handlePreflight(req, res)) {
      return;
    }

    if (req.method === "GET" && req.url === "/healthz") {
      sendJson(res, 200, { status: "ok", service: "rpas-boundary" });
      return;
    }

    if (req.method === "GET" && req.url === "/.well-known/jwks.json") {
      if (jwksDelayMs > 0) {
        await sleep(jwksDelayMs);
      }
      if (jwksStatusCode !== 200) {
        sendJson(res, jwksStatusCode, { error: "RPAS JWKS temporarily unavailable" });
        return;
      }
      if (corruptJwksBody !== null) {
        sendJson(res, 200, corruptJwksBody);
        return;
      }
      sendJson(res, 200, { keys: Array.from(publicKeyRing.values()) });
      return;
    }

    if (
      req.method === "GET" &&
      req.url &&
      req.url.startsWith("/v1/axr/checkpoints/")
    ) {
      try {
        await extractVerifiedSubject(req, authConfig);
        const ref = decodeURIComponent(
          req.url.slice("/v1/axr/checkpoints/".length)
        );
        const entry = await checkpointStore.getCheckpoint(ref);
        if (!entry) {
          sendJson(res, 404, { error: `Checkpoint '${ref}' not found` });
          return;
        }
        sendJson(res, 200, entry);
      } catch (err) {
        if (err instanceof UnauthorizedError) {
          sendJson(res, 401, { error: err.message });
          return;
        }
        sendJson(res, 500, {
          error: err instanceof Error ? err.message : "Checkpoint read failed",
        });
      }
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

      if (req.url === "/v1/auth/dev-session" && !devSessionMintEnabled) {
        sendJson(res, 403, {
          error:
            "Dev session endpoint is disabled outside explicit non-production opt-in",
        });
        return;
      }

      const payload = await readJsonPostBody(req, res, maxBodyBytes);
      if (payload === null) {
        return;
      }

      if (req.url === "/v1/auth/dev-session") {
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
              Array.from(publicKeyRing.values())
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

      const verifiedSubject = await extractVerifiedSubject(req, authConfig);
      assertNoSubjectSpoof(payload, verifiedSubject);

      if (req.url === "/v1/axr/checkpoints") {
        const saved = await checkpointStore.saveCheckpoint(payload);
        sendJson(res, 201, saved);
        return;
      }

      if (req.url === "/v1/rpas/context-exposure") {
        assertValid(
          validateContextExposureRequest,
          "ContextExposureRequest",
          payload
        );
        const result = evaluateRpasExposureForContext(
          verifiedSubject,
          payload.capability,
          payload.rawContext
        );
        assertValid(
          validateContextExposureResponse,
          "ContextExposureResponse",
          result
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
        issuedDecisionSeq += 1;
        decision.decisionId = `${decision.decisionId}-${serverInstanceId}-r${issuedDecisionSeq}`;
        assertValid(validateDecision, "AuthorizationDecision", decision);
        const decisionToken = signDecisionToken(decision, activeKeyPair);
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

  server.rotateDecisionKey = rotateDecisionKey;
  server.getPublicJwks = () => ({ keys: Array.from(publicKeyRing.values()) });
  server.closeStore = () => checkpointStore.close?.();
  return server;
}

export async function startRpasServer(options = {}) {
  const host = options.host ?? "127.0.0.1";
  const port = options.port ?? 0;
  const server = createRpasHttpServer(options);
  const handle = await listenHttpServer(server, host, port);
  return {
    ...handle,
    async close() {
      await handle.close();
      await server.closeStore?.();
    },
    rotateDecisionKey: server.rotateDecisionKey,
    getPublicJwks: server.getPublicJwks,
  };
}

const isEntrypoint =
  process.argv[1] && path.resolve(process.argv[1]) === __filename;

if (isEntrypoint) {
  const isProduction = process.env.NODE_ENV === "production";
  const allowDevSession =
    !isProduction &&
    (process.env.AXR_ALLOW_DEV_SESSION === "1" ||
      process.argv.includes("--allow-dev-session"));
  const oidcIssuer = process.env.OIDC_ISSUER?.trim();
  const oidcAudience = process.env.OIDC_AUDIENCE?.trim();
  const oidcJwksUrl = process.env.OIDC_JWKS_URL?.trim() || undefined;
  const oidcAllowedJwksOrigins = process.env.OIDC_ALLOWED_JWKS_ORIGINS
    ? process.env.OIDC_ALLOWED_JWKS_ORIGINS.split(",")
        .map((v) => v.trim())
        .filter(Boolean)
    : undefined;
  const oidc =
    oidcIssuer && oidcAudience
      ? {
          issuer: oidcIssuer,
          audience: oidcAudience,
          ...(oidcJwksUrl ? { jwksUrl: oidcJwksUrl } : {}),
          ...(oidcAllowedJwksOrigins?.length
            ? { allowedJwksOrigins: oidcAllowedJwksOrigins }
            : {}),
        }
      : undefined;
  const port = Number(process.env.RPAS_PORT ?? 4180);
  const host = process.env.RPAS_HOST ?? "127.0.0.1";
  const checkpointFilePath = process.env.AXR_CHECKPOINT_FILE;
  const checkpointDbPath = checkpointFilePath
    ? null
    : process.env.AXR_CHECKPOINT_DB ??
      path.resolve(
        path.dirname(__filename),
        "../.axr-runtime/rpas-checkpoints.sqlite"
      );
  const checkpointStore = await resolveCheckpointStoreFromEnv({
    env: process.env,
    dbPath: checkpointDbPath,
    filePath: checkpointFilePath,
  });
  const handle = await startRpasServer({
    host,
    port,
    oidc,
    enableDevSessionEndpoint: allowDevSession,
    allowDevSessionAuth: allowDevSession,
    checkpointStore,
    checkpointDbPath,
    checkpointFilePath,
  });
  console.log(
    `[RPAS] Out-of-process governance boundary listening at ${handle.url} (oidc=${Boolean(oidc)}, devSessionEndpoint=${allowDevSession}, checkpointBackend=${checkpointStore.backend ?? "sqlite"})`
  );
}
