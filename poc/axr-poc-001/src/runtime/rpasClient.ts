import type {
  AuthorizationDecision,
  ExperienceInstance,
  ProviderManifest,
} from "../generated/contracts";
import type { NormalizedCapabilityId } from "../catalog/capabilityCatalog";
import {
  parseContractJson,
  validateAuthorizationDecision,
  verifyRunCorrelation,
} from "../contracts/validators";
import {
  buildRpasAuthorizationDecision,
  evaluateRpasExposureForContext,
  filterCapabilitiesByRpas,
  verifyExecutionBoundary,
  type RpasEvaluationInput,
  type RpasPolicyFixture,
  type RpasSubjectInput,
} from "./rpasEngine";

export interface RpasTransport {
  readonly modeLabel: string;
  postJson(
    endpoint: string,
    body: unknown,
    signal: AbortSignal
  ): Promise<{ status: number; rawBody: string }>;
}

export interface RpasClientOptions {
  timeoutMs?: number;
}

function buildFailClosedDecision(
  input: RpasEvaluationInput,
  reason: string
): AuthorizationDecision {
  const issuedMs = Date.parse(input.nowIso);
  return validateAuthorizationDecision({
    contractId: "AXR-CONTRACT-001",
    contractVersion: "0.2",
    objectType: "AuthorizationDecision",
    governanceAuthority: "RPAS",
    decisionId: `authz-fail-closed-${issuedMs}`,
    correlationId: input.experience.correlationId,
    experienceId: input.experience.experienceId,
    evaluatedStage: input.evaluatedStage,
    subject: input.subject,
    resourceScope: input.resourceScope,
    requestedAction: input.requestedAction,
    verdict: "fail_closed_fallback",
    grantedCapabilities: [],
    fallbackMode: "accessible_non_sensitive_fallback",
    enforcedAtBoundary: ["axr_stage", "data_boundary", "execution_boundary"],
    policyVersion: "policy-fail-closed-boundary",
    issuedAt: new Date(issuedMs).toISOString(),
    expiresAt: new Date(issuedMs + 60_000).toISOString(),
    issuer: `rpas-fail-closed:${reason.slice(0, 60)}`,
    transferableAcrossProviders: false,
  });
}

