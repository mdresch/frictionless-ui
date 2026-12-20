import crypto from "node:crypto";
import { parseContractJson } from "../src/contracts/jsonGuard.mjs";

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

function signHmacPayload(payload, secret, kid) {
  const header = toBase64Url(JSON.stringify({ alg: "HS256", typ: "AXR", kid }));
  const body = toBase64Url(canonicalJson(payload));
  const signingInput = `${header}.${body}`;
  const sig = crypto
    .createHmac("sha256", secret)
    .update(signingInput)
    .digest();
  return `${signingInput}.${toBase64Url(sig)}`;
}

function verifyHmacToken(token, secret, expectedType) {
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
    header = parseContractJson(fromBase64Url(headerB64).toString("utf8"));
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
    claims = parseContractJson(fromBase64Url(bodyB64).toString("utf8"));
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
  return signHmacPayload(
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
  const claims = verifyHmacToken(token, secret, "session");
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

export function generateDecisionKeyPair(options = {}) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const rawPublic = publicKey.export({ format: "jwk" });
  const x = String(rawPublic.x ?? "");
  const kid =
    options.kid ??
    `rpas-ed25519-${crypto
      .createHash("sha256")
      .update(x)
      .digest("hex")
      .slice(0, 12)}`;

  const publicJwk = {
    kty: "OKP",
    crv: "Ed25519",
    x,
    kid,
    use: "sig",
    alg: "EdDSA",
  };
  return { kid, publicJwk, publicKey, privateKey };
}

export function parsePublicEd25519Jwk(jwk) {
  if (!jwk || typeof jwk !== "object" || Array.isArray(jwk)) {
    return null;
  }
  if ("d" in jwk) {
    throw new Error("Public JWK must not contain private key parameter 'd'");
  }
  if (
    jwk.kty !== "OKP" ||
    jwk.crv !== "Ed25519" ||
    typeof jwk.x !== "string" ||
    jwk.x.length === 0 ||
    typeof jwk.kid !== "string" ||
    jwk.kid.length === 0
  ) {
    return null;
  }
  if (jwk.use !== undefined && jwk.use !== "sig") {
    return null;
  }
  if (jwk.alg !== undefined && jwk.alg !== "EdDSA") {
    return null;
  }

  const publicKey = crypto.createPublicKey({
    key: { kty: "OKP", crv: "Ed25519", x: jwk.x },
    format: "jwk",
  });
  return {
    kid: jwk.kid,
    publicJwk: {
      kty: "OKP",
      crv: "Ed25519",
      x: jwk.x,
      kid: jwk.kid,
      use: "sig",
      alg: "EdDSA",
    },
    publicKey,
  };
}

function parseEdDsaEnvelope(token) {
  if (typeof token !== "string") {
    throw new Error("Missing token");
  }
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some((p) => p.length === 0)) {
    throw new Error("Malformed token structure");
  }
  const [headerB64, bodyB64, sigB64] = parts;
  let header;
  try {
    header = parseContractJson(fromBase64Url(headerB64).toString("utf8"));
  } catch {
    throw new Error("Malformed token header");
  }
  if (
    !header ||
    header.alg !== "EdDSA" ||
    header.typ !== "AXR" ||
    typeof header.kid !== "string" ||
    header.kid.length === 0
  ) {
    throw new Error("Unsupported token algorithm, type, or missing kid");
  }
  return {
    header,
    kid: header.kid,
    signingInput: `${headerB64}.${bodyB64}`,
    bodyB64,
    signature: fromBase64Url(sigB64),
  };
}

function resolvePublicKeyMap(keySource) {
  const map = new Map();
  if (!keySource) {
    return map;
  }
  if (keySource instanceof Map) {
    for (const [kid, val] of keySource.entries()) {
      if (val instanceof crypto.KeyObject) {
        map.set(kid, val);
      } else if (val && val.publicKey instanceof crypto.KeyObject) {
        map.set(kid, val.publicKey);
      } else {
        const parsed = parsePublicEd25519Jwk(val);
        if (parsed) {
          map.set(parsed.kid, parsed.publicKey);
        }
      }
    }
    return map;
  }
  const items = Array.isArray(keySource) ? keySource : [keySource];
  for (const item of items) {
    if (!item || typeof item !== "object") {
      continue;
    }
    if (
      item.publicKey instanceof crypto.KeyObject &&
      typeof item.kid === "string"
    ) {
      map.set(item.kid, item.publicKey);
      continue;
    }
    const candidate = item.publicJwk ?? item;
    const parsed = parsePublicEd25519Jwk(candidate);
    if (parsed) {
      map.set(parsed.kid, parsed.publicKey);
    }
  }
  return map;
}

