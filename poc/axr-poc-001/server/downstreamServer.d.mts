import type { PublicEd25519Jwk } from "./cryptoTokens.mjs";
import type { AsyncDownstreamStore } from "./downstreamStore.mjs";

export interface DownstreamServerOptions {
  host?: string;
  port?: number;
  maxBodyBytes?: number;
  jwksUrl?: string;
  publicJwks?: PublicEd25519Jwk[];
  jwksCacheTtlMs?: number;
  jwksTimeoutMs?: number;
  fetchFn?: typeof fetch;
  erpHoldActive?: boolean;
  dbPath?: string;
  sqlitePath?: string;
  downstreamStore?: AsyncDownstreamStore;
}

export interface DownstreamServerHandle {
  url: string;
  close(): Promise<void>;
}

export declare function startDownstreamServer(
  options?: DownstreamServerOptions
): Promise<DownstreamServerHandle>;
