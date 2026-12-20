export interface SessionSubjectClaims {
  subjectId: string;
  subjectType: "human" | "service" | "delegated_agent";
  assuranceLevel: "low" | "medium" | "high";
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

export declare function signDecisionToken(
  decision: Record<string, unknown>,
  secret: string,
  options?: { kid?: string }
): string;

export declare function verifyDecisionToken(
  token: string,
  decision: Record<string, unknown>,
  secret: string
): Record<string, unknown>;