export function signDecisionToken(decision, keyPair, options = {}) {
  const kid = options.kid ?? keyPair?.kid;
  const privateKey = keyPair?.privateKey;
  if (!(privateKey instanceof crypto.KeyObject) || typeof kid !== "string" || !kid) {
    throw new Error("Ed25519 signing keyPair with privateKey and kid is required");
  }
  const decisionHash = crypto
    .createHash("sha256")
    .update(canonicalJson(decision))
    .digest("hex");

  const header = toBase64Url(
    JSON.stringify({ alg: "EdDSA", typ: "AXR", kid })
  );
  const body = toBase64Url(
    canonicalJson({
      tokenType: "rpas_decision",
      decisionId: decision.decisionId,
      correlationId: decision.correlationId,
      experienceId: decision.experienceId,
      decisionHash,
    })
  );
  const signingInput = `${header}.${body}`;
  const sig = crypto.sign(null, Buffer.from(signingInput, "utf8"), privateKey);
  return `${signingInput}.${toBase64Url(sig)}`;
}

export function verifyDecisionToken(token, decision, keySource) {
  const envelope = parseEdDsaEnvelope(token);
  const keyMap = resolvePublicKeyMap(keySource);
  const publicKey = keyMap.get(envelope.kid);
  if (!publicKey) {
    throw new Error(`Unknown RPAS signing key '${envelope.kid}'`);
  }

  const verified = crypto.verify(
    null,
    Buffer.from(envelope.signingInput, "utf8"),
    publicKey,
    envelope.signature
  );
  if (!verified) {
    throw new Error("Invalid Ed25519 cryptographic signature");
  }

  let claims;
  try {
    claims = parseContractJson(fromBase64Url(envelope.bodyB64).toString("utf8"));
  } catch {
    throw new Error("Malformed token claims");
  }

  if (!claims || claims.tokenType !== "rpas_decision") {
    throw new Error("Unexpected tokenType (expected 'rpas_decision')");
  }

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

export function createJwksDecisionVerifier(options = {}) {
  const jwksUrl = options.jwksUrl ? String(options.jwksUrl) : null;
  const cacheTtlMs = options.cacheTtlMs ?? 60_000;
  const timeoutMs = options.timeoutMs ?? 1500;
  const fetchFn = options.fetchFn ?? globalThis.fetch;

  const pinnedKeys = new Map();
  if (Array.isArray(options.publicJwks)) {
    for (const rawJwk of options.publicJwks) {
      const parsed = parsePublicEd25519Jwk(rawJwk);
      if (parsed) {
        pinnedKeys.set(parsed.kid, parsed.publicKey);
      }
    }
  }

  let remoteKeys = new Map();
  let remoteCacheExpiresAt = 0;
  let inFlightRefresh = null;

  async function refreshRemoteKeys() {
    if (!jwksUrl) {
      throw new Error("No RPAS jwksUrl or matching pinned public JWK configured");
    }
    if (inFlightRefresh) {
      return inFlightRefresh;
    }

    inFlightRefresh = (async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => {
        controller.abort(new Error(`JWKS fetch timeout after ${timeoutMs}ms`));
      }, timeoutMs);
      try {
        const res = await fetchFn(jwksUrl, {
          method: "GET",
          headers: { Accept: "application/json" },
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error(`JWKS endpoint returned HTTP ${res.status}`);
        }
        const rawBody = await res.text();
        const jwks = parseContractJson(rawBody);
        if (!jwks || typeof jwks !== "object" || !Array.isArray(jwks.keys)) {
          throw new Error("Malformed JWKS payload: expected 'keys' array");
        }
        const nextMap = new Map();
        for (const rawJwk of jwks.keys) {
          const parsed = parsePublicEd25519Jwk(rawJwk);
          if (parsed) {
            nextMap.set(parsed.kid, parsed.publicKey);
          }
        }
        if (nextMap.size === 0) {
          throw new Error("JWKS payload contains no valid Ed25519 keys");
        }
        remoteKeys = nextMap;
        remoteCacheExpiresAt = Date.now() + cacheTtlMs;
        return remoteKeys;
      } finally {
        clearTimeout(timer);
        inFlightRefresh = null;
      }
    })();

    return inFlightRefresh;
  }

  async function verifyDecisionTokenAsync(token, decision) {
    // Parse header first so malformed or non-EdDSA tokens fail closed without touching JWKS.
    const envelope = parseEdDsaEnvelope(token);

    let key = pinnedKeys.get(envelope.kid);
    if (!key && Date.now() < remoteCacheExpiresAt) {
      key = remoteKeys.get(envelope.kid);
    }

    if (!key && jwksUrl) {
      const refreshed = await refreshRemoteKeys();
      key = refreshed.get(envelope.kid);
    }

    if (!key) {
      throw new Error(`Unknown RPAS signing key '${envelope.kid}'`);
    }

    const singleKeyMap = new Map([[envelope.kid, key]]);
    return verifyDecisionToken(token, decision, singleKeyMap);
  }

  return {
    verifyDecisionTokenAsync,
    clearCache() {
      remoteKeys = new Map();
      remoteCacheExpiresAt = 0;
    },
    getCachedKids() {
      return [...new Set([...pinnedKeys.keys(), ...remoteKeys.keys()])];
    },
  };
}
