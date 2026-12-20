import type {
  Ed25519DecisionKeyPair,
  OidcSessionVerifierOptions,
  PublicEd25519Jwk,
} from "./cryptoTokens.mjs";
import type { AsyncCheckpointStore } from "./durableCheckpointStore.mjs";

export interface RpasServerOptions {
  host?: string;
  port?: number;
  maxBodyBytes?: number;
  artificialDelayMs?: number;
  corruptedEvaluateBody?: string | null;
  corruptJwksBody?: string | null;
  jwksStatusCode?: number;
  jwksDelayMs?: number;
  sessionSecret?: string;
  nodeEnv?: string;
  oidc?: OidcSessionVerifierOptions;
  allowDevSessionAuth?: boolean;
  decisionKeyPair?: Ed25519DecisionKeyPair;
  extraPublicJwks?: PublicEd25519Jwk[];
  policyMode?: "allow" | "deny" | "indeterminate_outage";
  forceExpiredDecision?: boolean;
  enableDevSessionEndpoint?: boolean;
  checkpointFilePath?: string | null;
  checkpointDbPath?: string | null;
  checkpointStore?: AsyncCheckpointStore;
}

export interface RpasServerHandle {
  url: string;
  close(): Promise<void>;
  rotateDecisionKey(
    nextKeyPair?: Ed25519DecisionKeyPair,
    options?: { retainPrevious?: boolean }
  ): { kid: string; publicJwk: PublicEd25519Jwk };
  getPublicJwks(): { keys: PublicEd25519Jwk[] };
}

export declare const DEV_SESSION_SECRET: string;

export declare function startRpasServer(
  options?: RpasServerOptions
): Promise<RpasServerHandle>;
