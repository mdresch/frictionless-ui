import crypto from "node:crypto";

function toBase64Url(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input, "utf8");
  return buf
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function fromBase64Url(encoded) {
  const padded = encoded.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + "=".repeat(padLen), "base64");
}

export function canonicalJson(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  const keys = Object.keys(value).sort();
  return `{${keys
    .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`)
    .join(",")}}`;
}

export function computeCanonicalSha256(value) {
  const hex = crypto
    .createHash("sha256")
    .update(canonicalJson(value))
    .digest("hex");
  return `sha256:${hex}`;
}

function signPayload(payload, secret, kid) {
  const header = toBase64Url(JSON.stringify({ alg: "HS256", typ: "AXR", kid }));
  const body = toBase64Url(canonicalJson(payload));
  const signingInput = `${header}.${body}`;
  const sig = crypto
    .createHmac("sha256", secret)
    .update(signingInput)
    .digest();
  return `${signingInput}.${toBase64Url(sig)}`;
}

function verifySignedToken(token, secret, expectedType) {
  if (typeof token !== "string") {
    throw new Error("Missing token");
  }
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed token structure");
  }
  const [headerB64, bodyB64, sigB64] = parts;
  let header;
  try {
    header = JSON.parse(fromBase64Url(headerB64).toString("utf8"));
  } catch {
    throw new Error("Malformed token header");
  }
  if (!header || header.alg !== "HS256" || header.typ !== "AXR") {
    throw new Error("Unsupported token algorithm or type");
  }

  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(`${headerB64}.${bodyB64}`)
    .digest();
  const actualSig = fromBase64Url(sigB64);

  if (
    actualSig.length !== expectedSig.length ||
    !crypto.timingSafeEqual(actualSig, expectedSig)
  ) {
    throw new Error("Invalid cryptographic signature");
  }

  let claims;
  try {
    claims = JSON.parse(fromBase64Url(bodyB64).toString("utf8"));
  } catch {
    throw new Error("Malformed token claims");
  }

  if (!claims || claims.tokenType !== expectedType) {
    throw new Error(`Unexpected tokenType (expected '${expectedType}')`);
  }
  return claims;
}

export function issueSessionToken(subject, secret, options = {}) {
  const nowSec = options.nowSec ?? Math.floor(Date.now() / 1000);
  const ttlSec = options.ttlSec ?? 900;
  return signPayload(
    {
      tokenType: "session",
      sub: subject.subjectId,
      subjectType: subject.subjectType,
      assuranceLevel: subject.assuranceLevel,
      iat: nowSec,
      exp: nowSec + ttlSec,
    },
    secret,
    options.kid ?? "idp-key-2026-12"
  );
}

export function verifySessionToken(token, secret, nowSec) {
  const claims = verifySignedToken(token, secret, "session");
  const checkSec = nowSec ?? Math.floor(Date.now() / 1000);
  if (typeof claims.exp !== "number" || checkSec >= claims.exp) {
    throw new Error("Session token expired");
  }
  if (
    typeof claims.sub !== "string" ||
    !["human", "service", "delegated_agent"].includes(claims.subjectType) ||
    !["low", "medium", "high"].includes(claims.assuranceLevel)
  ) {
    throw new Error("Invalid session subject claims");
  }
  return {
    subjectId: claims.sub,
    subjectType: claims.subjectType,
    assuranceLevel: claims.assuranceLevel,
  };
}

export function signDecisionToken(decision, secret, options = {}) {
  const decisionHash = crypto
    .createHash("sha256")
    .update(canonicalJson(decision))
    .digest("hex");
  return signPayload(
    {
      tokenType: "rpas_decision",
      decisionId: decision.decisionId,
      correlationId: decision.correlationId,
      experienceId: decision.experienceId,
      decisionHash,
    },
    secret,
    options.kid ?? "rpas-key-2026-12"
  );
}

export function verifyDecisionToken(token, decision, secret) {
  const claims = verifySignedToken(token, secret, "rpas_decision");
  const expectedHash = crypto
    .createHash("sha256")
    .update(canonicalJson(decision))
    .digest("hex");

  if (claims.decisionHash !== expectedHash) {
    throw new Error("Decision payload tampered after RPAS signature");
  }
  if (
    claims.decisionId !== decision.decisionId ||
    claims.correlationId !== decision.correlationId ||
    claims.experienceId !== decision.experienceId
  ) {
    throw new Error("Decision token correlation mismatch");
  }
  return claims;
}
