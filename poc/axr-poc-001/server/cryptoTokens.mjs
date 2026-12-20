import crypto from "node:crypto";
import { parseContractJson } from "../src/contracts/jsonGuard.mjs";

const OIDC_ALLOWED_ALGS = ["EdDSA", "RS256"];
const PRIVATE_JWK_FIELDS = ["d", "p", "q", "dp", "dq", "qi", "oth"];
const HIGH_ACR_VALUES = new Set([
  "urn:fui:assurance:high",
  "urn:mace:incommon:iap:high",
  "urn:nist:800-63:aal3",
  "aal3",
  "loa3",
  "phr",
  "phrh",
]);
const MEDIUM_ACR_VALUES = new Set([
  "urn:fui:assurance:medium",
  "urn:nist:800-63:aal2",
  "aal2",
  "loa2",
]);
const LOW_ACR_VALUES = new Set([
  "urn:fui:assurance:low",
  "urn:nist:800-63:aal1",
  "aal1",
  "loa1",
  "urn:oasis:names:tc:ac:classes:password",
  "0",
]);
const ASSURANCE_RANK = { low: 1, medium: 2, high: 3 };
const ASSURANCE_BY_RANK = { 1: "low", 2: "medium", 3: "high" };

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

export function parseJwtEnvelope(token, allowedAlgs, allowedTyps) {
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
  if (!header || typeof header !== "object" || Array.isArray(header)) {
    throw new Error("Invalid token header");
  }
  if (
    typeof header.alg !== "string" ||
    !allowedAlgs.includes(header.alg)
  ) {
    throw new Error(`Unsupported or disallowed JWT algorithm '${String(header.alg)}'`);
  }
  if (allowedTyps && header.typ !== undefined) {
    if (typeof header.typ !== "string" || !allowedTyps.includes(header.typ)) {
      throw new Error(`Unsupported JWT type '${String(header.typ)}'`);
    }
  }
  if (typeof header.kid !== "string" || header.kid.length === 0) {
    throw new Error("Missing JWT key identifier (kid)");
  }

  return {
    header,
    alg: header.alg,
    kid: header.kid,
    signingInput: `${headerB64}.${bodyB64}`,
    bodyB64,
    signature: fromBase64Url(sigB64),
  };
}

async function fetchBoundedContractJson(
  targetUrl,
  {
    timeoutMs = 1500,
    maxBytes = 64 * 1024,
    allowedContentTypes = ["application/json"],
    fetchFn = globalThis.fetch,
    label = "Remote JSON",
  } = {}
) {
  let parsedUrl;
  try {
    parsedUrl = new URL(String(targetUrl));
  } catch {
    throw new Error(`Invalid ${label} URL '${String(targetUrl)}'`);
  }
  if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
    throw new Error(
      `Disallowed ${label} protocol '${parsedUrl.protocol}'`
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new Error(`${label} fetch timeout after ${timeoutMs}ms`));
  }, timeoutMs);

  try {
    const res = await fetchFn(parsedUrl.toString(), {
      method: "GET",
      headers: { Accept: allowedContentTypes.join(", ") },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`${label} endpoint returned HTTP ${res.status}`);
    }
    const rawContentType = String(res.headers?.get("content-type") ?? "");
    const mediaType = rawContentType.split(";")[0].trim().toLowerCase();
    if (mediaType && !allowedContentTypes.includes(mediaType)) {
      throw new Error(
        `${label} endpoint returned unsupported Content-Type '${mediaType}'`
      );
    }
    if (!mediaType && allowedContentTypes.length > 0) {
      throw new Error(`${label} endpoint missing Content-Type header`);
    }

    const rawBody = await res.text();
    const byteLength = Buffer.byteLength(rawBody, "utf8");
    if (!rawBody.trim() || byteLength > maxBytes) {
      throw new Error(
        `${label} payload empty or exceeded ${maxBytes} bytes`
      );
    }
    return parseContractJson(rawBody);
  } finally {
    clearTimeout(timer);
  }
}