async function withTimeout<T>(
  timeoutMs: number,
  fn: (signal: AbortSignal) => Promise<T>
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new Error(`RPAS boundary timeout after ${timeoutMs}ms`));
  }, timeoutMs);

  try {
    return await fn(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

export class HttpRpasTransport implements RpasTransport {
  readonly modeLabel: string;
  private readonly baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.modeLabel = `HTTP RPAS (${this.baseUrl})`;
  }

  async postJson(
    endpoint: string,
    body: unknown,
    signal: AbortSignal
  ): Promise<{ status: number; rawBody: string }> {
    const response = await fetch(`${this.baseUrl}${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
    const rawBody = await response.text();
    return { status: response.status, rawBody };
  }
}

export interface InProcessRpasOptions {
  simulateLatencyMs?: number;
  simulateOutage?: boolean;
  simulateMalformedResponse?: boolean;
}

export class InProcessRpasTransport implements RpasTransport {
  readonly modeLabel = "In-Process RPAS Boundary";
  private readonly options: InProcessRpasOptions;

  constructor(options: InProcessRpasOptions = {}) {
    this.options = options;
  }

  async postJson(
    endpoint: string,
    body: unknown,
    signal: AbortSignal
  ): Promise<{ status: number; rawBody: string }> {
    if (this.options.simulateOutage) {
      throw new Error("Simulated RPAS service unreachable");
    }

    const delayMs = this.options.simulateLatencyMs ?? 0;
    if (delayMs > 0) {
      await new Promise<void>((resolve, reject) => {
        if (signal.aborted) {
          reject(signal.reason ?? new Error("Aborted"));
          return;
        }
        const timer = setTimeout(() => {
          signal.removeEventListener("abort", onAbort);
          resolve();
        }, delayMs);
        const onAbort = () => {
          clearTimeout(timer);
          reject(signal.reason ?? new Error("RPAS request aborted"));
        };
        signal.addEventListener("abort", onAbort, { once: true });
      });
    }

    if (signal.aborted) {
      throw signal.reason ?? new Error("RPAS request aborted");
    }

    const payload = body as Record<string, unknown>;

    if (endpoint === "/v1/rpas/context-exposure") {
      const result = evaluateRpasExposureForContext(
        payload.subject as RpasSubjectInput,
        payload.capability as ProviderManifest["capabilities"][number],
        (payload.rawContext as Record<string, unknown>) ?? {}
      );
      return { status: 200, rawBody: JSON.stringify(result) };
    }

    if (endpoint === "/v1/rpas/capability-discovery") {
      const result = filterCapabilitiesByRpas(
        payload.manifest as ProviderManifest,
        payload.subject as RpasSubjectInput,
        payload.policyFixture as RpasPolicyFixture
      );
      return { status: 200, rawBody: JSON.stringify(result) };
    }

    if (endpoint === "/v1/rpas/evaluate") {
      if (this.options.simulateMalformedResponse) {
        return {
          status: 200,
          rawBody: '{"verdict":"allow","verdict":"deny"}',
        };
      }
      const decision = buildRpasAuthorizationDecision(
        payload as unknown as RpasEvaluationInput
      );
      return { status: 200, rawBody: JSON.stringify(decision) };
    }

    if (endpoint === "/v1/rpas/verify-execution") {
      const result = verifyExecutionBoundary(
        payload as unknown as {
          decision: AuthorizationDecision | null;
          experience: ExperienceInstance;
          capabilityId: NormalizedCapabilityId;
          requestedAction: string;
          nowIso: string;
        }
      );
      return {
        status: result.allowed ? 200 : 403,
        rawBody: JSON.stringify(result),
      };
    }

    return {
      status: 404,
      rawBody: JSON.stringify({ error: `Unknown endpoint: ${endpoint}` }),
    };
  }
}

export class RpasBoundaryClient {
  readonly transport: RpasTransport;
  readonly timeoutMs: number;

  constructor(transport: RpasTransport, options: RpasClientOptions = {}) {
    this.transport = transport;
    this.timeoutMs = options.timeoutMs ?? 2000;
  }

  async checkContextExposure(params: {
    subject: RpasSubjectInput;
    capability: ProviderManifest["capabilities"][number];
    rawContext: Record<string, unknown>;
  }): Promise<{
    clearedContext: Record<string, unknown>;
    redactedFields: string[];
    boundaryFailClosed: boolean;
    boundaryError?: string;
  }> {
    try {
      const res = await withTimeout(this.timeoutMs, (signal) =>
        this.transport.postJson("/v1/rpas/context-exposure", params, signal)
      );
      if (res.status < 200 || res.status >= 300) {
        throw new Error(`HTTP ${res.status}`);
      }
      const parsed = parseContractJson(res.rawBody) as {
        clearedContext?: unknown;
        redactedFields?: unknown;
      };
      if (
        !parsed ||
        typeof parsed.clearedContext !== "object" ||
        parsed.clearedContext === null ||
        !Array.isArray(parsed.redactedFields)
      ) {
        throw new Error("Malformed context-exposure response");
      }
      return {
        clearedContext: parsed.clearedContext as Record<string, unknown>,
        redactedFields: parsed.redactedFields.map(String),
        boundaryFailClosed: false,
      };
    } catch (err) {
      return {
        clearedContext: {},
        redactedFields: Object.keys(params.rawContext),
        boundaryFailClosed: true,
        boundaryError:
          err instanceof Error ? err.message : "RPAS context check failed",
      };
    }
  }

  async filterCapabilities(params: {
    manifest: ProviderManifest;
    subject: RpasSubjectInput;
    policyFixture: RpasPolicyFixture;
  }): Promise<{
    discoveredCapabilities: Array<ProviderManifest["capabilities"][number]>;
    withheldCapabilities: string[];
    boundaryFailClosed: boolean;
    boundaryError?: string;
  }> {
    try {
      const res = await withTimeout(this.timeoutMs, (signal) =>
        this.transport.postJson("/v1/rpas/capability-discovery", params, signal)
      );
      if (res.status < 200 || res.status >= 300) {
        throw new Error(`HTTP ${res.status}`);
      }
      const parsed = parseContractJson(res.rawBody) as {
        discoveredCapabilities?: unknown;
        withheldCapabilities?: unknown;
      };
      if (
        !parsed ||
        !Array.isArray(parsed.discoveredCapabilities) ||
        !Array.isArray(parsed.withheldCapabilities)
      ) {
        throw new Error("Malformed capability-discovery response");
      }
      return {
        discoveredCapabilities: parsed.discoveredCapabilities as Array<
          ProviderManifest["capabilities"][number]
        >,
        withheldCapabilities: parsed.withheldCapabilities.map(String),
        boundaryFailClosed: false,
      };
    } catch (err) {
      const fallbackOnly = params.manifest.capabilities.filter(
        (c) => c.slotKind === "fallback"
      );
      const withheld = params.manifest.capabilities
        .filter((c) => c.slotKind !== "fallback")
        .map((c) => c.capabilityId);
      return {
        discoveredCapabilities: fallbackOnly,
        withheldCapabilities: withheld,
        boundaryFailClosed: true,
        boundaryError:
          err instanceof Error ? err.message : "RPAS capability check failed",
      };
    }
  }

  async evaluateGovernance(input: RpasEvaluationInput): Promise<{
    decision: AuthorizationDecision;
    boundaryFailClosed: boolean;
    boundaryError?: string;
  }> {
    try {
      const res = await withTimeout(this.timeoutMs, (signal) =>
        this.transport.postJson("/v1/rpas/evaluate", input, signal)
      );
      if (res.status < 200 || res.status >= 300) {
        throw new Error(`HTTP ${res.status}`);
      }
      const rawObj = parseContractJson(res.rawBody);
      const decision = validateAuthorizationDecision(rawObj);
      if (
        decision.correlationId !== input.experience.correlationId ||
        decision.experienceId !== input.experience.experienceId
      ) {
        throw new Error(
          "RPAS returned AuthorizationDecision with mismatched correlation or experienceId"
        );
      }
      return { decision, boundaryFailClosed: false };
    } catch (err) {
      const reason =
        err instanceof Error ? err.message : "RPAS evaluation failed";
      return {
        decision: buildFailClosedDecision(input, reason),
        boundaryFailClosed: true,
        boundaryError: reason,
      };
    }
  }

  async verifyExecution(params: {
    decision: AuthorizationDecision | null;
    experience: ExperienceInstance;
    capabilityId: NormalizedCapabilityId;
    requestedAction: string;
    nowIso: string;
  }): Promise<{ allowed: boolean; reason: string; boundaryFailClosed: boolean }> {
    try {
      const res = await withTimeout(this.timeoutMs, (signal) =>
        this.transport.postJson("/v1/rpas/verify-execution", params, signal)
      );
      if (res.status !== 200 && res.status !== 403) {
        return {
          allowed: false,
          reason: `RPAS execution boundary returned HTTP ${res.status} (fail-closed)`,
          boundaryFailClosed: true,
        };
      }
      const parsed = parseContractJson(res.rawBody) as {
        allowed?: unknown;
        reason?: unknown;
      };
      if (
        !parsed ||
        typeof parsed.allowed !== "boolean" ||
        typeof parsed.reason !== "string"
      ) {
        return {
          allowed: false,
          reason: "Malformed RPAS execution verification payload (fail-closed)",
          boundaryFailClosed: true,
        };
      }
      if (res.status !== 200 || !parsed.allowed) {
        return {
          allowed: false,
          reason: parsed.reason,
          boundaryFailClosed: false,
        };
      }
      return {
        allowed: true,
        reason: parsed.reason,
        boundaryFailClosed: false,
      };
    } catch (err) {
      return {
        allowed: false,
        reason:
          err instanceof Error
            ? `RPAS execution boundary failed closed: ${err.message}`
            : "RPAS execution boundary unreachable (fail-closed)",
        boundaryFailClosed: true,
      };
    }
  }
}

export { verifyRunCorrelation };
