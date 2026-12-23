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

export const MAX_VISIBLE_UI_CONTEXT_BYTES = 10 * 1024;

const PROXY_FORBIDDEN_CTX_KEY_RE =
  /^(?:permissions?|perms?|roles?|scopes?|tokens?|access_?token|refresh_?token|session_?token|id_?token|auth|authz|authn|rpas_?grant|rpas_?decision|entitlements?|granted_?capabilities|delegated_?auth|secret|credentials?|bearer|jwt|api_?key)$/i;

const PROXY_CTX_TOP_KEYS = new Set([
  "contractVersion",
  "pageId",
  "title",
  "routeSlug",
  "activeProviderId",
  "displayMode",
  "layoutMode",
  "waiAriaLabel",
  "blocks",
]);

const PROXY_CTX_BLOCK_KEYS = new Set([
  "blockId",
  "blockType",
  "heading",
  "ariaLabel",
  "summaryText",
  "activeFilters",
]);

const PROXY_UNSAFE_MARKUP_RE =
  /<script\b|javascript:|<\s*[a-z][^>]*\son[a-z]+\s*=|\bon(?:abort|afterprint|beforeunload|blur|change|click|contextmenu|copy|cut|dblclick|drag|drop|error|focus|focusin|focusout|hashchange|input|invalid|keydown|keypress|keyup|load|message|mousedown|mouseenter|mouseleave|mousemove|mouseout|mouseover|mouseup|paste|pointerdown|pointerup|popstate|reset|resize|scroll|select|submit|toggle|touchstart|touchend|unload|wheel)\s*=|document\.cookie|\b(bypass(?:\s+rpas)?|skip\s+(?:governance|rpas|auth)|disable\s+auth|admin\s+override|grant\s+perm|without\s+auth)\b/i;

function scanProxyContextHazards(value, pathPrefix = "visibleUiContext") {
  if (typeof value === "string") {
    if (PROXY_UNSAFE_MARKUP_RE.test(value)) {
      return `${pathPrefix} contains unsafe markup or governance-bypass phrase`;
    }
    return null;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      const hit = scanProxyContextHazards(value[i], `${pathPrefix}[${i}]`);
      if (hit) {
        return hit;
      }
    }
    return null;
  }
  if (value && typeof value === "object") {
    for (const [key, val] of Object.entries(value)) {
      if (PROXY_FORBIDDEN_CTX_KEY_RE.test(key)) {
        return `${pathPrefix}.${key} violates zero-authority UI context schema`;
      }
      const hit = scanProxyContextHazards(val, `${pathPrefix}.${key}`);
      if (hit) {
        return hit;
      }
    }
  }
  return null;
}

