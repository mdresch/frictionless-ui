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

export interface PublicRsaJwk {
  kty: "RSA";
  n: string;
  e: string;
  kid: string;
  use: "sig";
  alg: "RS256";
}

export type PublicOidcJwk = PublicEd25519Jwk | PublicRsaJwk;
export type OidcSigningAlg = "EdDSA" | "RS256";

export interface Ed25519DecisionKeyPair {
  kid: string;
  publicJwk: PublicEd25519Jwk;
  publicKey: unknown;
  privateKey: unknown;
}

export interface OidcSigningKeyPair {
  kid: string;
  alg: OidcSigningAlg;
  publicJwk: PublicOidcJwk;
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

export interface OidcSessionVerifierOptions {
  issuer: string;
  audience: string;
  jwksUrl?: string;
  discoveryUrl?: string;
  allowedJwksOrigins?: string[];
  maxDiscoveryBytes?: number;
  publicJwks?: PublicOidcJwk[];
  allowedAlgorithms?: OidcSigningAlg[];
  clockSkewSec?: number;
  cacheTtlMs?: number;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
  mapAssuranceLevel?: (
    claims: Record<string, unknown>
  ) => "low" | "medium" | "high";
}

export interface OidcSessionVerifier {
  verifySessionTokenAsync(
    token: string,
    nowSec?: number
  ): Promise<SessionSubjectClaims>;
  clearCache(): void;
  getCachedKids(): string[];
}

export declare function canonicalJson(value: unknown): string;
export declare function computeCanonicalSha256(value: unknown): string;

export declare function parseJwtEnvelope(
  token: string,
  allowedAlgs: string[],
  allowedTyps?: string[]
): {
  header: Record<string, unknown>;
  alg: string;
  kid: string;
  signingInput: string;
  bodyB64: string;
  signature: unknown;
};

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

export declare function generateOidcKeyPair(options?: {
  alg?: OidcSigningAlg;
  kid?: string;
}): OidcSigningKeyPair;

export declare function parsePublicOidcJwk(
  jwk: unknown,
  allowedAlgorithms?: OidcSigningAlg[]
): {
  kid: string;
  alg: OidcSigningAlg;
  publicJwk: PublicOidcJwk;
  publicKey: unknown;
} | null;

export declare function issueOidcIdToken(
  claims: Record<string, unknown>,
  keyPair: OidcSigningKeyPair,
  options?: {
    alg?: OidcSigningAlg;
    kid?: string;
    typ?: string;
    nowSec?: number;
    ttlSec?: number;
  }
): string;

export declare function mapOidcClaimsToAssuranceLevel(
  claims: Record<string, unknown>
): "low" | "medium" | "high";

export declare function createOidcSessionVerifier(
  options: OidcSessionVerifierOptions
): OidcSessionVerifier;
