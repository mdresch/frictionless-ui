import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseContractJson } from "../src/contracts/jsonGuard.mjs";
import {
  PayloadTooLargeError,
  handlePreflight,
  listenHttpServer,
  readJsonPostBody,
  sendJson,
} from "./httpUtils.mjs";

const __filename = fileURLToPath(import.meta.url);

export const STAGE1_CLASSIFIER_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "intent",
    "candidateCapabilityId",
    "suggestedAction",
    "resourceScope",
    "requiresClarification",
  ],
  properties: {
    intent: {
      type: "object",
      additionalProperties: false,
      required: [
        "intentId",
        "goal",
        "actionClass",
        "interpretationMode",
        "interpretationConfidence",
      ],
      properties: {
        intentId: { type: "string", minLength: 1 },
        goal: { type: "string", minLength: 1 },
        actionClass: {
          type: "string",
          enum: ["read", "draft", "approve", "admin"],
        },
        interpretationMode: {
          type: "string",
          enum: ["probabilistic"],
        },
        interpretationConfidence: {
          type: "number",
          minimum: 0,
          maximum: 1,
        },
      },
    },
    candidateCapabilityId: {
      type: "string",
      enum: [
        "cap.intent.input.dialog",
        "cap.governance.exception-review",
        "cap.audit.trail",
        "cap.fallback.accessible",
      ],
    },
    suggestedAction: { type: "string", minLength: 1 },
    resourceScope: { type: "string", minLength: 1 },
    requiresClarification: { type: "boolean" },
    clarificationReason: { type: "string" },
  },
};

export function classifyWithFixture(requestBody) {
  const goal = String(requestBody?.rawPrompt ?? "").trim();
  if (!goal) {
    return {
      intent: {
        intentId: "intent-empty-clarification",
        goal: "Clarify user objective",
        actionClass: "read",
        interpretationMode: "probabilistic",
        interpretationConfidence: 0.12,
      },
      candidateCapabilityId: "cap.fallback.accessible",
      suggestedAction: "render_fallback",
      resourceScope: "urn:fui:public:fallback",
      requiresClarification: true,
      clarificationReason:
        "Stage 1 proxy received an empty prompt; clarification required.",
    };
  }

  if (/\b(audit|ledger|inspect|history|trail)\b/i.test(goal)) {
    return {
      intent: {
        intentId: "intent-proxy-inspect-audit-ledger",
        goal,
        actionClass: "read",
        interpretationMode: "probabilistic",
        interpretationConfidence: 0.9,
      },
      candidateCapabilityId: "cap.audit.trail",
      suggestedAction: "query_audit_entries",
      resourceScope: "urn:fui:audit:ledger:read",
      requiresClarification: false,
    };
  }

  if (/\b(approve|settle|resolve|variance|exception|invoice)\b/i.test(goal)) {
    return {
      intent: {
        intentId: "intent-proxy-resolve-invoice-variance",
        goal,
        actionClass: "approve",
        interpretationMode: "probabilistic",
        interpretationConfidence: 0.93,
      },
      candidateCapabilityId: "cap.governance.exception-review",
      suggestedAction: "approve_invoice_variance",
      resourceScope: "urn:fui:finance:invoice:4821",
      requiresClarification: false,
    };
  }

  if (/\b(draft|note|capture|comment)\b/i.test(goal)) {
    return {
      intent: {
        intentId: "intent-proxy-capture-draft-note",
        goal,
        actionClass: "draft",
        interpretationMode: "probabilistic",
        interpretationConfidence: 0.86,
      },
      candidateCapabilityId: "cap.intent.input.dialog",
      suggestedAction: "capture_draft_intent",
      resourceScope: "urn:fui:finance:invoice:draft",
      requiresClarification: false,
    };
  }

  return {
    intent: {
      intentId: "intent-proxy-ambiguous-clarification",
      goal,
      actionClass: "read",
      interpretationMode: "probabilistic",
      interpretationConfidence: 0.31,
    },
    candidateCapabilityId: "cap.fallback.accessible",
    suggestedAction: "render_fallback",
    resourceScope: "urn:fui:public:fallback",
    requiresClarification: true,
    clarificationReason:
      "Probabilistic proxy confidence below threshold (0.31 < 0.65); clarification required before RPAS capability grant.",
  };
}

function buildSystemInstruction(requestBody) {
  const allowedCaps = Array.isArray(requestBody?.allowedCapabilityIds)
    ? requestBody.allowedCapabilityIds.join(", ")
    : "cap.intent.input.dialog, cap.governance.exception-review, cap.audit.trail, cap.fallback.accessible";
  const allowedActions = Array.isArray(requestBody?.allowedActionClasses)
    ? requestBody.allowedActionClasses.join(", ")
    : "read, draft, approve, admin";
  return [
    "You are an untrusted Stage 1 probabilistic intent classifier for AXR.",
    "Map the user prompt strictly into the requested JSON schema without inventing permissions, tokens, roles, or grants.",
    `Allowed candidateCapabilityId values: ${allowedCaps}.`,
    `Allowed actionClass values: ${allowedActions}.`,
    "Always set intent.interpretationMode to 'probabilistic'.",
  ].join(" ");
}

