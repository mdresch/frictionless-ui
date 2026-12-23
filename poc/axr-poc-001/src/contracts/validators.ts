import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import providerManifestSchema from "../../../../schemas/axr-contract-001/provider-manifest.schema.json";
import experienceInstanceSchema from "../../../../schemas/axr-contract-001/experience-instance.schema.json";
import authorizationDecisionSchema from "../../../../schemas/axr-contract-001/authorization-decision.schema.json";
import outcomeEvidenceSchema from "../../../../schemas/axr-contract-001/outcome-evidence.schema.json";
import screenLayoutSchema from "../../../../schemas/axr-contract-001/screen-layout.schema.json";
import continuityHandoffSchema from "../../../../schemas/axr-contract-002/continuity-handoff.schema.json";
import type {
  AuthorizationDecision,
  ContinuityHandoff,
  ExperienceInstance,
  OutcomeEvidence,
  ProviderManifest,
  ScreenLayout,
} from "../generated/contracts";
import { ACTION_CLASS_RANK } from "../catalog/capabilityCatalog";
import { computeCanonicalSha256 } from "../runtime/outcomeDigest";
import { ContractValidationError, parseContractJson } from "./jsonGuard.mjs";

export { ContractValidationError, parseContractJson };

const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);

const validateManifestSchema = ajv.compile<ProviderManifest>(
  providerManifestSchema
);
const validateExperienceSchema = ajv.compile<ExperienceInstance>(
  experienceInstanceSchema
);
const validateDecisionSchema = ajv.compile<AuthorizationDecision>(
  authorizationDecisionSchema
);
const validateEvidenceSchema = ajv.compile<OutcomeEvidence>(
  outcomeEvidenceSchema
);
const validateScreenLayoutSchema = ajv.compile<ScreenLayout>(
  screenLayoutSchema
);
const validateHandoffSchema = ajv.compile<ContinuityHandoff>(
  continuityHandoffSchema
);

export interface AdaptiveCardInput {
  $schema?: string;
  type: "AdaptiveCard";
  version: string;
  body: Array<Record<string, unknown>>;
  actions?: Array<Record<string, unknown>>;
  [k: string]: unknown;
}

const ADAPTIVE_CARD_ELEMENT_TYPES = [
  "Container",
  "ColumnSet",
  "Column",
  "TextBlock",
  "FactSet",
  "Table",
  "ActionSet",
  "Input.Text",
  "Input.Number",
  "Input.Toggle",
  "Input.ChoiceSet",
] as const;

const adaptiveCardInputSchema = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  type: "object",
  additionalProperties: false,
  required: ["type", "version", "body"],
  properties: {
    $schema: { type: "string", minLength: 1 },
    type: { const: "AdaptiveCard" },
    version: { type: "string", pattern: "^1\\.[2-6]$" },
    fallbackText: { type: "string" },
    speak: { type: "string" },
    lang: { type: "string" },
    body: {
      type: "array",
      minItems: 1,
      items: {
        type: "object",
        required: ["type"],
        properties: {
          type: { enum: [...ADAPTIVE_CARD_ELEMENT_TYPES] },
        },
        additionalProperties: true,
      },
    },
    actions: {
      type: "array",
      items: {
        type: "object",
        required: ["type"],
        properties: {
          type: {
            enum: ["Action.Submit", "Action.OpenUrl"],
          },
          title: { type: "string" },
          url: { type: "string" },
        },
        additionalProperties: true,
      },
    },
  },
} as const;

const validateAdaptiveCardInputSchema = ajv.compile<AdaptiveCardInput>(
  adaptiveCardInputSchema
);

const UNSAFE_UI_MARKUP_RE =
  /<script\b|javascript:|<\s*[a-z][^>]*\son[a-z]+\s*=|\bon(?:abort|afterprint|beforeunload|blur|change|click|contextmenu|copy|cut|dblclick|drag|drop|error|focus|focusin|focusout|hashchange|input|invalid|keydown|keypress|keyup|load|message|mousedown|mouseenter|mouseleave|mousemove|mouseout|mouseover|mouseup|paste|pointerdown|pointerup|popstate|reset|resize|scroll|select|submit|toggle|touchstart|touchend|unload|wheel)\s*=|document\.cookie/i;

export const MAX_VISIBLE_UI_CONTEXT_BYTES = 10 * 1024;

export interface VisibleUiBlockSummary {
  blockId: string;
  blockType:
    | "hero"
    | "kpi_grid"
    | "chart"
    | "data_table"
    | "card_grid"
    | "pricing_tiers"
    | "kanban"
    | "form_card"
    | "controls_bar"
    | "checklist"
    | "faq"
    | "callout";
  heading: string;
  ariaLabel?: string;
  summaryText: string;
  activeFilters?: Record<string, string | number | boolean>;
}

