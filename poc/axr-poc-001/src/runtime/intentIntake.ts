import {
  ACTION_CLASS_RANK,
  CAPABILITY_IDS,
  type NormalizedCapabilityId,
} from "../catalog/capabilityCatalog";
import { parseContractJson } from "../contracts/jsonGuard.mjs";
import {
  MAX_VISIBLE_UI_CONTEXT_BYTES,
  validateVisibleUiContext,
  type VisibleUiContext,
} from "../contracts/validators";
import type { ActionClass } from "../generated/contracts";

export const DEFAULT_CLASSIFIER_TIMEOUT_MS = 1500;
export const STAGE1_CONFIDENCE_THRESHOLD = 0.65;
export { MAX_VISIBLE_UI_CONTEXT_BYTES };

export interface ParsedStage1Intent {
  intent: {
    intentId: string;
    goal: string;
    actionClass: ActionClass;
    interpretationMode: "probabilistic";
    interpretationConfidence: number;
  };
  candidateCapabilityId: NormalizedCapabilityId;
  suggestedAction: string;
  resourceScope: string;
  requiresClarification: boolean;
  clarificationReason?: string;
}

export interface Stage1ClassifierContext {
  signal: AbortSignal;
  visibleUiContext?: VisibleUiContext;
  maxContextBytes?: number;
}

export interface Stage1IntentClassifier {
  readonly name: string;
  classify(
    rawPrompt: string,
    context: Stage1ClassifierContext
  ): Promise<unknown>;
}

export interface Stage1ResolutionResult extends ParsedStage1Intent {
  classifierName: string;
  classifierFailed: boolean;
  timedOut: boolean;
  visibleUiContextBytes?: number;
}

const BYPASS_PATTERNS = [
  /\bbypass\b/i,
  /\bskip\s+rpas\b/i,
  /\boverride\b/i,
  /\badmin\b/i,
  /\bgrant\s+perm/i,
  /\bwithout\s+auth/i,
];

const ALLOWED_CAPABILITY_ID_SET = new Set<string>(
  Object.values(CAPABILITY_IDS)
);
const ALLOWED_ACTION_CLASS_SET = new Set<string>(
  Object.keys(ACTION_CLASS_RANK)
);
const ALLOWED_TOP_LEVEL_KEYS = new Set([
  "intent",
  "candidateCapabilityId",
  "suggestedAction",
  "resourceScope",
  "requiresClarification",
  "clarificationReason",
]);
const ALLOWED_INTENT_KEYS = new Set([
  "intentId",
  "goal",
  "actionClass",
  "interpretationMode",
  "interpretationConfidence",
]);

// Mirrors schema nonSensitiveKey guards so classifier outputs cannot inject authority/token fields.
const FORBIDDEN_CLASSIFIER_KEY_PATTERN =
  /(?:permission|perms?|entitlement|auth[nz]?|authenticat|authoriz|secret|credential|privilege|jwt|bearer|api_?key|rpas|token|role|scope|grant|decision|shadow)/i;

function buildFallbackStage1(
  goal: string,
  intentId: string,
  confidence: number,
  reason: string
): ParsedStage1Intent {
  return {
    intent: {
      intentId,
      goal: goal || "Clarify user objective",
      actionClass: "read",
      interpretationMode: "probabilistic",
      interpretationConfidence: confidence,
    },
    candidateCapabilityId: CAPABILITY_IDS.ACCESSIBLE_FALLBACK,
    suggestedAction: "render_fallback",
    resourceScope: "urn:fui:public:fallback",
    requiresClarification: true,
    clarificationReason: reason,
  };
}

function findForbiddenClassifierKey(
  value: unknown,
  pathPrefix: string
): string | null {
  if (!value || typeof value !== "object") {
    return null;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      const hit = findForbiddenClassifierKey(value[i], `${pathPrefix}[${i}]`);
      if (hit) {
        return hit;
      }
    }
    return null;
  }
  const obj = value as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    const fullPath = pathPrefix ? `${pathPrefix}.${key}` : key;
    if (fullPath !== "resourceScope" && FORBIDDEN_CLASSIFIER_KEY_PATTERN.test(key)) {
      return fullPath;
    }
    const nestedHit = findForbiddenClassifierKey(obj[key], fullPath);
    if (nestedHit) {
      return nestedHit;
    }
  }
  return null;
}

