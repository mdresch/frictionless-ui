import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import {
  ContractValidationError,
  parseContractJson,
} from "../src/contracts/jsonGuard.mjs";
import {
  buildRpasAuthorizationDecision,
  evaluateRpasExposureForContext,
  filterCapabilitiesByRpas,
  verifyExecutionBoundary,
} from "../src/runtime/rpasCore.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "../../..");

function loadSchema(relPath) {
  return JSON.parse(
    fs.readFileSync(path.resolve(repoRoot, relPath), "utf8")
  );
}

const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);

const validateManifest = ajv.compile(
  loadSchema("schemas/axr-contract-001/provider-manifest.schema.json")
);
const validateExperience = ajv.compile(
  loadSchema("schemas/axr-contract-001/experience-instance.schema.json")
);
const validateDecision = ajv.compile(
  loadSchema("schemas/axr-contract-001/authorization-decision.schema.json")
);

function assertValid(validator, label, value) {
  if (!validator(value)) {
    const details = (validator.errors ?? []).map(
      (err) => `${err.instancePath || "/"} ${err.message ?? "invalid"}`
    );
    throw new ContractValidationError(label, details);
  }
}

function sendJson(res, statusCode, body) {
  const raw = typeof body === "string" ? body : JSON.stringify(body);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(raw);
}

class PayloadTooLargeError extends Error {
  constructor(maxBytes) {
    super(`Payload exceeds maxBodyBytes limit (${maxBytes} bytes)`);
    this.name = "PayloadTooLargeError";
  }
}

async function readBody(req, maxBodyBytes) {
  const chunks = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    totalBytes += chunk.length;
    if (totalBytes > maxBodyBytes) {
      throw new PayloadTooLargeError(maxBodyBytes);
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createRpasHttpServer(options = {}) {
  const maxBodyBytes = options.maxBodyBytes ?? 64 * 1024;
  const artificialDelayMs = options.artificialDelayMs ?? 0;
  const corruptedEvaluateBody = options.corruptedEvaluateBody ?? null;

  return http.createServer(async (req, res) => {
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      });
      res.end();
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

    const contentType = String(req.headers["content-type"] ?? "");
    const mediaType = contentType.split(";")[0].trim().toLowerCase();
    if (mediaType !== "application/json") {
      sendJson(res, 415, {
        error: "Unsupported Media Type: expected application/json",
      });
      return;
    }

    const contentLength = Number(req.headers["content-length"] ?? 0);
    if (Number.isFinite(contentLength) && contentLength > maxBodyBytes) {
      sendJson(res, 413, {
        error: `Payload exceeds maxBodyBytes limit (${maxBodyBytes} bytes)`,
      });
      return;
    }

    try {
      if (artificialDelayMs > 0) {
        await sleep(artificialDelayMs);
      }

      const raw = await readBody(req, maxBodyBytes);
      const payload = parseContractJson(raw);

      if (!payload || typeof payload !== "object") {
        throw new ContractValidationError("RequestBody", [
          "Expected JSON object",
        ]);
      }

      if (req.url === "/v1/rpas/context-exposure") {
        const result = evaluateRpasExposureForContext(
          payload.subject,
          payload.capability,
          payload.rawContext ?? {}
        );
        sendJson(res, 200, result);
        return;
      }

      if (req.url === "/v1/rpas/capability-discovery") {
        assertValid(validateManifest, "ProviderManifest", payload.manifest);
        const result = filterCapabilitiesByRpas(
          payload.manifest,
          payload.subject,
          payload.policyFixture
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
        const decision = buildRpasAuthorizationDecision(payload);
        assertValid(validateDecision, "AuthorizationDecision", decision);
        sendJson(res, 200, decision);
        return;
      }

      if (req.url === "/v1/rpas/verify-execution") {
        assertValid(validateExperience, "ExperienceInstance", payload.experience);
        if (payload.decision !== null && payload.decision !== undefined) {
          assertValid(validateDecision, "AuthorizationDecision", payload.decision);
        }
        const verdict = verifyExecutionBoundary(payload);
        sendJson(res, verdict.allowed ? 200 : 403, verdict);
        return;
      }

      sendJson(res, 404, { error: "Unknown RPAS endpoint" });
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
        error: err instanceof Error ? err.message : "RPAS internal failure",
      });
    }
  });
}

export async function startRpasServer(options = {}) {
  const host = options.host ?? "127.0.0.1";
  const port = options.port ?? 0;
  const server = createRpasHttpServer(options);

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, resolve);
  });

  const addr = server.address();
  const actualPort = typeof addr === "object" && addr ? addr.port : port;
  const url = `http://${host}:${actualPort}`;

  return {
    url,
    close: () =>
      new Promise((resolve, reject) => {
        server.closeAllConnections?.();
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

const isEntrypoint =
  process.argv[1] && path.resolve(process.argv[1]) === __filename;

if (isEntrypoint) {
  const port = Number(process.env.RPAS_PORT ?? 4180);
  const host = process.env.RPAS_HOST ?? "127.0.0.1";
  const handle = await startRpasServer({ host, port });
  console.log(`[RPAS] Out-of-process governance boundary listening at ${handle.url}`);
}
