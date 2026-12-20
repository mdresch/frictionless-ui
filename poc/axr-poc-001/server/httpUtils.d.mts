import type { PublicOidcJwk } from "./cryptoTokens.mjs";

export interface StaticJwksServerHandle {
  url: string;
  jwksUrl: string;
  close(): Promise<void>;
  setKeys(keys: PublicOidcJwk[]): void;
  setStatusCode(code: number): void;
  setCorruptBody(body: string | null): void;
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