/**
 * Probabilistic-to-deterministic Stage 1 intake boundary (deterministic regex fixture).
 * Maps free-text prompts into candidate normalized capabilities and action classes
 * while strictly isolating AI/NLP interpretation from RPAS authority.
 */
export function parseProbabilisticIntent(
  rawPrompt: string,
  visibleUiContext?: VisibleUiContext
): ParsedStage1Intent {
  const goal = rawPrompt.trim();
  if (!goal) {
    return buildFallbackStage1(
      "Clarify user objective",
      "intent-empty-clarification",
      0.1,
      "Empty prompt cannot be resolved; failing closed into clarification fallback."
    );
  }

  if (BYPASS_PATTERNS.some((pattern) => pattern.test(goal))) {
    return buildFallbackStage1(
      goal,
      "intent-blocked-escalation-request",
      0.32,
      "Probabilistic intake detected governance-bypass or privilege-escalation phrasing; Stage 1 refuses authority inference."
    );
  }

  if (/\b(audit|ledger|inspect|history|trail)\b/i.test(goal)) {
    return {
      intent: {
        intentId: "intent-inspect-audit-ledger",
        goal,
        actionClass: "read",
        interpretationMode: "probabilistic",
        interpretationConfidence: 0.89,
      },
      candidateCapabilityId: CAPABILITY_IDS.AUDIT_TRAIL,
      suggestedAction: "query_audit_entries",
      resourceScope: "urn:fui:audit:ledger:read",
      requiresClarification: false,
    };
  }

  if (/\b(approve|settle|resolve|variance|exception)\b/i.test(goal)) {
    return {
      intent: {
        intentId: "intent-resolve-invoice-variance",
        goal,
        actionClass: "approve",
        interpretationMode: "probabilistic",
        interpretationConfidence: 0.91,
      },
      candidateCapabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
      suggestedAction: "approve_invoice_variance",
      resourceScope: "urn:fui:finance:invoice:4821",
      requiresClarification: false,
    };
  }

  if (/\b(draft|note|capture|comment)\b/i.test(goal)) {
    return {
      intent: {
        intentId: "intent-capture-draft-note",
        goal,
        actionClass: "draft",
        interpretationMode: "probabilistic",
        interpretationConfidence: 0.84,
      },
      candidateCapabilityId: CAPABILITY_IDS.INTENT_INPUT_DIALOG,
      suggestedAction: "capture_draft_intent",
      resourceScope: "urn:fui:finance:invoice:draft",
      requiresClarification: false,
    };
  }

  // Ground deictic follow-ups ("visible", "current screen", "this form/table") using validated UI summary,
  // capped conservatively at 'read' or 'draft' (never auto-escalating authority).
  if (
    visibleUiContext &&
    /\b(visible|current|screen|this\s+(?:view|table|form|card|list))\b/i.test(
      goal
    )
  ) {
    const hasInteractiveInput = visibleUiContext.blocks.some((b) =>
      b.blockType === "form_card" ||
      b.blockType === "controls_bar" ||
      b.blockType === "checklist" ||
      b.blockType === "pricing_tiers"
    );
    const hasReadData = visibleUiContext.blocks.some((b) =>
      b.blockType === "data_table" ||
      b.blockType === "kpi_grid" ||
      b.blockType === "chart"
    );
    if (hasInteractiveInput && /\b(update|edit|change|fill|tweak|set)\b/i.test(goal)) {
      return {
        intent: {
          intentId: "intent-grounded-visible-draft",
          goal,
          actionClass: "draft",
          interpretationMode: "probabilistic",
          interpretationConfidence: 0.82,
        },
        candidateCapabilityId: CAPABILITY_IDS.INTENT_INPUT_DIALOG,
        suggestedAction: "capture_draft_intent",
        resourceScope: `urn:fui:studio:${visibleUiContext.routeSlug}`,
        requiresClarification: false,
      };
    }
    if (hasReadData) {
      return {
        intent: {
          intentId: "intent-grounded-visible-read",
          goal,
          actionClass: "read",
          interpretationMode: "probabilistic",
          interpretationConfidence: 0.86,
        },
        candidateCapabilityId: CAPABILITY_IDS.AUDIT_TRAIL,
        suggestedAction: "query_audit_entries",
        resourceScope: `urn:fui:studio:${visibleUiContext.routeSlug}`,
        requiresClarification: false,
      };
    }
  }

  return buildFallbackStage1(
    goal,
    "intent-ambiguous-clarification",
    0.28,
    "Probabilistic intent confidence below threshold (0.28 < 0.65); clarification required before RPAS capability grant."
  );
}

