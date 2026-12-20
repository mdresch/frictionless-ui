import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import {
  ContractValidationError,
  parseContractJson,
} from "../src/contracts/jsonGuard.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../..");

const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);

export function loadRepoSchemaJson(relPath) {
  return JSON.parse(
    fs.readFileSync(path.resolve(repoRoot, relPath), "utf8")
  );
}

export function compileCustomSchema(schema) {
  if (schema.$id) {
    const existing = ajv.getSchema(schema.$id);
    if (existing) {
      return existing;
    }
  }
  return ajv.compile(schema);
}

export function compileRepoSchema(relPath) {
  return compileCustomSchema(loadRepoSchemaJson(relPath));
}

export function assertValid(validator, label, value) {
  if (!validator(value)) {
    const details = (validator.errors ?? []).map(
      (err) => `${err.instancePath || "/"} ${err.message ?? "invalid"}`
    );
    throw new ContractValidationError(label, details);
  }
}

export class PayloadTooLargeError extends Error {
  constructor(maxBytes) {
    super(`Payload exceeds maxBodyBytes limit (${maxBytes} bytes)`);
    this.name = "PayloadTooLargeError";
  }
}

export function sendJson(res, statusCode, body) {
  const raw = typeof body === "string" ? body : JSON.stringify(body);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
  });
  res.end(raw);
}

export function handlePreflight(req, res) {
  if (req.method !== "OPTIONS") {
    return false;
  }
  res.writeHead(204, {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
  });
  res.end();
  return true;
}

export async function readJsonPostBody(req, res, maxBodyBytes) {
  const contentType = String(req.headers["content-type"] ?? "");
  const mediaType = contentType.split(";")[0].trim().toLowerCase();
  if (mediaType !== "application/json") {
    sendJson(res, 415, {
      error: "Unsupported Media Type: expected application/json",
    });
    return null;
  }

  const contentLength = Number(req.headers["content-length"] ?? 0);
  if (Number.isFinite(contentLength) && contentLength > maxBodyBytes) {
    sendJson(res, 413, {
      error: `Payload exceeds maxBodyBytes limit (${maxBodyBytes} bytes)`,
    });
    return null;
  }

  const chunks = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    totalBytes += chunk.length;
    if (totalBytes > maxBodyBytes) {
      throw new PayloadTooLargeError(maxBodyBytes);
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  const payload = parseContractJson(raw);
  if (!payload || typeof payload !== "object") {
    throw new ContractValidationError("RequestBody", ["Expected JSON object"]);
  }
  return payload;
}

export function listenHttpServer(server, host, port) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      const addr = server.address();
      const actualPort = typeof addr === "object" && addr ? addr.port : port;
      resolve({
        url: `http://${host}:${actualPort}`,
        close: () =>
          new Promise((closeResolve, closeReject) => {
            server.closeAllConnections?.();
            server.close((err) => (err ? closeReject(err) : closeResolve()));
          }),
      });
    });
  });
}

export async function startStaticJwksServer(initialKeys = [], options = {}) {
  const host = options.host ?? "127.0.0.1";
  const port = options.port ?? 0;
  let keys = [...initialKeys];
  let statusCode = options.statusCode ?? 200;
  let corruptBody = options.corruptBody ?? null;

  const server = http.createServer((req, res) => {
    if (handlePreflight(req, res)) {
      return;
    }
    if (req.method === "GET" && req.url === "/.well-known/jwks.json") {
      if (statusCode !== 200) {
        sendJson(res, statusCode, { error: "JWKS error" });
        return;
      }
      if (corruptBody !== null) {
        sendJson(res, 200, corruptBody);
        return;
      }
      sendJson(res, 200, { keys });
      return;
    }
    sendJson(res, 404, { error: "Not found" });
  });

  const handle = await listenHttpServer(server, host, port);
  return {
    ...handle,
    jwksUrl: `${handle.url}/.well-known/jwks.json`,
    setKeys(nextKeys) {
      keys = [...nextKeys];
    },
    setStatusCode(code) {
      statusCode = code;
    },
    setCorruptBody(body) {
      corruptBody = body;
    },
  };
}

export async function startStaticClassifierServer(initialHandler, options = {}) {
  const host = options.host ?? "127.0.0.1";
  const port = options.port ?? 0;
  let handler = initialHandler;
  const requests = [];

  const server = http.createServer(async (req, res) => {
    if (handlePreflight(req, res)) {
      return;
    }
    if (req.method === "POST" && req.url === "/v1/stage1/classify") {
      const chunks = [];
      for await (const chunk of req) {
        chunks.push(chunk);
      }
      const rawText = Buffer.concat(chunks).toString("utf8");
      let body = null;
      try {
        body = JSON.parse(rawText);
      } catch {
        body = rawText;
      }
      requests.push({ headers: { ...req.headers }, body });
      const result = await handler({ headers: req.headers, body });
      const status = result.status ?? 200;
      const contentType =
        result.contentType ?? "application/json; charset=utf-8";
      const responseText =
        typeof result.rawBody === "string"
          ? result.rawBody
          : JSON.stringify(result.json ?? {});
      res.writeHead(status, {
        "Content-Type": contentType,
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Authorization, Content-Type",
      });
      res.end(responseText);
      return;
    }
    sendJson(res, 404, { error: "Not found" });
  });

  const handle = await listenHttpServer(server, host, port);
  return {
    ...handle,
    classifyUrl: `${handle.url}/v1/stage1/classify`,
    requests,
    setHandler(nextHandler) {
      handler = nextHandler;
    },
  };
}