function createRemoteJwksStore({
  jwksUrl,
  resolveJwksUrl,
  publicJwks,
  parseJwk,
  emptyJwksError,
  missingConfigError,
  cacheTtlMs = 60_000,
  timeoutMs = 1500,
  maxBytes = 64 * 1024,
  fetchFn = globalThis.fetch,
}) {
  const pinnedKeys = new Map();
  if (Array.isArray(publicJwks)) {
    for (const rawJwk of publicJwks) {
      const parsed = parseJwk(rawJwk);
      if (parsed) {
        pinnedKeys.set(parsed.kid, parsed);
      }
    }
  }

  let remoteKeys = new Map();
  let remoteCacheExpiresAt = 0;
  let inFlightRefresh = null;

  async function refreshRemoteKeys() {
    const resolvedUrl = jwksUrl
      ? jwksUrl
      : resolveJwksUrl
        ? await resolveJwksUrl()
        : null;
    if (!resolvedUrl) {
      throw new Error(missingConfigError);
    }
    if (inFlightRefresh) {
      return inFlightRefresh;
    }

    inFlightRefresh = (async () => {
      try {
        const jwks = await fetchBoundedContractJson(resolvedUrl, {
          timeoutMs,
          maxBytes,
          allowedContentTypes: ["application/json", "application/jwk-set+json"],
          fetchFn,
          label: "JWKS",
        });
        if (!jwks || typeof jwks !== "object" || !Array.isArray(jwks.keys)) {
          throw new Error("Malformed JWKS payload: expected 'keys' array");
        }
        const nextMap = new Map();
        for (const rawJwk of jwks.keys) {
          const parsed = parseJwk(rawJwk);
          if (parsed) {
            nextMap.set(parsed.kid, parsed);
          }
        }
        if (nextMap.size === 0) {
          throw new Error(emptyJwksError);
        }
        remoteKeys = nextMap;
        remoteCacheExpiresAt = Date.now() + cacheTtlMs;
        return remoteKeys;
      } finally {
        inFlightRefresh = null;
      }
    })();

    return inFlightRefresh;
  }

  async function resolveKey(kid) {
    let entry = pinnedKeys.get(kid);
    if (!entry && Date.now() < remoteCacheExpiresAt) {
      entry = remoteKeys.get(kid);
    }
    if (!entry && (jwksUrl || resolveJwksUrl)) {
      const refreshed = await refreshRemoteKeys();
      entry = refreshed.get(kid);
    }
    return entry ?? null;
  }

  return {
    resolveKey,
    clearCache() {
      remoteKeys = new Map();
      remoteCacheExpiresAt = 0;
    },
    getCachedKids() {
      return [...new Set([...pinnedKeys.keys(), ...remoteKeys.keys()])];
    },
  };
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
  const envelope = parseJwtEnvelope(token, ["HS256"], ["AXR"]);

  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(envelope.signingInput)
    .digest();

  if (
    envelope.signature.length !== expectedSig.length ||
    !crypto.timingSafeEqual(envelope.signature, expectedSig)
  ) {
    throw new Error("Invalid cryptographic signature");
  }

  let claims;
  try {
    claims = parseContractJson(fromBase64Url(envelope.bodyB64).toString("utf8"));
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
  if (claims.iss !== undefined) {
    throw new Error("Dev HS256 token cannot carry OIDC 'iss' claim");
  }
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
  if (
    !(privateKey instanceof crypto.KeyObject) ||
    typeof kid !== "string" ||
    !kid
  ) {
    throw new Error(
      "Ed25519 signing keyPair with privateKey and kid is required"
    );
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
  const envelope = parseJwtEnvelope(token, ["EdDSA"], ["AXR"]);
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
  const store = createRemoteJwksStore({
    jwksUrl: options.jwksUrl ? String(options.jwksUrl) : null,
    publicJwks: options.publicJwks,
    parseJwk: parsePublicEd25519Jwk,
    emptyJwksError: "JWKS payload contains no valid Ed25519 keys",
    missingConfigError: "No RPAS jwksUrl or matching pinned public JWK configured",
    cacheTtlMs: options.cacheTtlMs ?? 60_000,
    timeoutMs: options.timeoutMs ?? 1500,
    fetchFn: options.fetchFn ?? globalThis.fetch,
  });

  async function verifyDecisionTokenAsync(token, decision) {
    const envelope = parseJwtEnvelope(token, ["EdDSA"], ["AXR"]);
    const entry = await store.resolveKey(envelope.kid);
    if (!entry) {
      throw new Error(`Unknown RPAS signing key '${envelope.kid}'`);
    }
    const singleKeyMap = new Map([[entry.kid, entry.publicKey]]);
    return verifyDecisionToken(token, decision, singleKeyMap);
  }

  return {
    verifyDecisionTokenAsync,
    clearCache: store.clearCache,
    getCachedKids: store.getCachedKids,
  };
}

function normalizeAllowedOidcAlgs(algs) {
  if (!algs) {
    return [...OIDC_ALLOWED_ALGS];
  }
  if (!Array.isArray(algs) || algs.length === 0) {
    throw new Error("OIDC allowedAlgorithms must be a non-empty array");
  }
  for (const alg of algs) {
    if (!OIDC_ALLOWED_ALGS.includes(alg)) {
      throw new Error(
        `OIDC verifier forbids algorithm '${String(alg)}' (only EdDSA and RS256 are allowed)`
      );
    }
  }
  return [...new Set(algs)];
}

export function generateOidcKeyPair(options = {}) {
  const alg = options.alg ?? "RS256";
  if (!OIDC_ALLOWED_ALGS.includes(alg)) {
    throw new Error(`Unsupported OIDC key algorithm '${String(alg)}'`);
  }
  if (alg === "EdDSA") {
    const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
    const rawPublic = publicKey.export({ format: "jwk" });
    const x = String(rawPublic.x ?? "");
    const kid =
      options.kid ??
      `oidc-ed25519-${crypto
        .createHash("sha256")
        .update(x)
        .digest("hex")
        .slice(0, 12)}`;
    return {
      kid,
      alg: "EdDSA",
      publicJwk: {
        kty: "OKP",
        crv: "Ed25519",
        x,
        kid,
        use: "sig",
        alg: "EdDSA",
      },
      publicKey,
      privateKey,
    };
  }

  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
    modulusLength: 2048,
  });
  const rawPublic = publicKey.export({ format: "jwk" });
  const n = String(rawPublic.n ?? "");
  const e = String(rawPublic.e ?? "");
  const kid =
    options.kid ??
    `oidc-rs256-${crypto
      .createHash("sha256")
      .update(`${n}.${e}`)
      .digest("hex")
      .slice(0, 12)}`;
  return {
    kid,
    alg: "RS256",
    publicJwk: {
      kty: "RSA",
      n,
      e,
      kid,
      use: "sig",
      alg: "RS256",
    },
    publicKey,
    privateKey,
  };
}