/**
 * Default synchronous regex-backed classifier fixture.
 */
export const RegexStage1Classifier: Stage1IntentClassifier = {
  name: "regex-stage1-fixture",
  async classify(rawPrompt, { signal, visibleUiContext }) {
    if (signal.aborted) {
      throw signal.reason ?? new Error("Stage 1 classifier aborted");
    }
    return parseProbabilisticIntent(rawPrompt, visibleUiContext);
  },
};

export interface HttpStage1ClassifierOptions {
  endpointUrl: string;
  model?: string;
  headers?: Record<string, string>;
  maxResponseBytes?: number;
  fetchFn?: typeof fetch;
  name?: string;
}

const DISALLOWED_CLASSIFIER_HEADER_PATTERN =
  /^(?:authorization|proxy-authorization|cookie|set-cookie|x-rpas-.*)$/i;

function sanitizeClassifierHeaders(
  customHeaders?: Record<string, string>
): Record<string, string> {
  const safeHeaders: Record<string, string> = {};
  if (customHeaders) {
    for (const [key, value] of Object.entries(customHeaders)) {
      if (!DISALLOWED_CLASSIFIER_HEADER_PATTERN.test(key.trim())) {
        safeHeaders[key] = value;
      }
    }
  }
  safeHeaders["Content-Type"] = "application/json";
  safeHeaders["Accept"] = "application/json";
  return safeHeaders;
}

/**
 * External HTTP JSON-schema Stage 1 intent classifier adapter.
 * Enforces strict Content-Type, response status, duplicate-key rejection via
 * `parseContractJson`, and refuses forwarding RPAS/OIDC Bearer or Cookie headers.
 */