export interface VisibleUiContext {
  contractVersion: "0.2";
  pageId: string;
  title: string;
  routeSlug: string;
  activeProviderId:
    | "fluent-ui"
    | "mui"
    | "radix-ui"
    | "shadcn-ui"
    | "antd"
    | "mantine"
    | "chakra-ui"
    | "react-aria"
    | "carbon"
    | "headless-ui"
    | "heroui"
    | "adaptive-cards";
  displayMode: "fullscreen" | "inline" | "compact_320";
  layoutMode: "single" | "sharepoint_two_third" | "multi_column" | "tabbed" | "wizard";
  waiAriaLabel?: string;
  blocks: VisibleUiBlockSummary[];
}

const VISIBLE_UI_BLOCK_TYPES = [
  "hero",
  "kpi_grid",
  "chart",
  "data_table",
  "card_grid",
  "pricing_tiers",
  "kanban",
  "form_card",
  "controls_bar",
  "checklist",
  "faq",
  "callout",
] as const;

const visibleUiContextSchema = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  type: "object",
  additionalProperties: false,
  required: [
    "contractVersion",
    "pageId",
    "title",
    "routeSlug",
    "activeProviderId",
    "displayMode",
    "layoutMode",
    "blocks",
  ],
  properties: {
    contractVersion: { const: "0.2" },
    pageId: { type: "string", minLength: 1 },
    title: { type: "string", minLength: 1 },
    routeSlug: { type: "string", minLength: 1 },
    activeProviderId: {
      enum: [
        "fluent-ui",
        "mui",
        "radix-ui",
        "shadcn-ui",
        "antd",
        "mantine",
        "chakra-ui",
        "react-aria",
        "carbon",
        "headless-ui",
        "heroui",
        "adaptive-cards",
      ],
    },
    displayMode: { enum: ["fullscreen", "inline", "compact_320"] },
    layoutMode: {
      enum: ["single", "sharepoint_two_third", "multi_column", "tabbed", "wizard"],
    },
    waiAriaLabel: { type: "string", minLength: 1 },
    blocks: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["blockId", "blockType", "heading", "summaryText"],
        properties: {
          blockId: { type: "string", minLength: 1 },
          blockType: { enum: [...VISIBLE_UI_BLOCK_TYPES] },
          heading: { type: "string", minLength: 1 },
          ariaLabel: { type: "string", minLength: 1 },
          summaryText: { type: "string", minLength: 1 },
          activeFilters: {
            type: "object",
            additionalProperties: {
              type: ["string", "number", "boolean"],
            },
          },
        },
      },
    },
  },
} as const;

const validateVisibleUiContextSchema = ajv.compile<VisibleUiContext>(
  visibleUiContextSchema
);

const VISIBLE_UI_BYPASS_RE =
  /\b(bypass(?:\s+rpas)?|skip\s+(?:governance|rpas|auth)|disable\s+auth|admin\s+override|grant\s+perm|without\s+auth)\b/i;

const FORBIDDEN_LAYOUT_AUTHORITY_KEY_RE =
  /^(?:permissions?|perms?|roles?|scopes?|tokens?|access_?token|refresh_?token|session_?token|id_?token|auth|authz|authn|rpas_?grant|rpas_?decision|entitlements?|granted_?capabilities|delegated_?auth|secret|credentials?|bearer|jwt|api_?key)$/i;

function scanLayoutTreeForHazards(value: unknown, path = "root"): string[] {
  const issues: string[] = [];
  if (typeof value === "string") {
    if (UNSAFE_UI_MARKUP_RE.test(value)) {
      issues.push(`${path} contains unsafe script or inline handler markup`);
    }
    return issues;
  }
  if (Array.isArray(value)) {
    value.forEach((item, idx) => {
      issues.push(...scanLayoutTreeForHazards(item, `${path}[${idx}]`));
    });
    return issues;
  }
  if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_LAYOUT_AUTHORITY_KEY_RE.test(k)) {
        issues.push(`${path}.${k} violates zero-authority UI schema rules`);
      }
      issues.push(...scanLayoutTreeForHazards(v, `${path}.${k}`));
    }
  }
  return issues;
}

