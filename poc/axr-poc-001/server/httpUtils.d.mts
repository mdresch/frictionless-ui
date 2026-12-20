import type { PublicOidcJwk } from "./cryptoTokens.mjs";

export interface StaticJwksServerHandle {
  url: string;
  jwksUrl: string;
  close(): Promise<void>;
  setKeys(keys: PublicOidcJwk[]): void;
  setStatusCode(code: number): void;
  setCorruptBody(body: string | null): void;
}

export interface ClassifierMockResponse {
  status?: number;
  contentType?: string;
  rawBody?: string;
  json?: unknown;
}

export type ClassifierMockHandler = (req: {
  headers: Record<string, unknown>;
  body: unknown;
}) => ClassifierMockResponse | Promise<ClassifierMockResponse>;

export interface StaticClassifierServerHandle {
  url: string;
  classifyUrl: string;
  requests: Array<{ headers: Record<string, unknown>; body: unknown }>;
  close(): Promise<void>;
  setHandler(handler: ClassifierMockHandler): void;
}

export declare function startStaticJwksServer(
  initialKeys?: PublicOidcJwk[],
  options?: {
    host?: string;
    port?: number;
    statusCode?: number;
    corruptBody?: string | null;
  }
): Promise<StaticJwksServerHandle>;

export declare function startStaticClassifierServer(
  initialHandler: ClassifierMockHandler,
  options?: {
    host?: string;
    port?: number;
  }
): Promise<StaticClassifierServerHandle>;