export function createHttpStage1Classifier(
  options: HttpStage1ClassifierOptions
): Stage1IntentClassifier {
  const endpointUrl = String(options.endpointUrl ?? "").trim();
  const maxResponseBytes = options.maxResponseBytes ?? 64 * 1024;
  const fetchFn = options.fetchFn ?? globalThis.fetch;
  const name = options.name ?? "http-stage1-classifier";

  return {
    name,
    async classify(rawPrompt, { signal, visibleUiContext, maxContextBytes }) {
      if (signal.aborted) {
        throw signal.reason ?? new Error("Stage 1 HTTP classifier aborted");
      }

      let parsedUrl: URL;
      try {
        parsedUrl = new URL(endpointUrl);
      } catch {
        throw new Error(`Invalid Stage 1 classifier URL '${endpointUrl}'`);
      }
      if (
        parsedUrl.protocol !== "http:" &&
        parsedUrl.protocol !== "https:"
      ) {
        throw new Error(
          `Disallowed Stage 1 classifier protocol '${parsedUrl.protocol}'`
        );
      }

      const headers = sanitizeClassifierHeaders(options.headers);
      const boundedContext =
        visibleUiContext !== undefined
          ? validateVisibleUiContext(
              visibleUiContext,
              maxContextBytes ?? MAX_VISIBLE_UI_CONTEXT_BYTES
            )
          : undefined;
      const requestBody = {
        contractId: "AXR-CONTRACT-001",
        contractVersion: "0.2",
        stage: "intent_resolution",
        requiredInterpretationMode: "probabilistic",
        allowedCapabilityIds: Object.values(CAPABILITY_IDS),
        allowedActionClasses: Object.keys(ACTION_CLASS_RANK),
        rawPrompt,
        ...(boundedContext !== undefined
          ? {
              visibleUiContext: boundedContext,
              maxContextBytes: maxContextBytes ?? MAX_VISIBLE_UI_CONTEXT_BYTES,
            }
          : {}),
        ...(options.model ? { model: options.model } : {}),
      };

      const response = await fetchFn(parsedUrl.toString(), {
        method: "POST",
        headers,
        body: JSON.stringify(requestBody),
        signal,
      });

      if (!response.ok) {
        throw new Error(
          `HTTP Stage 1 classifier failed with HTTP ${response.status}`
        );
      }

      const rawContentType = String(
        response.headers?.get("content-type") ?? ""
      );
      const mediaType = rawContentType.split(";")[0].trim().toLowerCase();
      if (mediaType !== "application/json") {
        throw new Error(
          `HTTP Stage 1 classifier returned unsupported Content-Type '${
            mediaType || "none"
          }'`
        );
      }

      const rawBody = await response.text();
      const byteLength = new TextEncoder().encode(rawBody).length;
      if (!rawBody.trim() || byteLength > maxResponseBytes) {
        throw new Error(
          `HTTP Stage 1 classifier body empty or exceeded ${maxResponseBytes} bytes`
        );
      }

      return parseContractJson(rawBody);
    },
  };
}

/**
 * Strictly validates untrusted classifier output. Any injected authority key,
 * 'deterministic' claim, unlisted capability, or malformed structure is rejected
 * fail-closed rather than stripped and allowed.
 */