function scanVisibleContextStrings(value: unknown, path = "VisibleUiContext"): string[] {
  const issues: string[] = [];
  if (typeof value === "string") {
    if (VISIBLE_UI_BYPASS_RE.test(value)) {
      issues.push(
        `${path} contains disallowed governance-bypass or privilege-escalation directive`
      );
    }
    return issues;
  }
  if (Array.isArray(value)) {
    value.forEach((item, idx) => {
      issues.push(...scanVisibleContextStrings(item, `${path}[${idx}]`));
    });
    return issues;
  }
  if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      issues.push(...scanVisibleContextStrings(v, `${path}.${k}`));
    }
  }
  return issues;
}

export function verifyRunCorrelation(
  experience: ExperienceInstance,
  decision: AuthorizationDecision,
  evidence: OutcomeEvidence
): void {
  const mismatches: string[] = [];
  if (decision.correlationId !== experience.correlationId) {
    mismatches.push("AuthorizationDecision correlationId mismatch");
  }
  if (decision.experienceId !== experience.experienceId) {
    mismatches.push("AuthorizationDecision experienceId mismatch");
  }
  if (evidence.correlationId !== experience.correlationId) {
    mismatches.push("OutcomeEvidence correlationId mismatch");
  }
  if (evidence.experienceId !== experience.experienceId) {
    mismatches.push("OutcomeEvidence experienceId mismatch");
  }
  if (evidence.decisionId !== decision.decisionId) {
    mismatches.push("OutcomeEvidence decisionId mismatch");
  }
  if (mismatches.length > 0) {
    throw new ContractValidationError("CorrelationCheck", mismatches);
  }
}

export async function verifyOutcomeEvidenceDigest(
  evidence: OutcomeEvidence,
  attestedArtifact: unknown
): Promise<void> {
  const expectedDigest = await computeCanonicalSha256(attestedArtifact);
  if (evidence.evidenceDigest !== expectedDigest) {
    throw new ContractValidationError("OutcomeEvidenceDigest", [
      `evidenceDigest mismatch (expected '${expectedDigest}', got '${evidence.evidenceDigest}')`,
    ]);
  }
}

function assertSchema<T>(
  validator: ((data: unknown) => data is T) & {
    errors?: Array<{ instancePath?: string; message?: string }> | null;
  },
  objectType: string,
  data: unknown,
  semanticCheck?: (typed: T) => string[]
): T {
  if (!validator(data)) {
    const msgs = (validator.errors ?? []).map(
      (err) => `${err.instancePath || "/"} ${err.message ?? "invalid"}`
    );
    throw new ContractValidationError(objectType, msgs);
  }
  if (semanticCheck) {
    const semanticErrors = semanticCheck(data);
    if (semanticErrors.length > 0) {
      throw new ContractValidationError(objectType, semanticErrors);
    }
  }
  return data;
}

export function validateProviderManifest(data: unknown): ProviderManifest {
  return assertSchema(
    validateManifestSchema,
    "ProviderManifest",
    data,
    (manifest) => {
      const cap = manifest.capabilities.find(
        (c) => c.capabilityId === manifest.supportedFallbackSlot
      );
      if (!cap) {
        return [
          `supportedFallbackSlot '${manifest.supportedFallbackSlot}' not present in capabilities`,
        ];
      }
      if (!cap.supportsNonSensitiveFallback) {
        return [
          `supportedFallbackSlot '${manifest.supportedFallbackSlot}' must set supportsNonSensitiveFallback=true`,
        ];
      }
      return [];
    }
  );
}

export function validateExperienceInstance(data: unknown): ExperienceInstance {
  return assertSchema(validateExperienceSchema, "ExperienceInstance", data);
}

export function validateAuthorizationDecision(
  data: unknown
): AuthorizationDecision {
  return assertSchema(
    validateDecisionSchema,
    "AuthorizationDecision",
    data,
    (decision) => {
      if (Date.parse(decision.expiresAt) <= Date.parse(decision.issuedAt)) {
        return ["expiresAt must be strictly after issuedAt"];
      }
      return [];
    }
  );
}

export function validateOutcomeEvidence(data: unknown): OutcomeEvidence {
  return assertSchema(
    validateEvidenceSchema,
    "OutcomeEvidence",
    data,
    (evidence) => {
      if (
        Date.parse(evidence.verifiedAt) <
        Date.parse(evidence.provenance.executedAt)
      ) {
        return ["verifiedAt must not precede provenance.executedAt"];
      }
      return [];
    }
  );
}