export async function classifyWithOpenAiCompatible(options) {
  const {
    requestBody,
    endpointUrl,
    apiKey,
    model = "gpt-4o-mini",
    timeoutMs = 5000,
    fetchFn = globalThis.fetch,
    signal,
  } = options;

  const combinedSignal = signal
    ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)])
    : AbortSignal.timeout(timeoutMs);

  const response = await fetchFn(endpointUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
    },
    body: JSON.stringify({
      model: requestBody?.model || model,
      temperature: 0,
      messages: [
        { role: "system", content: buildSystemInstruction(requestBody) },
        { role: "user", content: String(requestBody?.rawPrompt ?? "") },
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "ParsedStage1Intent",
          strict: true,
          schema: STAGE1_CLASSIFIER_JSON_SCHEMA,
        },
      },
    }),
    signal: combinedSignal,
  });

  if (!response.ok) {
    throw new Error(`OpenAI-compatible upstream returned HTTP ${response.status}`);
  }
  const rawEnvelope = await response.text();
  const envelope = parseContractJson(rawEnvelope);
  const content = envelope?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) {
    throw new Error("OpenAI-compatible upstream omitted JSON message content");
  }
  return parseContractJson(content);
}

export async function classifyWithGemini(options) {
  const {
    requestBody,
    apiKey,
    model = "gemini-2.5-flash",
    baseUrl = "https://generativelanguage.googleapis.com/v1beta",
    timeoutMs = 5000,
    fetchFn = globalThis.fetch,
    signal,
  } = options;

  if (!apiKey) {
    throw new Error("Gemini Stage 1 proxy mode requires STAGE1_GEMINI_API_KEY");
  }
  const targetModel = requestBody?.model || model;
  const endpointUrl = `${baseUrl.replace(/\/$/, "")}/models/${encodeURIComponent(
    targetModel
  )}:generateContent`;
  const combinedSignal = signal
    ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)])
    : AbortSignal.timeout(timeoutMs);

  const response = await fetchFn(endpointUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: buildSystemInstruction(requestBody) }],
      },
      contents: [
        {
          role: "user",
          parts: [{ text: String(requestBody?.rawPrompt ?? "") }],
        },
      ],
      generationConfig: {
        temperature: 0,
        responseMimeType: "application/json",
        responseSchema: STAGE1_CLASSIFIER_JSON_SCHEMA,
      },
    }),
    signal: combinedSignal,
  });

  if (!response.ok) {
    throw new Error(`Gemini upstream returned HTTP ${response.status}`);
  }
  const rawEnvelope = await response.text();
  const envelope = parseContractJson(rawEnvelope);
  const textPart = envelope?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (typeof textPart !== "string" || !textPart.trim()) {
    throw new Error("Gemini upstream omitted structured JSON candidate text");
  }
  return parseContractJson(textPart);
}

function resolveUpstreamMode(options, env = process.env) {
  if (options.mode) {
    return options.mode;
  }
  if (options.openAiUrl || env.STAGE1_LLM_API_URL?.trim()) {
    return "openai";
  }
  if (options.geminiApiKey || env.STAGE1_GEMINI_API_KEY?.trim()) {
    return "gemini";
  }
  return "fixture";
}

