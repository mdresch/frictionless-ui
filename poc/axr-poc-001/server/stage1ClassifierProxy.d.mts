export declare const STAGE1_CLASSIFIER_JSON_SCHEMA: Record<string, unknown>;
export declare const MAX_VISIBLE_UI_CONTEXT_BYTES: number;

export declare function validateProxyVisibleUiContext(
  rawCtx: unknown,
  maxContextBytes?: number
):
  | { ok: true; byteLength: number }
  | { ok: false; status: number; error: string };

export interface Stage1ProxyHandle {
  url: string;
  host: string;
  port: number;
  mode: "openai" | "gemini" | "fixture";
  classifyUrl: string;
  composeUrl: string;
  setFaultConfig(cfg?: {
    delayMs?: number;
    forceStatus?: number | null;
    forceRawBody?: string | null;
  }): void;
  close(): Promise<void>;
}

export declare function composeDesignWithFixture(
  requestBody: Record<string, unknown>
): Record<string, unknown> | null;

export declare function classifyWithFixture(
  requestBody: Record<string, unknown>
): Record<string, unknown>;

export declare function classifyWithOpenAiCompatible(options: {
  requestBody: Record<string, unknown>;
  endpointUrl: string;
  apiKey?: string;
  model?: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
  signal?: AbortSignal;
}): Promise<unknown>;

export declare function classifyWithGemini(options: {
  requestBody: Record<string, unknown>;
  apiKey: string;
  model?: string;
  baseUrl?: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
  signal?: AbortSignal;
}): Promise<unknown>;

export declare function createStage1ClassifierProxyServer(options?: {
  mode?: "openai" | "gemini" | "fixture";
  env?: Record<string, string | undefined>;
  timeoutMs?: number;
  delayMs?: number;
  forceStatus?: number | null;
  forceRawBody?: string | null;
  openAiUrl?: string;
  openAiApiKey?: string;
  openAiModel?: string;
  geminiApiKey?: string;
  geminiModel?: string;
  geminiBaseUrl?: string;
  maxBodyBytes?: number;
  fetchFn?: typeof fetch;
  customClassifier?: (
    payload: Record<string, unknown>,
    ctx: { signal: AbortSignal }
  ) => Promise<unknown>;
  customDesigner?: (
    payload: Record<string, unknown>,
    ctx: { signal: AbortSignal }
  ) => Promise<unknown>;
}): unknown;

export declare function startStage1ClassifierProxyServer(options?: {
  host?: string;
  port?: number;
  mode?: "openai" | "gemini" | "fixture";
  env?: Record<string, string | undefined>;
  timeoutMs?: number;
  delayMs?: number;
  forceStatus?: number | null;
  forceRawBody?: string | null;
  openAiUrl?: string;
  openAiApiKey?: string;
  openAiModel?: string;
  geminiApiKey?: string;
  geminiModel?: string;
  geminiBaseUrl?: string;
  maxBodyBytes?: number;
  fetchFn?: typeof fetch;
  customClassifier?: (
    payload: Record<string, unknown>,
    ctx: { signal: AbortSignal }
  ) => Promise<unknown>;
  customDesigner?: (
    payload: Record<string, unknown>,
    ctx: { signal: AbortSignal }
  ) => Promise<unknown>;
}): Promise<Stage1ProxyHandle>;