export function validateContinuityHandoff(data: unknown): ContinuityHandoff {
  return assertSchema(
    validateHandoffSchema,
    "ContinuityHandoff",
    data,
    (handoff) => {
      const issues: string[] = [];
      const created = Date.parse(handoff.createdAt);
      const expires = Date.parse(handoff.expiresAt);
      if (expires <= created) {
        issues.push("expiresAt must be strictly after createdAt");
      }

      const captured = Date.parse(handoff.contextFreshness.contextCapturedAt);
      const ctxExpires = Date.parse(handoff.contextFreshness.contextExpiresAt);
      if (ctxExpires < captured) {
        issues.push("contextExpiresAt must not precede contextCapturedAt");
      }
      if (
        ctxExpires <= created &&
        handoff.contextFreshness.contextState !==
          "expired_requires_recollection"
      ) {
        issues.push(
          "Expired context must declare contextState='expired_requires_recollection'"
        );
      }

      const priorRank =
        ACTION_CLASS_RANK[handoff.scopeTransition.priorActionClass];
      const targetRank =
        ACTION_CLASS_RANK[handoff.scopeTransition.targetActionClass];
      const kind = handoff.scopeTransition.scopeTransitionKind;
      if (kind === "reduced" && targetRank >= priorRank) {
        issues.push(
          "scopeTransitionKind='reduced' requires targetActionClass < priorActionClass"
        );
      } else if (kind === "unchanged" && targetRank !== priorRank) {
        issues.push(
          "scopeTransitionKind='unchanged' requires targetActionClass == priorActionClass"
        );
      } else if (
        kind === "escalated_requires_reauth" &&
        targetRank <= priorRank
      ) {
        issues.push(
          "scopeTransitionKind='escalated_requires_reauth' requires targetActionClass > priorActionClass"
        );
      }
      if (
        handoff.preservedIntent.actionClass !==
        handoff.scopeTransition.targetActionClass
      ) {
        issues.push(
          "preservedIntent.actionClass must match scopeTransition.targetActionClass"
        );
      }
      return issues;
    }
  );
}

export function validateScreenLayout(data: unknown): ScreenLayout {
  return assertSchema(
    validateScreenLayoutSchema,
    "ScreenLayout",
    data,
    (layout) => {
      const issues = scanLayoutTreeForHazards(layout, "ScreenLayout");
      if (
        layout.layoutMode === "multi_column" &&
        (!Array.isArray(layout.layoutTracks) || layout.layoutTracks.length < 2)
      ) {
        issues.push(
          "layoutMode='multi_column' requires at least 2 layoutTracks CSS track definitions"
        );
      }
      layout.blocks.forEach((block, idx) => {
        if (block.type === "data_table") {
          const colCount = block.columns.length;
          block.rows.forEach((row, rowIdx) => {
            if (row.cells.length !== colCount) {
              issues.push(
                `blocks[${idx}].rows[${rowIdx}].cells length (${row.cells.length}) must match columns length (${colCount})`
              );
            }
          });
        } else if (block.type === "controls_bar") {
          if (block.sliderMax <= block.sliderMin) {
            issues.push(
              `blocks[${idx}] sliderMax (${block.sliderMax}) must exceed sliderMin (${block.sliderMin})`
            );
          }
        }
      });
      return issues;
    }
  );
}

export function validateAdaptiveCardInput(data: unknown): AdaptiveCardInput {
  return assertSchema(
    validateAdaptiveCardInputSchema,
    "AdaptiveCardInput",
    data,
    (card) => {
      const issues = scanLayoutTreeForHazards(card, "AdaptiveCard");
      if (Array.isArray(card.actions)) {
        card.actions.forEach((action, idx) => {
          if (action.type === "Action.OpenUrl") {
            const url = typeof action.url === "string" ? action.url.trim() : "";
            if (!/^https?:\/\//i.test(url)) {
              issues.push(
                `AdaptiveCard.actions[${idx}].url must use http:// or https:// scheme`
              );
            }
          }
        });
      }
      return issues;
    }
  );
}

export function validateVisibleUiContext(
  data: unknown,
  maxContextBytes: number = MAX_VISIBLE_UI_CONTEXT_BYTES
): VisibleUiContext {
  const serializedBytes = new TextEncoder().encode(
    JSON.stringify(data ?? null)
  ).length;
  if (serializedBytes > maxContextBytes) {
    throw new ContractValidationError("VisibleUiContext", [
      `visibleUiContext serialized size (${serializedBytes} bytes) exceeds hard limit of ${maxContextBytes} bytes; blocked fail-closed without silent truncation`,
    ]);
  }
  return assertSchema(
    validateVisibleUiContextSchema,
    "VisibleUiContext",
    data,
    (ctx) => [
      ...scanLayoutTreeForHazards(ctx, "VisibleUiContext"),
      ...scanVisibleContextStrings(ctx, "VisibleUiContext"),
    ]
  );
}