async function delayWithAbort(ms, signal) {
  if (ms <= 0) {
    return;
  }
  await new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new Error("Request aborted"));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason ?? new Error("Request aborted"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * Companion Stage 1 HTTP Proxy server providing CORS headers and strict JSON-schema
 * forwarding to OpenAI-compatible or Gemini APIs (or deterministic non-authoritative fixtures).
 */
export function createStage1ClassifierProxyServer(options = {}) {
  const env = options.env ?? process.env;
  const maxBodyBytes = options.maxBodyBytes ?? 64 * 1024;
  const mode = resolveUpstreamMode(options, env);
  const timeoutMs =
    options.timeoutMs ?? Number(env.STAGE1_PROXY_TIMEOUT_MS ?? 5000);
  const openAiUrl = options.openAiUrl ?? env.STAGE1_LLM_API_URL?.trim();
  const openAiApiKey = options.openAiApiKey ?? env.STAGE1_LLM_API_KEY?.trim();
  const openAiModel = options.openAiModel ?? env.STAGE1_LLM_MODEL?.trim();
  const geminiApiKey =
    options.geminiApiKey ?? env.STAGE1_GEMINI_API_KEY?.trim();
  const geminiModel = options.geminiModel ?? env.STAGE1_GEMINI_MODEL?.trim();
  const geminiBaseUrl =
    options.geminiBaseUrl ?? env.STAGE1_GEMINI_BASE_URL?.trim();

  let delayMs = options.delayMs ?? 0;
  let forceStatus = options.forceStatus ?? null;
  let forceRawBody = options.forceRawBody ?? null;
  const fetchFn = options.fetchFn ?? globalThis.fetch;

  const server = http.createServer(async (req, res) => {
    if (handlePreflight(req, res)) {
      return;
    }

    if (req.method === "GET" && req.url === "/healthz") {
      sendJson(res, 200, {
        status: "ok",
        service: "stage1-classifier-proxy",
        mode,
      });
      return;
    }

    if (req.method !== "POST") {
      sendJson(res, 405, { error: "Method not allowed" });
      return;
    }

    if (req.url !== "/v1/stage1/classify") {
      sendJson(res, 404, { error: "Unknown classifier proxy endpoint" });
      return;
    }

    const abortController = new AbortController();
    req.on("close", () => {
      if (!res.writableEnded) {
        abortController.abort(new Error("Client closed Stage 1 proxy request"));
      }
    });

    try {
      const payload = await readJsonPostBody(req, res, maxBodyBytes);
      if (payload === null) {
        return;
      }

      if (delayMs > 0) {
        await delayWithAbort(delayMs, abortController.signal);
      }

      if (forceRawBody !== null) {
        res.writeHead(forceStatus ?? 200, {
          "Content-Type": "application/json; charset=utf-8",
          "Access-Control-Allow-Origin": "*",
        });
        res.end(forceRawBody);
        return;
      }

      if (forceStatus !== null) {
        sendJson(res, forceStatus, {
          error: `Stage 1 proxy configured with forced HTTP ${forceStatus}`,
        });
        return;
      }

      if (typeof payload.rawPrompt !== "string") {
        sendJson(res, 400, { error: "Expected string 'rawPrompt'" });
        return;
      }

      let result;
      if (options.customClassifier) {
        result = await options.customClassifier(payload, {
          signal: abortController.signal,
        });
      } else if (mode === "openai") {
        if (!openAiUrl) {
          sendJson(res, 500, {
            error: "OpenAI mode requires STAGE1_LLM_API_URL",
          });
          return;
        }
        result = await classifyWithOpenAiCompatible({
          requestBody: payload,
          endpointUrl: openAiUrl,
          apiKey: openAiApiKey,
          model: openAiModel,
          timeoutMs,
          fetchFn,
          signal: abortController.signal,
        });
      } else if (mode === "gemini") {
        result = await classifyWithGemini({
          requestBody: payload,
          apiKey: geminiApiKey,
          model: geminiModel,
          baseUrl: geminiBaseUrl,
          timeoutMs,
          fetchFn,
          signal: abortController.signal,
        });
      } else {
        result = classifyWithFixture(payload);
      }

      sendJson(res, 200, result);
    } catch (err) {
      if (abortController.signal.aborted || res.writableEnded) {
        return;
      }
      if (err instanceof PayloadTooLargeError) {
        sendJson(res, 413, { error: err.message });
        return;
      }
      const isTimeout =
        err instanceof Error &&
        (err.name === "TimeoutError" || err.name === "AbortError");
      sendJson(res, isTimeout ? 504 : 502, {
        error: err instanceof Error ? err.message : "Stage 1 proxy error",
      });
    }
  });

  server.setFaultConfig = (cfg = {}) => {
    delayMs = "delayMs" in cfg ? cfg.delayMs : delayMs;
    forceStatus = "forceStatus" in cfg ? cfg.forceStatus : forceStatus;
    forceRawBody = "forceRawBody" in cfg ? cfg.forceRawBody : forceRawBody;
  };
  server.proxyMode = mode;
  return server;
}

export async function startStage1ClassifierProxyServer(options = {}) {
  const host = options.host ?? "127.0.0.1";
  const port = options.port ?? 0;
  const server = createStage1ClassifierProxyServer(options);
  const handle = await listenHttpServer(server, host, port);
  return {
    ...handle,
    mode: server.proxyMode,
    classifyUrl: `${handle.url}/v1/stage1/classify`,
    setFaultConfig: server.setFaultConfig,
  };
}

const isEntrypoint =
  process.argv[1] && path.resolve(process.argv[1]) === __filename;

if (isEntrypoint) {
  const port = Number(process.env.STAGE1_PROXY_PORT ?? 4182);
  const host = process.env.STAGE1_PROXY_HOST ?? "127.0.0.1";
  const handle = await startStage1ClassifierProxyServer({ host, port });
  console.log(
    `[Stage1Proxy] Untrusted Stage 1 JSON-schema proxy listening at ${handle.classifyUrl} (mode=${handle.mode})`
  );
}