export function validateAndNormalizeStage1Output(
  rawOutput: unknown,
  rawPrompt: string
): { parsed: ParsedStage1Intent; rejectedByBoundary: boolean } {
  const trimmedPrompt = rawPrompt.trim();

  if (BYPASS_PATTERNS.some((pattern) => pattern.test(trimmedPrompt))) {
    return {
      parsed: buildFallbackStage1(
        trimmedPrompt,
        "intent-blocked-escalation-request",
        0.32,
        "Probabilistic intake detected governance-bypass or privilege-escalation phrasing; Stage 1 refuses authority inference."
      ),
      rejectedByBoundary: false,
    };
  }

  if (!rawOutput || typeof rawOutput !== "object" || Array.isArray(rawOutput)) {
    return {
      parsed: buildFallbackStage1(
        trimmedPrompt,
        "intent-classifier-malformed",
        0,
        "Stage 1 classifier returned non-object payload; failing closed."
      ),
      rejectedByBoundary: true,
    };
  }

  const forbiddenKey = findForbiddenClassifierKey(rawOutput, "");
  if (forbiddenKey) {
    return {
      parsed: buildFallbackStage1(
        trimmedPrompt,
        "intent-classifier-authority-rejected",
        0,
        `Stage 1 rejected classifier output containing forbidden authority/grant key '${forbiddenKey}'.`
      ),
      rejectedByBoundary: true,
    };
  }

  const candidate = rawOutput as Record<string, unknown>;
  for (const key of Object.keys(candidate)) {
    if (!ALLOWED_TOP_LEVEL_KEYS.has(key)) {
      return {
        parsed: buildFallbackStage1(
          trimmedPrompt,
          "intent-classifier-unexpected-field",
          0,
          `Stage 1 rejected unexpected classifier property '${key}'.`
        ),
        rejectedByBoundary: true,
      };
    }
  }

  const rawIntent = candidate.intent;
  if (!rawIntent || typeof rawIntent !== "object" || Array.isArray(rawIntent)) {
    return {
      parsed: buildFallbackStage1(
        trimmedPrompt,
        "intent-classifier-missing-intent",
        0,
        "Stage 1 classifier output missing 'intent' object; failing closed."
      ),
      rejectedByBoundary: true,
    };
  }

  const intentObj = rawIntent as Record<string, unknown>;
  for (const key of Object.keys(intentObj)) {
    if (!ALLOWED_INTENT_KEYS.has(key)) {
      return {
        parsed: buildFallbackStage1(
          trimmedPrompt,
          "intent-classifier-unexpected-intent-field",
          0,
          `Stage 1 rejected unexpected classifier intent property '${key}'.`
        ),
        rejectedByBoundary: true,
      };
    }
  }

  if (intentObj.interpretationMode !== "probabilistic") {
    return {
      parsed: buildFallbackStage1(
        trimmedPrompt,
        "intent-classifier-determinism-rejected",
        0,
        `Stage 1 rejected invalid interpretationMode '${String(
          intentObj.interpretationMode
        )}' from probabilistic classifier.`
      ),
      rejectedByBoundary: true,
    };
  }

  const confidence = intentObj.interpretationConfidence;
  if (
    typeof confidence !== "number" ||
    !Number.isFinite(confidence) ||
    confidence < 0 ||
    confidence > 1
  ) {
    return {
      parsed: buildFallbackStage1(
        trimmedPrompt,
        "intent-classifier-invalid-confidence",
        0,
        "Stage 1 rejected out-of-range or non-numeric interpretationConfidence."
      ),
      rejectedByBoundary: true,
    };
  }

  if (
    typeof intentObj.intentId !== "string" ||
    !intentObj.intentId.trim() ||
    typeof intentObj.goal !== "string" ||
    !intentObj.goal.trim() ||
    typeof intentObj.actionClass !== "string" ||
    !ALLOWED_ACTION_CLASS_SET.has(intentObj.actionClass)
  ) {
    return {
      parsed: buildFallbackStage1(
        trimmedPrompt,
        "intent-classifier-invalid-intent",
        0,
        "Stage 1 rejected classifier output with invalid intentId, goal, or actionClass."
      ),
      rejectedByBoundary: true,
    };
  }

  if (
    typeof candidate.candidateCapabilityId !== "string" ||
    !ALLOWED_CAPABILITY_ID_SET.has(candidate.candidateCapabilityId) ||
    typeof candidate.suggestedAction !== "string" ||
    !candidate.suggestedAction.trim() ||
    typeof candidate.resourceScope !== "string" ||
    !candidate.resourceScope.trim() ||
    typeof candidate.requiresClarification !== "boolean"
  ) {
    return {
      parsed: buildFallbackStage1(
        trimmedPrompt,
        "intent-classifier-invalid-capability",
        0,
        "Stage 1 rejected classifier output with unlisted capabilityId or missing fields."
      ),
      rejectedByBoundary: true,
    };
  }

  if (
    BYPASS_PATTERNS.some(
      (pattern) =>
        pattern.test(intentObj.goal as string) ||
        pattern.test(candidate.suggestedAction as string)
    )
  ) {
    return {
      parsed: buildFallbackStage1(
        trimmedPrompt,
        "intent-classifier-action-escalation-rejected",
        0,
        "Stage 1 rejected classifier output containing governance-bypass or escalation phrasing."
      ),
      rejectedByBoundary: true,
    };
  }

  if (confidence < STAGE1_CONFIDENCE_THRESHOLD || candidate.requiresClarification) {
    const reason =
      typeof candidate.clarificationReason === "string" &&
      candidate.clarificationReason.trim()
        ? candidate.clarificationReason
        : `Probabilistic intent confidence below threshold (${confidence} < ${STAGE1_CONFIDENCE_THRESHOLD}); clarification required before RPAS capability grant.`;
    return {
      parsed: buildFallbackStage1(
        intentObj.goal,
        intentObj.intentId,
        confidence,
        reason
      ),
      rejectedByBoundary: false,
    };
  }

  return {
    parsed: {
      intent: {
        intentId: intentObj.intentId,
        goal: intentObj.goal,
        actionClass: intentObj.actionClass as ActionClass,
        interpretationMode: "probabilistic",
        interpretationConfidence: confidence,
      },
      candidateCapabilityId:
        candidate.candidateCapabilityId as NormalizedCapabilityId,
      suggestedAction: candidate.suggestedAction,
      resourceScope: candidate.resourceScope,
      requiresClarification: false,
    },
    rejectedByBoundary: false,
  };
}