export function parsePublicOidcJwk(
  jwk,
  allowedAlgorithms = OIDC_ALLOWED_ALGS
) {
  const allowed = normalizeAllowedOidcAlgs(allowedAlgorithms);
  if (!jwk || typeof jwk !== "object" || Array.isArray(jwk)) {
    return null;
  }
  for (const field of PRIVATE_JWK_FIELDS) {
    if (field in jwk) {
      throw new Error(
        `OIDC public JWK must not contain private key parameter '${field}'`
      );
    }
  }
  if (typeof jwk.kid !== "string" || jwk.kid.length === 0) {
    return null;
  }
  if (jwk.use !== undefined && jwk.use !== "sig") {
    return null;
  }

  if (jwk.kty === "OKP" && jwk.crv === "Ed25519") {
    if (jwk.alg !== undefined && jwk.alg !== "EdDSA") {
      return null;
    }
    if (!allowed.includes("EdDSA")) {
      return null;
    }
    if (typeof jwk.x !== "string" || jwk.x.length === 0) {
      return null;
    }
    const publicKey = crypto.createPublicKey({
      key: { kty: "OKP", crv: "Ed25519", x: jwk.x },
      format: "jwk",
    });
    return {
      kid: jwk.kid,
      alg: "EdDSA",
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

  if (jwk.kty === "RSA") {
    if (jwk.alg !== undefined && jwk.alg !== "RS256") {
      return null;
    }
    if (!allowed.includes("RS256")) {
      return null;
    }
    if (
      typeof jwk.n !== "string" ||
      jwk.n.length === 0 ||
      typeof jwk.e !== "string" ||
      jwk.e.length === 0
    ) {
      return null;
    }
    const publicKey = crypto.createPublicKey({
      key: { kty: "RSA", n: jwk.n, e: jwk.e },
      format: "jwk",
    });
    return {
      kid: jwk.kid,
      alg: "RS256",
      publicJwk: {
        kty: "RSA",
        n: jwk.n,
        e: jwk.e,
        kid: jwk.kid,
        use: "sig",
        alg: "RS256",
      },
      publicKey,
    };
  }

  return null;
}

export function issueOidcIdToken(claims, keyPair, options = {}) {
  const alg = options.alg ?? keyPair?.alg;
  const kid = options.kid ?? keyPair?.kid;
  const privateKey = keyPair?.privateKey;
  if (
    !OIDC_ALLOWED_ALGS.includes(alg) ||
    !(privateKey instanceof crypto.KeyObject) ||
    typeof kid !== "string" ||
    !kid
  ) {
    throw new Error("Valid OIDC EdDSA or RS256 keyPair is required");
  }
  const nowSec = options.nowSec ?? Math.floor(Date.now() / 1000);
  const ttlSec = options.ttlSec ?? 900;
  const payload = {
    iat: claims.iat ?? nowSec,
    nbf: claims.nbf ?? nowSec,
    exp: claims.exp ?? nowSec + ttlSec,
    ...claims,
  };
  const header = toBase64Url(
    JSON.stringify({ alg, typ: options.typ ?? "JWT", kid })
  );
  const body = toBase64Url(canonicalJson(payload));
  const signingInput = `${header}.${body}`;
  const sig =
    alg === "EdDSA"
      ? crypto.sign(null, Buffer.from(signingInput, "utf8"), privateKey)
      : crypto.sign("sha256", Buffer.from(signingInput, "utf8"), privateKey);
  return `${signingInput}.${toBase64Url(sig)}`;
}

export function mapOidcClaimsToAssuranceLevel(claims) {
  let acrRank = null;
  if (typeof claims.acr === "string" && claims.acr.trim().length > 0) {
    const acr = claims.acr.trim().toLowerCase();
    if (HIGH_ACR_VALUES.has(acr)) {
      acrRank = ASSURANCE_RANK.high;
    } else if (MEDIUM_ACR_VALUES.has(acr)) {
      acrRank = ASSURANCE_RANK.medium;
    } else if (LOW_ACR_VALUES.has(acr)) {
      acrRank = ASSURANCE_RANK.low;
    } else {
      acrRank = ASSURANCE_RANK.low;
    }
  }

  let amrRank = null;
  if (Array.isArray(claims.amr) && claims.amr.length > 0) {
    const amr = claims.amr
      .map((entry) => String(entry).trim().toLowerCase())
      .filter((entry) => entry.length > 0);
    const strongHardware = new Set(["hwk", "fido2", "webauthn", "phr"]);
    const multiFactorHints = new Set([
      "pwd",
      "otp",
      "totp",
      "sms",
      "swk",
      "bio",
      "fpt",
      "kba",
    ]);
    const distinctFactors = new Set(
      amr.filter((entry) => multiFactorHints.has(entry))
    );
    if (amr.some((entry) => strongHardware.has(entry))) {
      amrRank = ASSURANCE_RANK.high;
    } else if (amr.includes("mfa") || distinctFactors.size >= 2) {
      amrRank = ASSURANCE_RANK.medium;
    } else if (amr.length > 0) {
      amrRank = ASSURANCE_RANK.low;
    }
  }

  if (acrRank !== null && amrRank !== null) {
    return ASSURANCE_BY_RANK[Math.min(acrRank, amrRank)];
  }
  if (acrRank !== null) {
    return ASSURANCE_BY_RANK[acrRank];
  }
  if (amrRank !== null) {
    return ASSURANCE_BY_RANK[amrRank];
  }
  return "low";
}

export function createOidcSessionVerifier(options = {}) {
  const issuer = String(options.issuer ?? "").trim();
  const audience = String(options.audience ?? "").trim();
  if (!issuer || !audience) {
    throw new Error("OIDC verifier requires non-empty 'issuer' and 'audience'");
  }
  const allowedAlgorithms = normalizeAllowedOidcAlgs(options.allowedAlgorithms);
  const rawSkew = options.clockSkewSec ?? 30;
  if (typeof rawSkew !== "number" || !Number.isFinite(rawSkew) || rawSkew < 0 || rawSkew > 300) {
    throw new Error("OIDC clockSkewSec must be between 0 and 300 seconds");
  }
  const clockSkewSec = rawSkew;
  const cacheTtlMs = options.cacheTtlMs ?? 60_000;
  const timeoutMs = options.timeoutMs ?? 1500;
  const maxDiscoveryBytes = options.maxDiscoveryBytes ?? 64 * 1024;
  const fetchFn = options.fetchFn ?? globalThis.fetch;
  const explicitJwksUrl = options.jwksUrl ? String(options.jwksUrl).trim() : null;
  const hasPinnedPublicJwks =
    Array.isArray(options.publicJwks) && options.publicJwks.length > 0;
  const useDiscovery = !explicitJwksUrl && !hasPinnedPublicJwks;

  let cachedDiscovery = null;
  let discoveryExpiresAt = 0;
  let inFlightDiscovery = null;

  async function resolveDiscoveryMetadata() {
    if (cachedDiscovery && Date.now() < discoveryExpiresAt) {
      return cachedDiscovery;
    }
    if (inFlightDiscovery) {
      return inFlightDiscovery;
    }

    inFlightDiscovery = (async () => {
      let issuerUrl;
      try {
        issuerUrl = new URL(issuer);
      } catch {
        throw new Error(
          `OIDC discovery requires valid http/https issuer URL (got '${issuer}')`
        );
      }
      if (issuerUrl.protocol !== "http:" && issuerUrl.protocol !== "https:") {
        throw new Error(
          `OIDC discovery forbids issuer protocol '${issuerUrl.protocol}'`
        );
      }

      const allowedOrigins = new Set([issuerUrl.origin]);
      if (Array.isArray(options.allowedJwksOrigins)) {
        for (const rawOrigin of options.allowedJwksOrigins) {
          allowedOrigins.add(new URL(String(rawOrigin)).origin);
        }
      }

      const discoveryUrl = options.discoveryUrl
        ? String(options.discoveryUrl).trim()
        : `${issuer.replace(/\/$/, "")}/.well-known/openid-configuration`;

      const metadata = await fetchBoundedContractJson(discoveryUrl, {
        timeoutMs,
        maxBytes: maxDiscoveryBytes,
        allowedContentTypes: ["application/json"],
        fetchFn,
        label: "OIDC discovery",
      });

      if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
        throw new Error("Malformed OIDC discovery document");
      }
      if (metadata.issuer !== issuer) {
        throw new Error(
          `OIDC discovery issuer mismatch (expected '${issuer}', got '${String(metadata.issuer)}')`
        );
      }
      if (typeof metadata.jwks_uri !== "string" || !metadata.jwks_uri.trim()) {
        throw new Error("OIDC discovery document missing 'jwks_uri'");
      }

      let jwksUri;
      try {
        jwksUri = new URL(metadata.jwks_uri.trim());
      } catch {
        throw new Error(
          `OIDC discovery invalid jwks_uri '${String(metadata.jwks_uri)}'`
        );
      }
      if (jwksUri.protocol !== "http:" && jwksUri.protocol !== "https:") {
        throw new Error(
          `OIDC discovery forbids jwks_uri protocol '${jwksUri.protocol}'`
        );
      }
      if (!allowedOrigins.has(jwksUri.origin)) {
        throw new Error(
          `OIDC discovery jwks_uri origin '${jwksUri.origin}' does not match permitted origin '${issuerUrl.origin}'`
        );
      }

      let effectiveAlgorithms = [...allowedAlgorithms];
      if (metadata.id_token_signing_alg_values_supported !== undefined) {
        if (
          !Array.isArray(metadata.id_token_signing_alg_values_supported) ||
          metadata.id_token_signing_alg_values_supported.some(
            (v) => typeof v !== "string"
          )
        ) {
          throw new Error(
            "OIDC discovery 'id_token_signing_alg_values_supported' must be an array of strings"
          );
        }
        effectiveAlgorithms = allowedAlgorithms.filter((alg) =>
          metadata.id_token_signing_alg_values_supported.includes(alg)
        );
        if (effectiveAlgorithms.length === 0) {
          throw new Error(
            "OIDC discovery metadata advertises no permitted EdDSA or RS256 algorithms"
          );
        }
      }

      cachedDiscovery = {
        issuer: metadata.issuer,
        jwksUrl: jwksUri.toString(),
        effectiveAlgorithms,
      };
      discoveryExpiresAt = Date.now() + cacheTtlMs;
      return cachedDiscovery;
    })();

    try {
      return await inFlightDiscovery;
    } finally {
      inFlightDiscovery = null;
    }
  }

  const store = createRemoteJwksStore({
    jwksUrl: explicitJwksUrl,
    resolveJwksUrl: useDiscovery
      ? async () => (await resolveDiscoveryMetadata()).jwksUrl
      : undefined,
    publicJwks: options.publicJwks,
    parseJwk: (jwk) => parsePublicOidcJwk(jwk, allowedAlgorithms),
    emptyJwksError: "OIDC JWKS payload contains no valid EdDSA/RS256 keys",
    missingConfigError: "No OIDC jwksUrl or matching pinned public JWK configured",
    cacheTtlMs,
    timeoutMs,
    fetchFn,
  });

  async function verifySessionTokenAsync(token, nowSec) {
    const envelope = parseJwtEnvelope(token, allowedAlgorithms, [
      "JWT",
      "at+jwt",
      "AXR",
    ]);

    let activeAlgs = allowedAlgorithms;
    if (useDiscovery) {
      const discovery = await resolveDiscoveryMetadata();
      activeAlgs = discovery.effectiveAlgorithms;
      if (!activeAlgs.includes(envelope.alg)) {
        throw new Error(
          `OIDC discovery metadata does not support algorithm '${envelope.alg}'`
        );
      }
    }

    const keyEntry = await store.resolveKey(envelope.kid);
    if (!keyEntry) {
      throw new Error(`Unknown OIDC signing key '${envelope.kid}'`);
    }
    if (!activeAlgs.includes(keyEntry.alg) || keyEntry.alg !== envelope.alg) {
      throw new Error(
        `OIDC algorithm pinning mismatch: token uses '${envelope.alg}', JWK '${envelope.kid}' requires '${keyEntry.alg}'`
      );
    }

    const ok =
      envelope.alg === "EdDSA"
        ? crypto.verify(
            null,
            Buffer.from(envelope.signingInput, "utf8"),
            keyEntry.publicKey,
            envelope.signature
          )
        : crypto.verify(
            "sha256",
            Buffer.from(envelope.signingInput, "utf8"),
            keyEntry.publicKey,
            envelope.signature
          );
    if (!ok) {
      throw new Error("Invalid OIDC cryptographic signature");
    }

    let claims;
    try {
      claims = parseContractJson(fromBase64Url(envelope.bodyB64).toString("utf8"));
    } catch {
      throw new Error("Malformed OIDC token claims");
    }
    if (!claims || typeof claims !== "object" || Array.isArray(claims)) {
      throw new Error("Invalid OIDC claims object");
    }

    if (claims.iss !== issuer) {
      throw new Error(
        `OIDC issuer mismatch (expected '${issuer}', got '${String(claims.iss)}')`
      );
    }

    const audMatches =
      claims.aud === audience ||
      (Array.isArray(claims.aud) && claims.aud.includes(audience));
    if (!audMatches) {
      throw new Error(`OIDC audience mismatch (expected '${audience}')`);
    }

    if (typeof claims.sub !== "string" || claims.sub.trim().length === 0) {
      throw new Error("OIDC token missing valid 'sub' claim");
    }

    const checkSec = nowSec ?? Math.floor(Date.now() / 1000);
    if (typeof claims.exp !== "number" || !Number.isFinite(claims.exp)) {
      throw new Error("OIDC token missing numeric 'exp' claim");
    }
    if (checkSec - clockSkewSec >= claims.exp) {
      throw new Error("OIDC token expired");
    }
    if (claims.nbf !== undefined) {
      if (typeof claims.nbf !== "number" || !Number.isFinite(claims.nbf)) {
        throw new Error("OIDC token has non-numeric 'nbf' claim");
      }
      if (checkSec + clockSkewSec < claims.nbf) {
        throw new Error("OIDC token not yet active (nbf)");
      }
    }
    if (claims.iat !== undefined) {
      if (typeof claims.iat !== "number" || !Number.isFinite(claims.iat)) {
        throw new Error("OIDC token has non-numeric 'iat' claim");
      }
      if (checkSec + clockSkewSec < claims.iat) {
        throw new Error("OIDC token issued in the future beyond clock skew");
      }
    }

    const assuranceLevel = options.mapAssuranceLevel
      ? options.mapAssuranceLevel(claims)
      : mapOidcClaimsToAssuranceLevel(claims);
    if (!["low", "medium", "high"].includes(assuranceLevel)) {
      throw new Error("Mapped assuranceLevel is invalid");
    }

    const subjectType =
      typeof claims.subjectType === "string" &&
      ["human", "service", "delegated_agent"].includes(claims.subjectType)
        ? claims.subjectType
        : claims.sub.startsWith("svc:")
          ? "service"
          : "human";

    return {
      subjectId: claims.sub,
      subjectType,
      assuranceLevel,
    };
  }

  return {
    verifySessionTokenAsync,
    clearCache() {
      cachedDiscovery = null;
      discoveryExpiresAt = 0;
      store.clearCache();
    },
    getCachedKids: store.getCachedKids,
  };
}