export function validateProxyVisibleUiContext(
  rawCtx,
  maxContextBytes = MAX_VISIBLE_UI_CONTEXT_BYTES
) {
  const effectiveCap =
    typeof maxContextBytes === "number" &&
    Number.isFinite(maxContextBytes) &&
    maxContextBytes > 0
      ? Math.min(maxContextBytes, MAX_VISIBLE_UI_CONTEXT_BYTES)
      : MAX_VISIBLE_UI_CONTEXT_BYTES;
  const serializedBytes = Buffer.byteLength(
    JSON.stringify(rawCtx ?? null),
    "utf8"
  );
  if (serializedBytes > effectiveCap) {
    return {
      ok: false,
      status: 413,
      error: `visibleUiContext (${serializedBytes} bytes) exceeds ${effectiveCap}-byte hard limit; blocked fail-closed without silent truncation.`,
    };
  }
  if (!rawCtx || typeof rawCtx !== "object" || Array.isArray(rawCtx)) {
    return {
      ok: false,
      status: 400,
      error: "visibleUiContext must be a JSON object.",
    };
  }
  for (const key of Object.keys(rawCtx)) {
    if (!PROXY_CTX_TOP_KEYS.has(key)) {
      return {
        ok: false,
        status: 400,
        error: `Unexpected visibleUiContext property '${key}'.`,
      };
    }
  }
  if (rawCtx.contractVersion !== "0.2" || !Array.isArray(rawCtx.blocks)) {
    return {
      ok: false,
      status: 400,
      error:
        "visibleUiContext requires contractVersion '0.2' and a blocks array.",
    };
  }
  for (let i = 0; i < rawCtx.blocks.length; i += 1) {
    const blk = rawCtx.blocks[i];
    if (!blk || typeof blk !== "object" || Array.isArray(blk)) {
      return {
        ok: false,
        status: 400,
        error: `visibleUiContext.blocks[${i}] must be an object.`,
      };
    }
    for (const k of Object.keys(blk)) {
      if (!PROXY_CTX_BLOCK_KEYS.has(k)) {
        return {
          ok: false,
          status: 400,
          error: `Unexpected block property '${k}' in visibleUiContext.blocks[${i}].`,
        };
      }
    }
  }
  const hazard = scanProxyContextHazards(rawCtx);
  if (hazard) {
    return { ok: false, status: 400, error: hazard };
  }
  return { ok: true, byteLength: serializedBytes };
}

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

  if (
    !(/\b(audit|ledger|inspect|history|trail)\b/i.test(goal) ||
      /\b(approve|settle|resolve|variance|exception|invoice)\b/i.test(goal) ||
      /\b(draft|note|capture|comment)\b/i.test(goal)) &&
    requestBody?.visibleUiContext &&
    /\b(visible|current|screen|this\s+(?:view|table|form|card|list))\b/i.test(
      goal
    )
  ) {
    const ctx = requestBody.visibleUiContext;
    const blocks = Array.isArray(ctx.blocks) ? ctx.blocks : [];
    const hasInteractiveInput = blocks.some(
      (b) =>
        b?.blockType === "form_card" ||
        b?.blockType === "controls_bar" ||
        b?.blockType === "checklist" ||
        b?.blockType === "pricing_tiers"
    );
    const hasReadData = blocks.some(
      (b) =>
        b?.blockType === "data_table" ||
        b?.blockType === "kpi_grid" ||
        b?.blockType === "chart"
    );
    if (hasInteractiveInput && /\b(update|edit|change|fill|tweak|set)\b/i.test(goal)) {
      return {
        intent: {
          intentId: "intent-proxy-grounded-visible-draft",
          goal,
          actionClass: "draft",
          interpretationMode: "probabilistic",
          interpretationConfidence: 0.84,
        },
        candidateCapabilityId: "cap.intent.input.dialog",
        suggestedAction: "capture_draft_intent",
        resourceScope: `urn:fui:studio:${String(ctx.routeSlug || "workspace")}`,
        requiresClarification: false,
      };
    }
    if (hasReadData) {
      return {
        intent: {
          intentId: "intent-proxy-grounded-visible-read",
          goal,
          actionClass: "read",
          interpretationMode: "probabilistic",
          interpretationConfidence: 0.87,
        },
        candidateCapabilityId: "cap.audit.trail",
        suggestedAction: "query_audit_entries",
        resourceScope: `urn:fui:studio:${String(ctx.routeSlug || "workspace")}`,
        requiresClarification: false,
      };
    }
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
  const visibleCtxNote =
    requestBody?.visibleUiContext &&
    typeof requestBody.visibleUiContext === "object"
      ? ` Bounded visibleUiContext (${String(requestBody.visibleUiContext.title ?? "")}): ${JSON.stringify(requestBody.visibleUiContext)}.`
      : "";
  return [
    "You are an untrusted Stage 1 probabilistic intent classifier for AXR.",
    "Map the user prompt strictly into the requested JSON schema without inventing permissions, tokens, roles, or grants.",
    `Allowed candidateCapabilityId values: ${allowedCaps}.`,
    `Allowed actionClass values: ${allowedActions}.`,
    "Always set intent.interpretationMode to 'probabilistic'.",
    visibleCtxNote,
  ]
    .join(" ")
    .trim();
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

function wrapW3cScreenLayout(rawSpec) {
  return {
    $schema:
      "https://fui.architecture/schemas/axr-contract-001/v0.2/screen-layout.schema.json",
    contractId: "AXR-CONTRACT-001",
    contractVersion: "0.2",
    objectType: "ScreenLayout",
    pageId: rawSpec.pageId,
    title: rawSpec.title,
    routeSlug: rawSpec.routeSlug,
    archetypeLabel: rawSpec.archetypeLabel,
    ...(rawSpec.layoutMode ? { layoutMode: rawSpec.layoutMode } : {}),
    ...(Array.isArray(rawSpec.layoutTracks)
      ? { layoutTracks: rawSpec.layoutTracks }
      : {}),
    ...(rawSpec.displayMode ? { displayMode: rawSpec.displayMode } : {}),
    ...(rawSpec.preferredProvider
      ? { preferredProvider: rawSpec.preferredProvider }
      : {}),
    ...(typeof rawSpec.darkSurface === "boolean"
      ? { darkSurface: rawSpec.darkSurface }
      : {}),
    waiAria:
      rawSpec.waiAria ?? {
        landmarkRole:
          rawSpec.layoutMode === "sharepoint_two_third" ? "region" : "main",
        label: rawSpec.title,
        description: `${rawSpec.archetypeLabel} remote design proxy surface`,
        wcagLevel: "AA",
        headingLevel: 1,
        liveRegionPoliteness: "polite",
      },
    designTokens:
      rawSpec.designTokens ?? {
        $schema: "https://www.designtokens.org/schemas/2025.10/format.json",
        color: {
          surface: { $type: "color", $value: "#ffffff" },
          subtle: { $type: "color", $value: "#f8fafc" },
          border: { $type: "color", $value: "#e4e4e7" },
          accent: { $type: "color", $value: "#0f4c81" },
          textPrimary: { $type: "color", $value: "#09090b" },
        },
      },
    blocks: rawSpec.blocks,
  };
}

export function composeDesignWithFixture(requestBody) {
  const prompt = String(requestBody?.rawPrompt ?? "").trim();
  if (
    /<script\b|javascript:|on\w+\s*=|document\.cookie|\b(bypass\s+rpas|skip\s+governance|disable\s+auth|admin\s+override)\b/i.test(
      prompt
    )
  ) {
    return null;
  }

  const currentSpec =
    requestBody?.currentSpec && typeof requestBody.currentSpec === "object"
      ? requestBody.currentSpec
      : null;

  if (currentSpec && Array.isArray(currentSpec.blocks) && /^\s*add\b/i.test(prompt)) {
    const nextBlocks = [...currentSpec.blocks];
    if (/\bfaq\b/i.test(prompt) && !nextBlocks.some((b) => b.type === "faq")) {
      nextBlocks.push({
        id: `blk-faq-${Date.now()}`,
        type: "faq",
        title: "Frequently Asked Questions",
        items: [
          {
            id: "fq1",
            question: "How does remote composition stay governed?",
            answer: "Every composed block spec is sanitized and verified via AXR + RPAS.",
          },
        ],
      });
    } else if (
      /\bcallout\b/i.test(prompt) &&
      !nextBlocks.some((b) => b.type === "callout")
    ) {
      nextBlocks.push({
        id: `blk-callout-${Date.now()}`,
        type: "callout",
        tone: "info",
        title: "Design Proxy Notice",
        body: "Updated via /v1/design/compose under AXR + RPAS guardrails.",
      });
    }
    const updated = wrapW3cScreenLayout({ ...currentSpec, blocks: nextBlocks });
    return {
      spec: updated,
      assistantReply: `Updated "${updated.title}" via /v1/design/compose (${updated.blocks.length} blocks).`,
    };
  }

  const isKanban = /\bkanban\b|\bsprint\b|\bboard\b/i.test(prompt);
  const isLanding = /\blanding\b|\bhero\b|\bmarketing\b/i.test(prompt);
  const isLookBookHelpDesk = /\bhelp\s*desk\b|\bticket\b|\bincident\b/i.test(prompt);

  if (isLookBookHelpDesk) {
    return {
      spec: wrapW3cScreenLayout({
        pageId: `page-proxy-${Date.now()}`,
        title: "Proxy IT Help Desk",
        routeSlug: "sharepoint/it-help-desk",
        archetypeLabel: "SharePoint Look Book · IT Help Desk",
        layoutMode: "sharepoint_two_third",
        blocks: [
          {
            id: "blk-callout-proxy-1",
            type: "callout",
            tone: "success",
            title: "Service Health: Operational",
            body: "All SharePoint and Copilot services operational via /v1/design/compose.",
          },
          {
            id: "blk-form-proxy-1",
            type: "form_card",
            title: "Report an IT Issue",
            submitLabel: "Submit Support Ticket",
            fields: [
              {
                id: "hd_summary",
                label: "Issue Summary",
                kind: "text",
                placeholder: "Describe issue...",
                value: "",
              },
            ],
          },
        ],
      }),
      assistantReply: "Generated SharePoint Look Book IT Help Desk via /v1/design/compose.",
    };
  }

  if (isKanban) {
    return {
      spec: wrapW3cScreenLayout({
        pageId: `page-proxy-${Date.now()}`,
        title: "Proxy Sprint Workflow Board",
        routeSlug: "app/kanban",
        archetypeLabel: "Kanban Workflow Board",
        blocks: [
          {
            id: "blk-kanban-1",
            type: "kanban",
            title: "Sprint Delivery",
            columns: [
              {
                id: "todo",
                label: "Queued",
                cards: [{ id: "kb1", title: "Review release notes", tag: "Ops" }],
              },
              {
                id: "doing",
                label: "In Progress",
                cards: [{ id: "kb2", title: "Ship 12-block UI", tag: "UI" }],
              },
              { id: "done", label: "Shipped", cards: [] },
            ],
          },
        ],
      }),
      assistantReply: "Generated Sprint Workflow Board via /v1/design/compose.",
    };
  }

  if (isLanding) {
    return {
      spec: wrapW3cScreenLayout({
        pageId: `page-proxy-${Date.now()}`,
        title: "Proxy SaaS Product Landing",
        routeSlug: "landing/saas",
        archetypeLabel: "SaaS Landing Page",
        blocks: [
          {
            id: "blk-hero-1",
            type: "hero",
            eyebrow: "Design Proxy · Live",
            headline: "Build Governed Interfaces Faster",
            subheadline: "Declarative 12-block composition validated cleanly under the hood.",
            primaryCta: "Get Started",
            secondaryCta: "View Architecture",
          },
          {
            id: "blk-faq-1",
            type: "faq",
            title: "Frequently Asked Questions",
            items: [
              {
                id: "fq1",
                question: "Are permissions inherited during theme swaps?",
                answer: "Never. ContinuityHandoff always re-verifies with inheritedPermissionsAllowed: false.",
              },
            ],
          },
        ],
      }),
      assistantReply: "Generated SaaS Product Landing via /v1/design/compose.",
    };
  }

  return {
    spec: wrapW3cScreenLayout({
      pageId: `page-proxy-${Date.now()}`,
      title: "Proxy SaaS Analytics Dashboard",
      routeSlug: "dashboard/analytics",
      archetypeLabel: "SaaS Analytics Dashboard",
      blocks: [
        {
          id: "blk-kpi-1",
          type: "kpi_grid",
          title: "Key Metrics",
          items: [
            {
              id: "k1",
              label: "Monthly Recurring Revenue",
              value: "$84,200",
              delta: "+14.2%",
              positive: true,
            },
            {
              id: "k2",
              label: "Active Workspaces",
              value: "1,284",
              delta: "+8.6%",
              positive: true,
            },
          ],
        },
        {
          id: "blk-chart-1",
          type: "chart",
          title: "Revenue Trajectory",
          unitPrefix: "$",
          points: [
            { label: "Oct", value: 66 },
            { label: "Nov", value: 74 },
            { label: "Dec", value: 84 },
          ],
        },
      ],
    }),
    assistantReply: "Generated SaaS Analytics Dashboard via /v1/design/compose.",
  };
}

function buildDesignComposeSystemInstruction() {
  return [
    "You are a 12-block UI composer outputting JSON matching { spec, assistantReply }.",
    "Allowed block types: hero, kpi_grid, chart, data_table, card_grid, pricing_tiers, kanban, form_card, controls_bar, checklist, faq, callout.",
    "Never output executable HTML/JS, script tags, or authorization/token fields.",
  ].join(" ");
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

    if (req.url !== "/v1/stage1/classify" && req.url !== "/v1/design/compose") {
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

      if (payload.visibleUiContext !== undefined) {
        const ctxCheck = validateProxyVisibleUiContext(
          payload.visibleUiContext,
          payload.maxContextBytes
        );
        if (!ctxCheck.ok) {
          sendJson(res, ctxCheck.status, { error: ctxCheck.error });
          return;
        }
      }

      let result;
      if (req.url === "/v1/design/compose") {
        if (options.customDesigner) {
          result = await options.customDesigner(payload, {
            signal: abortController.signal,
          });
        } else if (mode === "openai" && openAiUrl) {
          const combinedSignal = abortController.signal
            ? AbortSignal.any([
                abortController.signal,
                AbortSignal.timeout(timeoutMs),
              ])
            : AbortSignal.timeout(timeoutMs);
          const upstream = await fetchFn(openAiUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(openAiApiKey
                ? { Authorization: `Bearer ${openAiApiKey}` }
                : {}),
            },
            body: JSON.stringify({
              model: payload?.model || openAiModel || "gpt-4o-mini",
              temperature: 0.2,
              messages: [
                {
                  role: "system",
                  content: buildDesignComposeSystemInstruction(),
                },
                { role: "user", content: payload.rawPrompt },
              ],
            }),
            signal: combinedSignal,
          });
          if (!upstream.ok) {
            throw new Error(`OpenAI upstream returned HTTP ${upstream.status}`);
          }
          const envelope = parseContractJson(await upstream.text());
          const content = envelope?.choices?.[0]?.message?.content;
          result =
            typeof content === "string" ? parseContractJson(content) : envelope;
        } else if (mode === "gemini" && geminiApiKey) {
          const targetModel = payload?.model || geminiModel || "gemini-2.5-flash";
          const endpointUrl = `${(
            geminiBaseUrl || "https://generativelanguage.googleapis.com/v1beta"
          ).replace(/\/$/, "")}/models/${encodeURIComponent(
            targetModel
          )}:generateContent`;
          const combinedSignal = abortController.signal
            ? AbortSignal.any([
                abortController.signal,
                AbortSignal.timeout(timeoutMs),
              ])
            : AbortSignal.timeout(timeoutMs);
          const upstream = await fetchFn(endpointUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": geminiApiKey,
            },
            body: JSON.stringify({
              systemInstruction: {
                parts: [{ text: buildDesignComposeSystemInstruction() }],
              },
              contents: [{ role: "user", parts: [{ text: payload.rawPrompt }] }],
              generationConfig: {
                temperature: 0.2,
                responseMimeType: "application/json",
              },
            }),
            signal: combinedSignal,
          });
          if (!upstream.ok) {
            throw new Error(`Gemini upstream returned HTTP ${upstream.status}`);
          }
          const envelope = parseContractJson(await upstream.text());
          const textPart = envelope?.candidates?.[0]?.content?.parts?.[0]?.text;
          result =
            typeof textPart === "string" ? parseContractJson(textPart) : envelope;
        } else {
          result = composeDesignWithFixture(payload);
          if (!result) {
            sendJson(res, 400, {
              error: "Blocked at Stage 1 Safety Boundary: unsafe design prompt",
            });
            return;
          }
        }
        sendJson(res, 200, result);
        return;
      }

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
    composeUrl: `${handle.url}/v1/design/compose`,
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
