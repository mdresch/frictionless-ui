import type {
  ContinuityHandoff,
  ExperienceInstance,
} from "../generated/contracts";
import {
  parseContractJson,
  validateContinuityHandoff,
  validateExperienceInstance,
} from "../contracts/validators";

export interface DurableCheckpointEntry {
  durableStateRef: string;
  handoff: ContinuityHandoff;
  experience: ExperienceInstance | null;
  savedAt: string;
}

export interface DurableCheckpointClient {
  saveCheckpoint(params: {
    handoff: ContinuityHandoff;
    experience?: ExperienceInstance | null;
  }): Promise<DurableCheckpointEntry>;
  loadCheckpoint(
    durableStateRef: string
  ): Promise<DurableCheckpointEntry | null>;
}

function sanitizeExperienceForCheckpoint(
  experience: ExperienceInstance | null | undefined
): ExperienceInstance | null {
  if (!experience) {
    return null;
  }
  return validateExperienceInstance({
    ...experience,
    authorizationDecisionRef: null,
  });
}

export class HttpDurableCheckpointClient implements DurableCheckpointClient {
  private readonly baseUrl: string;
  private readonly sessionToken: string;
  private readonly timeoutMs: number;

  constructor(
    baseUrl: string,
    sessionToken: string,
    options: { timeoutMs?: number } = {}
  ) {
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.sessionToken = sessionToken;
    this.timeoutMs = options.timeoutMs ?? 2000;
  }

  async saveCheckpoint(params: {
    handoff: ContinuityHandoff;
    experience?: ExperienceInstance | null;
  }): Promise<DurableCheckpointEntry> {
    const validHandoff = validateContinuityHandoff(params.handoff);
    const sanitizedExp = sanitizeExperienceForCheckpoint(params.experience);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const res = await fetch(`${this.baseUrl}/v1/axr/checkpoints`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.sessionToken}`,
        },
        body: JSON.stringify({
          durableStateRef: validHandoff.durableStateRef,
          handoff: validHandoff,
          experience: sanitizedExp,
        }),
        signal: controller.signal,
      });
      const raw = await res.text();
      const parsed = parseContractJson(raw) as DurableCheckpointEntry;
      if (res.status < 200 || res.status >= 300) {
        throw new Error(`Checkpoint save failed (HTTP ${res.status})`);
      }
      validateContinuityHandoff(parsed.handoff);
      return parsed;
    } finally {
      clearTimeout(timer);
    }
  }

  async loadCheckpoint(
    durableStateRef: string
  ): Promise<DurableCheckpointEntry | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const res = await fetch(
        `${this.baseUrl}/v1/axr/checkpoints/${encodeURIComponent(durableStateRef)}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${this.sessionToken}`,
          },
          signal: controller.signal,
        }
      );
      if (res.status === 404) {
        return null;
      }
      if (res.status < 200 || res.status >= 300) {
        throw new Error(`Checkpoint load failed (HTTP ${res.status})`);
      }
      const raw = await res.text();
      const parsed = parseContractJson(raw) as DurableCheckpointEntry;
      validateContinuityHandoff(parsed.handoff);
      if (parsed.experience) {
        validateExperienceInstance(parsed.experience);
      }
      return parsed;
    } finally {
      clearTimeout(timer);
    }
  }
}
