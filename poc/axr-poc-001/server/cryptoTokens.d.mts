export interface SessionSubjectClaims {
  subjectId: string;
  subjectType: "human" | "service" | "delegated_agent";
  assuranceLevel: "low" | "medium" | "high";
}

export interface PublicEd25519Jwk {
  kty: "OKP";
  crv: "Ed25519";
  x: string;
  kid: string;
  use: "sig";
  alg: "EdDSA";
}

export interface Ed25519DecisionKeyPair {
  kid: string;
  publicJwk: PublicEd25519Jwk;
  publicKey: unknown;
  privateKey: unknown;
}

export interface JwksDecisionVerifier {
  verifyDecisionTokenAsync(
    token: string | null | undefined,
    decision: Record<string, unknown>
  ): Promise<Record<string, unknown>>;
  clearCache(): void;
  getCachedKids(): string[];
}

export declare function canonicalJson(value: unknown): string;
export declare function computeCanonicalSha256(value: unknown): string;

export declare function issueSessionToken(
  subject: SessionSubjectClaims,
  secret: string,
  options?: { nowSec?: number; ttlSec?: number; kid?: string }
): string;

export declare function verifySessionToken(
  token: string,
  secret: string,
  nowSec?: number
): SessionSubjectClaims;

export declare function generateDecisionKeyPair(options?: {
  kid?: string;
}): Ed25519DecisionKeyPair;

export declare function parsePublicEd25519Jwk(
  jwk: unknown
): { kid: string; publicJwk: PublicEd25519Jwk; publicKey: unknown } | null;

export declare function signDecisionToken(
  decision: Record<string, unknown>,
  keyPair: Ed25519DecisionKeyPair,
  options?: { kid?: string }
): string;

export declare function verifyDecisionToken(
  token: string | null | undefined,
  decision: Record<string, unknown>,
  keySource:
    | Ed25519DecisionKeyPair
    | PublicEd25519Jwk
    | PublicEd25519Jwk[]
    | Ed25519DecisionKeyPair[]
): Record<string, unknown>;

export declare function createJwksDecisionVerifier(options?: {
  jwksUrl?: string;
  publicJwks?: PublicEd25519Jwk[];
  cacheTtlMs?: number;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}): JwksDecisionVerifier;