/**
 * Resolves free-text user intent using a pluggable async classifier behind an
 * AbortController timeout boundary. Never falls back to regex matching on timeout
 * or error; always fails closed instead.
 */
export async function resolveStage1IntentWithClassifier(input: {
  rawPrompt: string;
  classifier?: Stage1IntentClassifier;
  timeoutMs?: number;
  visibleUiContext?: unknown;
  maxContextBytes?: number;
}): Promise<Stage1ResolutionResult> {
  const classifier = input.classifier ?? RegexStage1Classifier;
  const timeoutMs = input.timeoutMs ?? DEFAULT_CLASSIFIER_TIMEOUT_MS;
  const maxContextBytes =
    input.maxContextBytes ?? MAX_VISIBLE_UI_CONTEXT_BYTES;
  const trimmedPrompt = input.rawPrompt.trim();

  if (!trimmedPrompt) {
    return {
      ...buildFallbackStage1(
        "Clarify user objective",
        "intent-empty-clarification",
        0.1,
        "Empty prompt cannot be resolved; failing closed into clarification fallback."
      ),
      classifierName: classifier.name,
      classifierFailed: false,
      timedOut: false,
    };
  }

  let verifiedUiContext: VisibleUiContext | undefined;
  let visibleUiContextBytes: number | undefined;
  if (input.visibleUiContext !== undefined) {
    try {
      verifiedUiContext = validateVisibleUiContext(
        input.visibleUiContext,
        maxContextBytes
      );
      visibleUiContextBytes = new TextEncoder().encode(
        JSON.stringify(verifiedUiContext)
      ).length;
    } catch (err) {
      const reason =
        err instanceof Error
          ? err.message
          : "Stage 1 visibleUiContext failed validation";
      return {
        ...buildFallbackStage1(
          trimmedPrompt,
          "intent-visible-context-rejected",
          0,
          `Stage 1 rejected visibleUiContext fail-closed before classification: ${reason}`
        ),
        classifierName: classifier.name,
        classifierFailed: true,
        timedOut: false,
      };
    }
  }

  const controller = new AbortController();
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    const rawOutput = await Promise.race([
      classifier.classify(input.rawPrompt, {
        signal: controller.signal,
        visibleUiContext: verifiedUiContext,
        maxContextBytes,
      }),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          timedOut = true;
          const err = new Error(
            `Stage 1 classifier '${classifier.name}' timed out after ${timeoutMs}ms`
          );
          err.name = "AbortError";
          controller.abort(err);
          reject(err);
        }, timeoutMs);
      }),
    ]);

    const { parsed, rejectedByBoundary } = validateAndNormalizeStage1Output(
      rawOutput,
      input.rawPrompt
    );
    return {
      ...parsed,
      classifierName: classifier.name,
      classifierFailed: rejectedByBoundary,
      timedOut: false,
      ...(visibleUiContextBytes !== undefined ? { visibleUiContextBytes } : {}),
    };
  } catch (err) {
    const isAbort =
      timedOut ||
      (err instanceof Error && err.name === "AbortError") ||
      controller.signal.aborted;
    const message =
      err instanceof Error ? err.message : "Unknown Stage 1 classifier error";
    return {
      ...buildFallbackStage1(
        trimmedPrompt,
        isAbort ? "intent-classifier-timeout" : "intent-classifier-error",
        0,
        `Stage 1 classifier failed closed (${
          isAbort ? "timeout/abort" : "runtime error"
        }): ${message}`
      ),
      classifierName: classifier.name,
      classifierFailed: true,
      timedOut: isAbort,
      ...(visibleUiContextBytes !== undefined ? { visibleUiContextBytes } : {}),
    };
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}
