// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createOidcSessionVerifier,
  generateDecisionKeyPair,
  generateOidcKeyPair,
  issueOidcIdToken,
  issueSessionToken,
  mapOidcClaimsToAssuranceLevel,
  signDecisionToken,
} from "../../server/cryptoTokens.mjs";
import {
  startStaticClassifierServer,
  startStaticJwksServer,
} from "../../server/httpUtils.mjs";
import {
  OptionalDriverNotAvailableError,
  createPgCheckpointStore,
  createRedisCheckpointStore,
  createTempCheckpointFile,
  createTempSqlitePath,
  loadOptionalPgPool,
  loadOptionalRedisClient,
  resolveCheckpointStoreFromEnv,
  type PgPoolLike,
  type RedisClientLike,
} from "../../server/durableCheckpointStore.mjs";
import {
  ReplayDetectedError,
  createPgDownstreamStore,
  createRedisDownstreamStore,
  resolveDownstreamStoreFromEnv,
} from "../../server/downstreamStore.mjs";
import {
  startDownstreamServer,
  type DownstreamServerHandle,
} from "../../server/downstreamServer.mjs";
import {
  DEV_SESSION_SECRET,
  startRpasServer,
  type RpasServerHandle,
} from "../../server/rpasServer.mjs";
import {
  STAGE1_CLASSIFIER_JSON_SCHEMA,
  classifyWithGemini,
  classifyWithOpenAiCompatible,
  startStage1ClassifierProxyServer,
} from "../../server/stage1ClassifierProxy.mjs";
import { CAPABILITY_IDS } from "../catalog/capabilityCatalog";
import { getValidatedManifests } from "../catalog/providerManifests";
import { ContractValidationError } from "../contracts/jsonGuard.mjs";
import {
  MAX_VISIBLE_UI_CONTEXT_BYTES,
  validateScreenLayout,
  verifyOutcomeEvidenceDigest,
} from "../contracts/validators";
import { buildVisibleUiContext } from "../catalog/visibleUiContextBuilder";
import {
  resumeFromContinuityHandoff,
  runAxrPipeline,
  runAxrPipelineFromPrompt,
} from "../runtime/axrRuntime";
import { createHttpStage1Classifier } from "../runtime/intentIntake";
import { HttpDurableCheckpointClient } from "../runtime/durableStore";
import {
  HttpRpasTransport,
  RpasBoundaryClient,
  type RpasTransport,
} from "../runtime/rpasClient";
import { executeScenario } from "../scenarios/demoScenarios";

describe("AXR-POC-001 Gate 1: Signed RPAS Auth, Decision Signatures & Downstream API", () => {
  let server: RpasServerHandle;
  let highAssuranceToken: string;
  let lowAssuranceToken: string;

  beforeAll(async () => {
    server = await startRpasServer({ host: "127.0.0.1", port: 0 });
    highAssuranceToken = issueSessionToken(
      {
        subjectId: "user:finance-reviewer-104",
        subjectType: "human",
        assuranceLevel: "high",
      },
      DEV_SESSION_SECRET
    );
    lowAssuranceToken = issueSessionToken(
      {
        subjectId: "user:finance-reviewer-104",
        subjectType: "human",
        assuranceLevel: "low",
      },
      DEV_SESSION_SECRET
    );
  });

  afterAll(async () => {
    await server.close();
  });

  it("exposes /healthz and mutates downstream invoice ledger only with signed RPAS decision", async () => {
    const downstream: DownstreamServerHandle = await startDownstreamServer({
      host: "127.0.0.1",
      port: 0,
      jwksUrl: `${server.url}/.well-known/jwks.json`,
    });
    try {
      const healthRes = await fetch(`${server.url}/healthz`);
      expect(healthRes.status).toBe(200);
      expect(await healthRes.json()).toEqual({
        status: "ok",
        service: "rpas-boundary",
      });

      const initialInvoice = await (
        await fetch(`${downstream.url}/v1/invoices/4821`)
      ).json();
      expect(initialInvoice.status).toBe("pending_exception");

      const client = new RpasBoundaryClient(
        new HttpRpasTransport(server.url, { downstreamUrl: downstream.url }),
        { timeoutMs: 3000, sessionToken: highAssuranceToken }
      );
      const res = await executeScenario("radix-to-fluent-allow", {
        rpasClient: client,
      });

      expect(res.activeSnapshot.rpasModeLabel).toContain("Downstream");
      expect(res.activeSnapshot.boundaryFailClosed).toBe(false);
      expect(res.activeSnapshot.decision.verdict).toBe("allow");
      expect(res.activeSnapshot.decisionToken).toBeTruthy();
      expect(res.activeSnapshot.downstreamResult?.executed).toBe(true);
      expect(res.activeSnapshot.downstreamResult?.invoiceStatus).toBe(
        "approved"
      );
      expect(res.activeSnapshot.outcomeEvidence.executionCompletionStatus).toBe(
        "completed"
      );
      expect(res.activeSnapshot.outcomeEvidence.businessOutcomeStatus).toBe(
        "achieved"
      );

      const mutatedInvoice = await (
        await fetch(`${downstream.url}/v1/invoices/4821`)
      ).json();
      expect(mutatedInvoice.status).toBe("approved");
      expect(mutatedInvoice.mutations.length).toBeGreaterThanOrEqual(1);
    } finally {
      await downstream.close();
    }
  });

  it("records completed execution with businessOutcomeStatus='not_achieved' when downstream ERP hold is active", async () => {
    const heldDownstream = await startDownstreamServer({
      host: "127.0.0.1",
      port: 0,
      jwksUrl: `${server.url}/.well-known/jwks.json`,
      erpHoldActive: true,
    });
    try {
      const client = new RpasBoundaryClient(
        new HttpRpasTransport(server.url, { downstreamUrl: heldDownstream.url }),
        { timeoutMs: 3000, sessionToken: highAssuranceToken }
      );
      const res = await executeScenario("radix-to-fluent-allow", {
        rpasClient: client,
      });

      expect(res.activeSnapshot.downstreamResult?.executed).toBe(true);
      expect(res.activeSnapshot.downstreamResult?.invoiceStatus).toBe(
        "erp_hold"
      );
      expect(res.activeSnapshot.outcomeEvidence.executionCompletionStatus).toBe(
        "completed"
      );
      expect(res.activeSnapshot.outcomeEvidence.businessOutcomeStatus).toBe(
        "not_achieved"
      );
    } finally {
      await heldDownstream.close();
    }
  });

  it("rejects unauthenticated requests (401) and fails AXR closed", async () => {
    const noAuthClient = new RpasBoundaryClient(
      new HttpRpasTransport(server.url)
    );
    const res = await executeScenario("radix-to-fluent-allow", {
      rpasClient: noAuthClient,
    });

    expect(res.activeSnapshot.boundaryFailClosed).toBe(true);
    expect(res.activeSnapshot.decision.verdict).toBe("fail_closed_fallback");
    expect(res.activeSnapshot.decisionToken).toBeNull();
    expect(res.activeSnapshot.activeSlot.fallbackActive).toBe(true);
  });

  it("rejects spoofed caller subject escalation (403) when Bearer token is low assurance", async () => {
    const validClient = new RpasBoundaryClient(
      new HttpRpasTransport(server.url),
      { sessionToken: highAssuranceToken }
    );
    const validRun = await executeScenario("radix-to-fluent-allow", {
      rpasClient: validClient,
    });

    const spoofRes = await fetch(`${server.url}/v1/rpas/evaluate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${lowAssuranceToken}`,
      },
      body: JSON.stringify({
        experience: validRun.activeSnapshot.experience,
        manifest: validRun.activeSnapshot.manifest,
        requestedCapabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
        requestedAction: "approve_invoice_variance",
        resourceScope: "urn:fui:finance:invoice:4821",
        subject: {
          subjectId: "user:finance-reviewer-104",
          subjectType: "human",
          assuranceLevel: "high",
        },
        evaluatedStage: "governance_evaluation",
        policyFixture: { mode: "allow" },
        nowIso: "2026-12-20T18:01:05Z",
      }),
    });
    expect(spoofRes.status).toBe(403);
  });

  it("enforces low-assurance deny over authenticated HTTP RPAS", async () => {
    const client = new RpasBoundaryClient(new HttpRpasTransport(server.url), {
      sessionToken: lowAssuranceToken,
    });
    const res = await executeScenario("rpas-deny-low-assurance", {
      rpasClient: client,
    });

    expect(res.activeSnapshot.boundaryFailClosed).toBe(false);
    expect(res.activeSnapshot.decision.verdict).toBe("deny");
    expect(res.activeSnapshot.activeSlot.fallbackActive).toBe(true);
    expect(res.activeSnapshot.activeSlot.capabilityId).toBe(
      CAPABILITY_IDS.ACCESSIBLE_FALLBACK
    );
  });

  it("rejects tampered AuthorizationDecision or missing decisionToken at downstream mutating boundary", async () => {
    const downstream = await startDownstreamServer({
      host: "127.0.0.1",
      port: 0,
      jwksUrl: `${server.url}/.well-known/jwks.json`,
    });
    try {
      const client = new RpasBoundaryClient(
        new HttpRpasTransport(server.url),
        { sessionToken: lowAssuranceToken }
      );
      const deniedRun = await executeScenario("rpas-deny-low-assurance", {
        rpasClient: client,
      });

      const forgedDecision = {
        ...deniedRun.activeSnapshot.decision,
        verdict: "allow",
        grantedCapabilities: [CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW],
        fallbackMode: "none",
      };

      const tamperedRes = await fetch(`${downstream.url}/v1/downstream/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision: forgedDecision,
          decisionToken: deniedRun.activeSnapshot.decisionToken,
          experience: deniedRun.activeSnapshot.experience,
          capabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
          requestedAction: "approve_invoice_variance",
          nowIso: "2026-12-20T18:00:01Z",
        }),
      });
      expect(tamperedRes.status).toBe(403);

      const unsignedRes = await fetch(`${downstream.url}/v1/downstream/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision: forgedDecision,
          experience: deniedRun.activeSnapshot.experience,
          capabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
          requestedAction: "approve_invoice_variance",
          nowIso: "2026-12-20T18:00:01Z",
        }),
      });
      expect(unsignedRes.status).toBe(403);

      const untouchedInvoice = await (
        await fetch(`${downstream.url}/v1/invoices/4821`)
      ).json();
      expect(untouchedInvoice.status).toBe("pending_exception");
      expect(untouchedInvoice.mutations).toHaveLength(0);
    } finally {
      await downstream.close();
    }
  });

  it("fails closed on AbortController timeout against slow HTTP RPAS", async () => {
    const slowServer = await startRpasServer({
      host: "127.0.0.1",
      port: 0,
      artificialDelayMs: 250,
    });
    try {
      const client = new RpasBoundaryClient(
        new HttpRpasTransport(slowServer.url),
        { timeoutMs: 35, sessionToken: highAssuranceToken }
      );
      const res = await executeScenario("radix-to-fluent-allow", {
        rpasClient: client,
      });

      expect(res.activeSnapshot.boundaryFailClosed).toBe(true);
      expect(res.activeSnapshot.decision.verdict).toBe("fail_closed_fallback");
      expect(res.activeSnapshot.decision.grantedCapabilities).toEqual([]);
      expect(res.activeSnapshot.activeSlot.fallbackActive).toBe(true);
      expect(res.activeSnapshot.outcomeEvidence.executionCompletionStatus).toBe(
        "blocked_fail_closed"
      );
    } finally {
      await slowServer.close();
    }
  });

  it("fails closed when HTTP RPAS returns duplicate-key malformed JSON", async () => {
    const corruptServer = await startRpasServer({
      host: "127.0.0.1",
      port: 0,
      corruptedEvaluateBody: '{"verdict":"allow","verdict":"deny"}',
    });
    try {
      const client = new RpasBoundaryClient(
        new HttpRpasTransport(corruptServer.url),
        { sessionToken: highAssuranceToken }
      );
      const res = await executeScenario("radix-to-fluent-allow", {
        rpasClient: client,
      });

      expect(res.activeSnapshot.boundaryFailClosed).toBe(true);
      expect(res.activeSnapshot.decision.verdict).toBe("fail_closed_fallback");
      expect(res.activeSnapshot.activeSlot.fallbackActive).toBe(true);
    } finally {
      await corruptServer.close();
    }
  });

  it("fails closed when HTTP RPAS endpoint is unreachable", async () => {
    const closedServer = await startRpasServer({ host: "127.0.0.1", port: 0 });
    const unreachableUrl = closedServer.url;
    await closedServer.close();

    const client = new RpasBoundaryClient(
      new HttpRpasTransport(unreachableUrl),
      { timeoutMs: 500, sessionToken: highAssuranceToken }
    );
    const res = await executeScenario("radix-to-fluent-allow", {
      rpasClient: client,
    });

    expect(res.activeSnapshot.boundaryFailClosed).toBe(true);
    expect(res.activeSnapshot.decision.verdict).toBe("fail_closed_fallback");
    expect(res.activeSnapshot.activeSlot.fallbackActive).toBe(true);
  });

  it("rejects authority-leaking ExperienceInstance (400) and unsigned verification (403)", async () => {
    const client = new RpasBoundaryClient(new HttpRpasTransport(server.url), {
      sessionToken: highAssuranceToken,
    });
    const validRun = await executeScenario("radix-to-fluent-allow", {
      rpasClient: client,
    });

    const badExperience = {
      ...validRun.activeSnapshot.experience,
      grantedPermissions: ["admin:all"],
    };
    const evalReject = await fetch(`${server.url}/v1/rpas/evaluate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${highAssuranceToken}`,
      },
      body: JSON.stringify({
        experience: badExperience,
        manifest: validRun.activeSnapshot.manifest,
      }),
    });
    expect(evalReject.status).toBe(400);

    const execReject = await fetch(`${server.url}/v1/rpas/verify-execution`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        decision: validRun.activeSnapshot.decision,
        decisionToken: "forged.token.sig",
        experience: validRun.activeSnapshot.experience,
        capabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
        requestedAction: "approve_invoice_variance",
        nowIso: "2026-12-20T18:01:06Z",
      }),
    });
    expect(execReject.status).toBe(403);
    const body = (await execReject.json()) as { allowed: boolean };
    expect(body.allowed).toBe(false);
  });

  it("enforces Content-Type 415, body-size 413, and non-JSON proxy errors fail closed", async () => {
    const wrongTypeRes = await fetch(`${server.url}/v1/rpas/evaluate`, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain",
        Authorization: `Bearer ${highAssuranceToken}`,
      },
      body: "{}",
    });
    expect(wrongTypeRes.status).toBe(415);

    const smallLimitServer = await startRpasServer({
      host: "127.0.0.1",
      port: 0,
      maxBodyBytes: 128,
    });
    try {
      const oversizedRes = await fetch(`${smallLimitServer.url}/v1/rpas/evaluate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${highAssuranceToken}`,
        },
        body: JSON.stringify({ pad: "x".repeat(256) }),
      });
      expect(oversizedRes.status).toBe(413);
    } finally {
      await smallLimitServer.close();
    }

    const htmlProxyClient = new RpasBoundaryClient({
      modeLabel: "Proxy Error Stub",
      async postJson() {
        return {
          status: 403,
          rawBody: "<html><body>Forbidden Proxy</body></html>",
        };
      },
    });
    const res = await executeScenario("radix-to-fluent-allow", {
      rpasClient: htmlProxyClient,
    });
    expect(res.activeSnapshot.boundaryFailClosed).toBe(true);
    expect(res.activeSnapshot.decision.verdict).toBe("fail_closed_fallback");
    expect(res.activeSnapshot.activeSlot.fallbackActive).toBe(true);

    const execNonJson = await htmlProxyClient.verifyExecution({
      decision: res.activeSnapshot.decision,
      experience: res.activeSnapshot.experience,
      capabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
      requestedAction: "approve_invoice_variance",
      nowIso: "2026-12-20T18:01:06Z",
    });
    expect(execNonJson.allowed).toBe(false);
    expect(execNonJson.boundaryFailClosed).toBe(true);
  });

  it("blocks replay of an already-consumed AuthorizationDecision token at downstream boundary", async () => {
    const downstream = await startDownstreamServer({
      host: "127.0.0.1",
      port: 0,
      jwksUrl: `${server.url}/.well-known/jwks.json`,
    });
    try {
      const client = new RpasBoundaryClient(
        new HttpRpasTransport(server.url, { downstreamUrl: downstream.url }),
        { timeoutMs: 3000, sessionToken: highAssuranceToken }
      );
      const validRun = await executeScenario("radix-to-fluent-allow", {
        rpasClient: client,
      });
      expect(validRun.activeSnapshot.downstreamResult?.executed).toBe(true);

      const beforeReplay = await (
        await fetch(`${downstream.url}/v1/invoices/4821`)
      ).json();
      expect(beforeReplay.mutations).toHaveLength(2);

      const replayRes = await fetch(`${downstream.url}/v1/downstream/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision: validRun.activeSnapshot.decision,
          decisionToken: validRun.activeSnapshot.decisionToken,
          experience: validRun.activeSnapshot.experience,
          capabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
          requestedAction: "approve_invoice_variance",
          nowIso: "2026-12-20T18:01:06Z",
        }),
      });
      expect(replayRes.status).toBe(403);
      const replayBody = (await replayRes.json()) as {
        executed: boolean;
        reason: string;
      };
      expect(replayBody.executed).toBe(false);
      expect(replayBody.reason).toMatch(/Replay detected/i);

      const invoice = await (
        await fetch(`${downstream.url}/v1/invoices/4821`)
      ).json();
      expect(invoice.mutations).toHaveLength(2);
    } finally {
      await downstream.close();
    }
  });

  it("validates /v1/rpas/context-exposure via Ajv and fails closed on leaked context keys", async () => {
    const invalidCapRes = await fetch(`${server.url}/v1/rpas/context-exposure`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${highAssuranceToken}`,
      },
      body: JSON.stringify({
        subject: {
          subjectId: "user:finance-reviewer-104",
          subjectType: "human",
          assuranceLevel: "high",
        },
        capability: { capabilityId: "invalid-incomplete" },
        rawContext: { locale: "en-US" },
      }),
    });
    expect(invalidCapRes.status).toBe(400);

    const manifests = getValidatedManifests();
    const fluentCap = manifests["fluent-ui"].capabilities[0];
    const client = new RpasBoundaryClient(new HttpRpasTransport(server.url), {
      sessionToken: highAssuranceToken,
    });
    const leakyAttempt = await client.checkContextExposure({
      subject: {
        subjectId: "user:finance-reviewer-104",
        subjectType: "human",
        assuranceLevel: "high",
      },
      capability: fluentCap,
      rawContext: {
        locale: "en-US",
        accessToken: "should-be-blocked-by-response-schema",
      },
    });
    expect(leakyAttempt.boundaryFailClosed).toBe(true);
    expect(leakyAttempt.clearedContext).toEqual({});
    expect(leakyAttempt.redactedFields).toEqual(["locale", "accessToken"]);
  });

  it("persists durableStateRef checkpoints across process restarts without inherited authority", async () => {
    const tempFile = createTempCheckpointFile();
    const durableKeyPair = generateDecisionKeyPair();
    const downstream = await startDownstreamServer({
      host: "127.0.0.1",
      port: 0,
      publicJwks: [durableKeyPair.publicJwk],
    });
    const server1 = await startRpasServer({
      host: "127.0.0.1",
      port: 0,
      decisionKeyPair: durableKeyPair,
      checkpointFilePath: tempFile.filePath,
    });

    let durableStateRef = "";
    try {
      const client1 = new RpasBoundaryClient(new HttpRpasTransport(server1.url), {
        sessionToken: highAssuranceToken,
      });
      const initialSwap = await executeScenario("radix-to-fluent-allow", {
        rpasClient: client1,
      });
      const handoff = initialSwap.handoff!;
      durableStateRef = handoff.durableStateRef;

      const store1 = new HttpDurableCheckpointClient(
        server1.url,
        highAssuranceToken
      );
      const saved = await store1.saveCheckpoint({
        handoff,
        experience: initialSwap.activeSnapshot.experience,
      });
      expect(saved.durableStateRef).toBe(durableStateRef);
      expect(saved.experience?.authorizationDecisionRef).toBeNull();

      // Reject stale sequence regression and unauthenticated reads.
      await expect(
        store1.saveCheckpoint({ handoff })
      ).rejects.toThrow(/HTTP 400/);

      const unauthGet = await fetch(
        `${server1.url}/v1/axr/checkpoints/${encodeURIComponent(durableStateRef)}`
      );
      expect(unauthGet.status).toBe(401);
    } finally {
      await server1.close();
    }

    // Boot fresh server2 from the same JSONL file to simulate process restart.
    const server2 = await startRpasServer({
      host: "127.0.0.1",
      port: 0,
      decisionKeyPair: durableKeyPair,
      checkpointFilePath: tempFile.filePath,
    });
    try {
      const store2 = new HttpDurableCheckpointClient(
        server2.url,
        highAssuranceToken
      );
      const recovered = await store2.loadCheckpoint(durableStateRef);
      expect(recovered).not.toBeNull();
      expect(recovered?.handoff.inheritedPermissionsAllowed).toBe(false);
      expect(recovered?.handoff.reverificationRequired).toBe(true);
      expect(recovered?.experience?.authorizationDecisionRef).toBeNull();

      const manifests = getValidatedManifests();
      const client2 = new RpasBoundaryClient(
        new HttpRpasTransport(server2.url, { downstreamUrl: downstream.url }),
        { sessionToken: highAssuranceToken }
      );
      const resumed = await resumeFromContinuityHandoff({
        handoff: recovered!.handoff,
        targetManifest: manifests["fluent-ui"],
        requestedCapabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
        requestedAction: "approve_invoice_variance",
        resourceScope: "urn:fui:finance:invoice:4821",
        subject: {
          subjectId: "user:finance-reviewer-104",
          subjectType: "human",
          assuranceLevel: "high",
        },
        policyFixture: { mode: "allow" },
        rpasClient: client2,
        nowIso: "2026-12-20T18:05:00Z",
      });
      expect(resumed.decision.verdict).toBe("allow");
      expect(resumed.downstreamResult?.invoiceStatus).toBe("approved");
      expect(resumed.outcomeEvidence.businessOutcomeStatus).toBe("achieved");
    } finally {
      await server2.close();
      await downstream.close();
      tempFile.cleanup();
    }
  });
});

describe("AXR-POC-001 Gate 3: Dynamic Evidence Digest & Integrity Verification", () => {
  it("verifies downstream SHA-256 evidenceDigest and detects corrupted digests at Stage 7", async () => {
    const rpas = await startRpasServer({ host: "127.0.0.1", port: 0 });
    const downstream = await startDownstreamServer({
      host: "127.0.0.1",
      port: 0,
      jwksUrl: `${rpas.url}/.well-known/jwks.json`,
    });

    try {
      const token = issueSessionToken(
        {
          subjectId: "user:finance-reviewer-104",
          subjectType: "human",
          assuranceLevel: "high",
        },
        DEV_SESSION_SECRET
      );
      const httpTransport = new HttpRpasTransport(rpas.url, {
        downstreamUrl: downstream.url,
      });
      const client = new RpasBoundaryClient(httpTransport, {
        sessionToken: token,
      });

      const validRun = await executeScenario("probabilistic-prompt-intake", {
        rpasClient: client,
      });
      const dsResult = validRun.activeSnapshot.downstreamResult;
      expect(dsResult?.executed).toBe(true);
      expect(dsResult?.evidenceDigest).toMatch(/^sha256:[a-f0-9]{64}$/);
      expect(dsResult?.attestationRef).toMatch(
        /^urn:fui:attestation:downstream:/
      );
      expect(validRun.activeSnapshot.outcomeEvidence.evidenceDigest).toBe(
        dsResult?.evidenceDigest
      );

      await expect(
        verifyOutcomeEvidenceDigest(
          validRun.activeSnapshot.outcomeEvidence,
          validRun.activeSnapshot.attestedArtifact
        )
      ).resolves.toBeUndefined();

      await expect(
        verifyOutcomeEvidenceDigest(validRun.activeSnapshot.outcomeEvidence, {
          ...validRun.activeSnapshot.attestedArtifact,
          invoiceStatus: "tampered",
        })
      ).rejects.toThrow(/evidenceDigest mismatch/);

      const tamperedTransport: RpasTransport = {
        modeLabel: "Stubbed Downstream With Corrupted Digest",
        hasDownstreamBoundary: true,
        async postJson(endpoint, body, signal, headers) {
          const response = await httpTransport.postJson(
            endpoint,
            body,
            signal,
            headers
          );
          if (endpoint === "/v1/downstream/execute" && response.status === 200) {
            const payload = JSON.parse(response.rawBody) as Record<
              string,
              unknown
            >;
            payload.evidenceDigest = `sha256:${"0".repeat(64)}`;
            return {
              status: response.status,
              rawBody: JSON.stringify(payload),
            };
          }
          return response;
        },
      };

      const manifests = getValidatedManifests();
      const tamperedRun = await runAxrPipeline({
        experienceId: "exp-gate3-corrupt-digest",
        correlationId: "corr-gate3-corrupt-digest",
        durableStateRef: "state-gate3-corrupt-digest",
        manifest: manifests["fluent-ui"],
        requestedCapabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
        requestedAction: "approve_invoice_variance",
        resourceScope: "urn:fui:finance:invoice:4821",
        intent: {
          intentId: "intent-resolve-invoice-variance",
          goal: "Approve variance under corrupted downstream digest check",
          actionClass: "approve",
          interpretationMode: "probabilistic",
          interpretationConfidence: 0.91,
        },
        rawContext: {
          locale: "en-US",
          surfaceDensity: "compact",
          tenantId: "tenant-acme",
        },
        subject: {
          subjectId: "user:finance-reviewer-104",
          subjectType: "human",
          assuranceLevel: "high",
        },
        policyFixture: { mode: "allow" },
        rpasClient: new RpasBoundaryClient(tamperedTransport, {
          sessionToken: token,
        }),
        nowIso: "2026-12-20T18:25:00Z",
      });

      expect(tamperedRun.boundaryFailClosed).toBe(true);
      expect(tamperedRun.outcomeEvidence.boundaryChecksPassed).toBe(false);
      expect(tamperedRun.outcomeEvidence.businessOutcomeStatus).toBe(
        "indeterminate"
      );
      expect(
        tamperedRun.stageTrace.find(
          (stage) => stage.stage === "outcome_verification"
        )?.status
      ).toBe("blocked_fail_closed");
    } finally {
      await rpas.close();
      await downstream.close();
    }
  });
});

function decodeBase64UrlJson(segment: string): Record<string, unknown> {
  const padded = segment.replace(/-/g, "+").replace(/_/g, "/");
  const normalized = padded + "=".repeat((4 - (padded.length % 4)) % 4);
  return JSON.parse(atob(normalized)) as Record<string, unknown>;
}

function encodeBase64UrlJson(value: unknown): string {
  return btoa(JSON.stringify(value))
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

describe("AXR-POC-001 v0.4 Step 1: Ed25519 Decision Signing & JWKS Verification", () => {
  it("serves public-only Ed25519 JWKS, rotates keys without shared secrets, and blocks rogue/downgraded tokens", async () => {
    const rpas = await startRpasServer({ host: "127.0.0.1", port: 0 });
    const downstream = await startDownstreamServer({
      host: "127.0.0.1",
      port: 0,
      jwksUrl: `${rpas.url}/.well-known/jwks.json`,
    });

    try {
      const jwksRes = await fetch(`${rpas.url}/.well-known/jwks.json`);
      expect(jwksRes.status).toBe(200);
      const jwksBody = (await jwksRes.json()) as {
        keys: Array<Record<string, unknown>>;
      };
      expect(jwksBody.keys).toHaveLength(1);
      const initialKey = jwksBody.keys[0];
      expect(initialKey.kty).toBe("OKP");
      expect(initialKey.crv).toBe("Ed25519");
      expect(initialKey.alg).toBe("EdDSA");
      expect(initialKey.use).toBe("sig");
      expect("d" in initialKey).toBe(false);

      const token = issueSessionToken(
        {
          subjectId: "user:finance-reviewer-104",
          subjectType: "human",
          assuranceLevel: "high",
        },
        DEV_SESSION_SECRET
      );
      const client = new RpasBoundaryClient(
        new HttpRpasTransport(rpas.url, { downstreamUrl: downstream.url }),
        { sessionToken: token }
      );

      const run1 = await executeScenario("radix-to-fluent-allow", {
        rpasClient: client,
      });
      expect(run1.activeSnapshot.downstreamResult?.executed).toBe(true);
      const tokenParts = run1.activeSnapshot.decisionToken!.split(".");
      expect(tokenParts).toHaveLength(3);
      const header1 = decodeBase64UrlJson(tokenParts[0]);
      expect(header1.alg).toBe("EdDSA");
      expect(header1.typ).toBe("AXR");
      expect(header1.kid).toBe(initialKey.kid);

      // Rogue Ed25519 key pair claiming even the legitimate kid must be rejected.
      const attackerKey = generateDecisionKeyPair({
        kid: String(initialKey.kid),
      });
      const forgedEdToken = signDecisionToken(
        run1.activeSnapshot.decision as unknown as Record<string, unknown>,
        attackerKey
      );
      const rogueRes = await fetch(`${downstream.url}/v1/downstream/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision: run1.activeSnapshot.decision,
          decisionToken: forgedEdToken,
          experience: run1.activeSnapshot.experience,
          capabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
          requestedAction: "approve_invoice_variance",
          nowIso: "2026-12-20T18:30:00Z",
        }),
      });
      expect(rogueRes.status).toBe(403);

      // Algorithm-downgrade token (HS256 / alg: none) must be rejected before JWKS lookup.
      const downgradeToken = `${encodeBase64UrlJson({
        alg: "HS256",
        typ: "AXR",
        kid: initialKey.kid,
      })}.${tokenParts[1]}.invalidsig`;
      const downgradeRes = await fetch(
        `${downstream.url}/v1/downstream/execute`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            decision: run1.activeSnapshot.decision,
            decisionToken: downgradeToken,
            experience: run1.activeSnapshot.experience,
            capabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
            requestedAction: "approve_invoice_variance",
            nowIso: "2026-12-20T18:30:01Z",
          }),
        }
      );
      expect(downgradeRes.status).toBe(403);

      // Rotate RPAS Ed25519 key: downstream refreshes JWKS automatically on unknown kid.
      const rotated = rpas.rotateDecisionKey(undefined, {
        retainPrevious: true,
      });
      expect(rotated.kid).not.toBe(initialKey.kid);
      expect(rpas.getPublicJwks().keys).toHaveLength(2);

      const manifests = getValidatedManifests();
      const run2 = await runAxrPipeline({
        experienceId: "exp-v04-rotated-key",
        correlationId: "corr-v04-rotated-key",
        durableStateRef: "state-v04-rotated-key",
        manifest: manifests["fluent-ui"],
        requestedCapabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
        requestedAction: "approve_invoice_variance",
        resourceScope: "urn:fui:finance:invoice:4821",
        intent: {
          intentId: "intent-rotated-key",
          goal: "Approve variance after Ed25519 key rotation",
          actionClass: "approve",
          interpretationMode: "deterministic",
        },
        rawContext: {
          locale: "en-US",
          surfaceDensity: "compact",
          tenantId: "tenant-acme",
        },
        subject: {
          subjectId: "user:finance-reviewer-104",
          subjectType: "human",
          assuranceLevel: "high",
        },
        policyFixture: { mode: "allow" },
        rpasClient: client,
        nowIso: "2026-12-20T18:35:00Z",
      });
      expect(run2.downstreamResult?.executed).toBe(true);
      const header2 = decodeBase64UrlJson(run2.decisionToken!.split(".")[0]);
      expect(header2.kid).toBe(rotated.kid);

      // Retired key with retainPrevious=false must no longer verify at downstream.
      const unretainedKey = generateDecisionKeyPair();
      rpas.rotateDecisionKey(undefined, { retainPrevious: false });
      const retiredDecisionToken = signDecisionToken(
        run2.decision as unknown as Record<string, unknown>,
        unretainedKey
      );
      const retiredRes = await fetch(
        `${downstream.url}/v1/downstream/execute`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            decision: run2.decision,
            decisionToken: retiredDecisionToken,
            experience: run2.experience,
            capabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
            requestedAction: "approve_invoice_variance",
            nowIso: "2026-12-20T18:36:00Z",
          }),
        }
      );
      expect(retiredRes.status).toBe(403);
    } finally {
      await rpas.close();
      await downstream.close();
    }
  });

  it("fails downstream closed when JWKS is unconfigured, times out, returns 503, or leaks private 'd' fields", async () => {
    const rpas = await startRpasServer({ host: "127.0.0.1", port: 0 });
    const token = issueSessionToken(
      {
        subjectId: "user:finance-reviewer-104",
        subjectType: "human",
        assuranceLevel: "high",
      },
      DEV_SESSION_SECRET
    );
    const validRun = await executeScenario("radix-to-fluent-allow", {
      rpasClient: new RpasBoundaryClient(new HttpRpasTransport(rpas.url), {
        sessionToken: token,
      }),
    });

    const unconfiguredDownstream = await startDownstreamServer({
      host: "127.0.0.1",
      port: 0,
    });
    const rpas503 = await startRpasServer({
      host: "127.0.0.1",
      port: 0,
      jwksStatusCode: 503,
    });
    const downstream503 = await startDownstreamServer({
      host: "127.0.0.1",
      port: 0,
      jwksUrl: `${rpas503.url}/.well-known/jwks.json`,
    });
    const rpasSlowJwks = await startRpasServer({
      host: "127.0.0.1",
      port: 0,
      jwksDelayMs: 250,
    });
    const downstreamTimeout = await startDownstreamServer({
      host: "127.0.0.1",
      port: 0,
      jwksUrl: `${rpasSlowJwks.url}/.well-known/jwks.json`,
      jwksTimeoutMs: 40,
    });
    const rpasLeakyJwks = await startRpasServer({
      host: "127.0.0.1",
      port: 0,
      corruptJwksBody: JSON.stringify({
        keys: [
          {
            ...rpas.getPublicJwks().keys[0],
            d: "leaked-private-scalar",
          },
        ],
      }),
    });
    const downstreamLeaky = await startDownstreamServer({
      host: "127.0.0.1",
      port: 0,
      jwksUrl: `${rpasLeakyJwks.url}/.well-known/jwks.json`,
    });

    try {
      const payload = {
        decision: validRun.activeSnapshot.decision,
        decisionToken: validRun.activeSnapshot.decisionToken,
        experience: validRun.activeSnapshot.experience,
        capabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
        requestedAction: "approve_invoice_variance",
        nowIso: "2026-12-20T18:40:00Z",
      };

      for (const ds of [
        unconfiguredDownstream,
        downstream503,
        downstreamTimeout,
        downstreamLeaky,
      ]) {
        const res = await fetch(`${ds.url}/v1/downstream/execute`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        expect(res.status).toBe(403);
        const body = (await res.json()) as { executed: boolean };
        expect(body.executed).toBe(false);
      }
    } finally {
      await unconfiguredDownstream.close();
      await downstream503.close();
      await rpas503.close();
      await downstreamTimeout.close();
      await rpasSlowJwks.close();
      await downstreamLeaky.close();
      await rpasLeakyJwks.close();
      await rpas.close();
    }
  });
});

describe("AXR-POC-001 v0.4 Step 2: OIDC / JWKS Session Auth & Dev-Session Gating", () => {
  it("authenticates RS256 and EdDSA OIDC tokens via JWKS, rotates IdP keys, and maps acr/amr to assuranceLevel", async () => {
    const rsaKey = generateOidcKeyPair({ alg: "RS256" });
    const edKey = generateOidcKeyPair({ alg: "EdDSA" });
    const rotatedRsa = generateOidcKeyPair({ alg: "RS256" });
    const idpJwks = await startStaticJwksServer([
      rsaKey.publicJwk,
      edKey.publicJwk,
    ]);
    const rpas = await startRpasServer({
      host: "127.0.0.1",
      port: 0,
      oidc: {
        issuer: "https://idp.fui.test",
        audience: "https://rpas.fui.test",
        jwksUrl: idpJwks.jwksUrl,
        clockSkewSec: 15,
      },
    });
    const downstream = await startDownstreamServer({
      host: "127.0.0.1",
      port: 0,
      jwksUrl: `${rpas.url}/.well-known/jwks.json`,
    });

    try {
      const rsHighToken = issueOidcIdToken(
        {
          iss: "https://idp.fui.test",
          aud: "https://rpas.fui.test",
          sub: "user:finance-reviewer-104",
          acr: "urn:fui:assurance:high",
          amr: ["pwd", "hwk"],
        },
        rsaKey
      );
      const rsClient = new RpasBoundaryClient(
        new HttpRpasTransport(rpas.url, { downstreamUrl: downstream.url }),
        { sessionToken: rsHighToken }
      );
      const allowRes = await executeScenario("radix-to-fluent-allow", {
        rpasClient: rsClient,
      });
      expect(allowRes.activeSnapshot.boundaryFailClosed).toBe(false);
      expect(allowRes.activeSnapshot.decision.verdict).toBe("allow");
      expect(allowRes.activeSnapshot.downstreamResult?.executed).toBe(true);
      expect(allowRes.activeSnapshot.downstreamResult?.invoiceStatus).toBe(
        "approved"
      );

      // EdDSA OIDC token with array audience and fido2 MFA should also verify.
      const edHighToken = issueOidcIdToken(
        {
          iss: "https://idp.fui.test",
          aud: ["https://other.service", "https://rpas.fui.test"],
          sub: "user:finance-reviewer-104",
          amr: ["mfa", "fido2"],
        },
        edKey
      );
      const manifests = getValidatedManifests();
      const edClient = new RpasBoundaryClient(
        new HttpRpasTransport(rpas.url, { downstreamUrl: downstream.url }),
        { sessionToken: edHighToken }
      );
      const edRun = await runAxrPipeline({
        experienceId: "exp-oidc-eddsa-1",
        correlationId: "corr-oidc-eddsa-1",
        durableStateRef: "state-oidc-eddsa-1",
        manifest: manifests["fluent-ui"],
        requestedCapabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
        requestedAction: "approve_invoice_variance",
        resourceScope: "urn:fui:finance:invoice:4821",
        intent: {
          intentId: "intent-oidc-eddsa",
          goal: "Approve variance via EdDSA OIDC",
          actionClass: "approve",
          interpretationMode: "deterministic",
        },
        rawContext: {
          locale: "en-US",
          surfaceDensity: "compact",
          tenantId: "tenant-acme",
        },
        subject: {
          subjectId: "user:finance-reviewer-104",
          subjectType: "human",
          assuranceLevel: "high",
        },
        policyFixture: { mode: "allow" },
        rpasClient: edClient,
        nowIso: "2026-12-20T19:00:00Z",
      });
      expect(edRun.decision.verdict).toBe("allow");

      // Single-factor amr=['pwd'] downgrades high acr claim to 'low' (fail-closed intersection).
      expect(
        mapOidcClaimsToAssuranceLevel({
          acr: "urn:fui:assurance:high",
          amr: ["pwd"],
        })
      ).toBe("low");
      expect(mapOidcClaimsToAssuranceLevel({})).toBe("low");

      const downgradedToken = issueOidcIdToken(
        {
          iss: "https://idp.fui.test",
          aud: "https://rpas.fui.test",
          sub: "user:finance-reviewer-104",
          acr: "urn:fui:assurance:high",
          amr: ["pwd"],
        },
        rsaKey
      );
      const lowClient = new RpasBoundaryClient(new HttpRpasTransport(rpas.url), {
        sessionToken: downgradedToken,
      });
      const deniedRes = await executeScenario("rpas-deny-low-assurance", {
        rpasClient: lowClient,
      });
      expect(deniedRes.activeSnapshot.decision.verdict).toBe("deny");
      expect(deniedRes.activeSnapshot.decision.subject.assuranceLevel).toBe(
        "low"
      );

      // IdP key rotation via static JWKS endpoint.
      idpJwks.setKeys([rotatedRsa.publicJwk, edKey.publicJwk]);
      const rotatedToken = issueOidcIdToken(
        {
          iss: "https://idp.fui.test",
          aud: "https://rpas.fui.test",
          sub: "user:auditor-201",
          acr: "aal2",
          amr: ["pwd", "otp"],
        },
        rotatedRsa
      );
      const rotatedClient = new RpasBoundaryClient(
        new HttpRpasTransport(rpas.url),
        { sessionToken: rotatedToken }
      );
      const auditRun = await runAxrPipeline({
        experienceId: "exp-oidc-rotated-audit",
        correlationId: "corr-oidc-rotated-audit",
        durableStateRef: "state-oidc-rotated-audit",
        manifest: manifests.mui,
        requestedCapabilityId: CAPABILITY_IDS.AUDIT_TRAIL,
        requestedAction: "query_audit_entries",
        resourceScope: "urn:fui:audit:ledger:read",
        intent: {
          intentId: "intent-oidc-audit",
          goal: "Inspect audit ledger after OIDC rotation",
          actionClass: "read",
          interpretationMode: "deterministic",
        },
        rawContext: {
          locale: "en-US",
          surfaceDensity: "compact",
          tenantId: "tenant-acme",
        },
        subject: {
          subjectId: "user:auditor-201",
          subjectType: "human",
          assuranceLevel: "medium",
        },
        policyFixture: { mode: "allow" },
        rpasClient: rotatedClient,
        nowIso: "2026-12-20T19:01:00Z",
      });
      expect(auditRun.decision.verdict).toBe("allow");
      expect(auditRun.decision.subject.assuranceLevel).toBe("medium");
    } finally {
      await downstream.close();
      await rpas.close();
      await idpJwks.close();
    }
  });

  it("enforces strict algorithm pinning, clock-skew bounds, and rejects HS256/none on OIDC", async () => {
    const rsaKey = generateOidcKeyPair({ alg: "RS256" });
    const edKey = generateOidcKeyPair({ alg: "EdDSA" });
    const idpJwks = await startStaticJwksServer([
      rsaKey.publicJwk,
      edKey.publicJwk,
    ]);
    const oidcRpas = await startRpasServer({
      host: "127.0.0.1",
      port: 0,
      oidc: {
        issuer: "https://idp.fui.test",
        audience: "https://rpas.fui.test",
        jwksUrl: idpJwks.jwksUrl,
        clockSkewSec: 15,
      },
    });
    const mixedRpas = await startRpasServer({
      host: "127.0.0.1",
      port: 0,
      allowDevSessionAuth: true,
      oidc: {
        issuer: "https://idp.fui.test",
        audience: "https://rpas.fui.test",
        jwksUrl: idpJwks.jwksUrl,
        clockSkewSec: 15,
      },
    });

    try {
      expect(() =>
        createOidcSessionVerifier({
          issuer: "https://idp.fui.test",
          audience: "https://rpas.fui.test",
          jwksUrl: idpJwks.jwksUrl,
          allowedAlgorithms: ["HS256" as unknown as "RS256"],
        })
      ).toThrow(/forbids algorithm/);

      // Dev HS256 token rejected (401 -> fail closed) when OIDC is enabled without fallback.
      const devToken = issueSessionToken(
        {
          subjectId: "user:finance-reviewer-104",
          subjectType: "human",
          assuranceLevel: "high",
        },
        DEV_SESSION_SECRET
      );
      const devRes = await executeScenario("radix-to-fluent-allow", {
        rpasClient: new RpasBoundaryClient(
          new HttpRpasTransport(oidcRpas.url),
          { sessionToken: devToken }
        ),
      });
      expect(devRes.activeSnapshot.boundaryFailClosed).toBe(true);
      expect(devRes.activeSnapshot.decision.verdict).toBe(
        "fail_closed_fallback"
      );

      // Even with dev fallback enabled, an HS256 token claiming an OIDC issuer is rejected.
      const verifier = createOidcSessionVerifier({
        issuer: "https://idp.fui.test",
        audience: "https://rpas.fui.test",
        jwksUrl: idpJwks.jwksUrl,
        clockSkewSec: 15,
      });
      await expect(verifier.verifySessionTokenAsync(devToken)).rejects.toThrow(
        /disallowed JWT algorithm/i
      );

      const now = 1_800_000_000;
      const validBody = encodeBase64UrlJson({
        iss: "https://idp.fui.test",
        aud: "https://rpas.fui.test",
        sub: "user:finance-reviewer-104",
        acr: "urn:fui:assurance:high",
        iat: now,
        nbf: now,
        exp: now + 300,
      });
      const algNoneToken = `${encodeBase64UrlJson({
        alg: "none",
        typ: "JWT",
        kid: rsaKey.kid,
      })}.${validBody}.nosig`;
      await expect(
        verifier.verifySessionTokenAsync(algNoneToken, now)
      ).rejects.toThrow(/disallowed JWT algorithm/i);

      // Cross-algorithm pinning mismatch: RSA kid signed or labeled with EdDSA must reject.
      const eddsaOnRsaKid = `${encodeBase64UrlJson({
        alg: "EdDSA",
        typ: "JWT",
        kid: rsaKey.kid,
      })}.${validBody}.fakesig`;
      await expect(
        verifier.verifySessionTokenAsync(eddsaOnRsaKid, now)
      ).rejects.toThrow(/algorithm pinning mismatch/i);

      // Issuer, audience, expiration, and nbf clock-skew enforcement.
      const badIss = issueOidcIdToken(
        {
          iss: "https://evil.idp.test",
          aud: "https://rpas.fui.test",
          sub: "user:finance-reviewer-104",
          exp: now + 300,
        },
        rsaKey,
        { nowSec: now }
      );
      await expect(verifier.verifySessionTokenAsync(badIss, now)).rejects.toThrow(
        /issuer mismatch/i
      );

      const badAud = issueOidcIdToken(
        {
          iss: "https://idp.fui.test",
          aud: "https://other.api",
          sub: "user:finance-reviewer-104",
          exp: now + 300,
        },
        rsaKey,
        { nowSec: now }
      );
      await expect(verifier.verifySessionTokenAsync(badAud, now)).rejects.toThrow(
        /audience mismatch/i
      );

      const skewToken = issueOidcIdToken(
        {
          iss: "https://idp.fui.test",
          aud: "https://rpas.fui.test",
          sub: "user:finance-reviewer-104",
          acr: "urn:fui:assurance:high",
          iat: now,
          nbf: now + 5,
          exp: now + 10,
        },
        rsaKey
      );
      // Within +/-15s clockSkewSec: valid at `now` and `now + 20`.
      await expect(
        verifier.verifySessionTokenAsync(skewToken, now)
      ).resolves.toMatchObject({
        subjectId: "user:finance-reviewer-104",
        assuranceLevel: "high",
      });
      await expect(
        verifier.verifySessionTokenAsync(skewToken, now + 20)
      ).resolves.toMatchObject({ subjectId: "user:finance-reviewer-104" });
      // Beyond 15s skew: rejected on nbf and exp.
      await expect(
        verifier.verifySessionTokenAsync(skewToken, now - 15)
      ).rejects.toThrow(/not yet active/i);
      await expect(
        verifier.verifySessionTokenAsync(skewToken, now + 30)
      ).rejects.toThrow(/expired/i);

      // Private JWK parameters leaked via OIDC JWKS must fail closed.
      verifier.clearCache();
      idpJwks.setCorruptBody(
        JSON.stringify({
          keys: [{ ...edKey.publicJwk, d: "leaked-private-key" }],
        })
      );
      const edTok = issueOidcIdToken(
        {
          iss: "https://idp.fui.test",
          aud: "https://rpas.fui.test",
          sub: "user:finance-reviewer-104",
          exp: now + 300,
        },
        edKey,
        { nowSec: now }
      );
      await expect(
        verifier.verifySessionTokenAsync(edTok, now)
      ).rejects.toThrow(/private key parameter/i);

      // Mixed-mode server still fails closed against alg:none tokens.
      const mixedAlgNone = await fetch(`${mixedRpas.url}/v1/rpas/evaluate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${algNoneToken}`,
        },
        body: JSON.stringify({}),
      });
      expect(mixedAlgNone.status).toBe(401);
    } finally {
      await mixedRpas.close();
      await oidcRpas.close();
      await idpJwks.close();
    }
  });

  it("gates /v1/auth/dev-session by default and in production mode", async () => {
    const gatedDefault = await startRpasServer({ host: "127.0.0.1", port: 0 });
    const prodRpas = await startRpasServer({
      host: "127.0.0.1",
      port: 0,
      nodeEnv: "production",
      enableDevSessionEndpoint: true,
    });
    const devRpas = await startRpasServer({
      host: "127.0.0.1",
      port: 0,
      enableDevSessionEndpoint: true,
    });

    try {
      const defaultRes = await fetch(`${gatedDefault.url}/v1/auth/dev-session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: {
            subjectId: "user:finance-reviewer-104",
            subjectType: "human",
            assuranceLevel: "high",
          },
        }),
      });
      expect(defaultRes.status).toBe(403);

      const prodRes = await fetch(`${prodRpas.url}/v1/auth/dev-session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: {
            subjectId: "user:finance-reviewer-104",
            subjectType: "human",
            assuranceLevel: "high",
          },
        }),
      });
      expect(prodRes.status).toBe(403);

      const devRes = await fetch(`${devRpas.url}/v1/auth/dev-session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: {
            subjectId: "user:finance-reviewer-104",
            subjectType: "human",
            assuranceLevel: "high",
          },
        }),
      });
      expect(devRes.status).toBe(200);
      const minted = (await devRes.json()) as { sessionToken: string };
      expect(minted.sessionToken).toBeTruthy();

      const scenarioRes = await executeScenario("radix-to-fluent-allow", {
        rpasClient: new RpasBoundaryClient(new HttpRpasTransport(devRpas.url), {
          sessionToken: minted.sessionToken,
        }),
      });
      expect(scenarioRes.activeSnapshot.decision.verdict).toBe("allow");
    } finally {
      await prodRpas.close();
      await devRpas.close();
      await gatedDefault.close();
    }
  });
});

function createInMemoryRedisClient(): RedisClientLike {
  const kv = new Map<string, string>();
  const sets = new Map<string, Set<string>>();
  return {
    async get(key) {
      return kv.get(key) ?? null;
    },
    async set(key, value, ...args) {
      if (args.includes("NX") && kv.has(key)) {
        return null;
      }
      kv.set(key, value);
      return "OK";
    },
    async sAdd(key, member) {
      let s = sets.get(key);
      if (!s) {
        s = new Set();
        sets.set(key, s);
      }
      s.add(member);
      return 1;
    },
    async sMembers(key) {
      return Array.from(sets.get(key) ?? []);
    },
    async quit() {},
  };
}

function createInMemoryPgPool(): PgPoolLike {
  const checkpoints = new Map<
    string,
    {
      durable_state_ref: string;
      checkpoint_sequence: number;
      handoff_json: string;
      experience_json: string | null;
      saved_at: string;
    }
  >();
  const consumed = new Set<string>();
  const ledger = new Map<
    string,
    { invoice_id: string; status: string; erp_hold_active: boolean }
  >();
  const mutations: Array<{
    invoice_id: string;
    execution_record_id: string;
    decision_id: string;
    correlation_id: string;
    requested_action: string;
    actor_id: string;
    executed_at: string;
  }> = [];

  async function query(sql: string, values: unknown[] = []) {
    const normalized = sql.trim().replace(/\s+/g, " ");
    if (
      normalized.startsWith("CREATE TABLE") ||
      normalized === "BEGIN" ||
      normalized === "COMMIT" ||
      normalized === "ROLLBACK"
    ) {
      return { rows: [] };
    }
    if (normalized.startsWith("SELECT checkpoint_sequence FROM")) {
      const row = checkpoints.get(String(values[0]));
      return {
        rows: row ? [{ checkpoint_sequence: row.checkpoint_sequence }] : [],
      };
    }
    if (normalized.startsWith("INSERT INTO axr_checkpoints")) {
      const [ref, seq, handoffJson, expJson, savedAt] = values;
      checkpoints.set(String(ref), {
        durable_state_ref: String(ref),
        checkpoint_sequence: Number(seq),
        handoff_json: String(handoffJson),
        experience_json: expJson ? String(expJson) : null,
        saved_at: String(savedAt),
      });
      return { rows: [] };
    }
    if (normalized.startsWith("SELECT durable_state_ref, handoff_json")) {
      const row = checkpoints.get(String(values[0]));
      return { rows: row ? [row] : [] };
    }
    if (normalized.startsWith("SELECT durable_state_ref FROM")) {
      return {
        rows: Array.from(checkpoints.values()).map((r) => ({
          durable_state_ref: r.durable_state_ref,
        })),
      };
    }
    if (normalized.startsWith("INSERT INTO downstream_ledger (")) {
      const [invoiceId, status, erpHold] = values;
      if (!ledger.has(String(invoiceId))) {
        ledger.set(String(invoiceId), {
          invoice_id: String(invoiceId),
          status: String(status),
          erp_hold_active: Boolean(erpHold),
        });
      }
      return { rows: [] };
    }
    if (
      normalized.startsWith("SELECT invoice_id, status, erp_hold_active FROM")
    ) {
      const row = ledger.get(String(values[0]));
      return { rows: row ? [row] : [] };
    }
    if (normalized.startsWith("SELECT status, erp_hold_active FROM")) {
      const row = ledger.get(String(values[0]));
      return { rows: row ? [row] : [] };
    }
    if (
      normalized.startsWith(
        "SELECT execution_record_id, decision_id, correlation_id"
      )
    ) {
      return {
        rows: mutations.filter((m) => m.invoice_id === String(values[0])),
      };
    }
    if (normalized.startsWith("INSERT INTO downstream_consumed_decisions")) {
      const decisionId = String(values[0]);
      if (consumed.has(decisionId)) {
        return { rows: [] };
      }
      consumed.add(decisionId);
      return { rows: [{ decision_id: decisionId }] };
    }
    if (normalized.startsWith("SELECT COUNT(*)::int AS cnt FROM")) {
      const cnt = mutations.filter(
        (m) => m.invoice_id === String(values[0])
      ).length;
      return { rows: [{ cnt }] };
    }
    if (normalized.startsWith("UPDATE downstream_ledger")) {
      const [status, erpHold, invoiceId] = values;
      ledger.set(String(invoiceId), {
        invoice_id: String(invoiceId),
        status: String(status),
        erp_hold_active: Boolean(erpHold),
      });
      return { rows: [] };
    }
    if (normalized.startsWith("INSERT INTO downstream_ledger_mutations")) {
      const [
        invoice_id,
        execution_record_id,
        decision_id,
        correlation_id,
        requested_action,
        actor_id,
        executed_at,
      ] = values;
      mutations.push({
        invoice_id: String(invoice_id),
        execution_record_id: String(execution_record_id),
        decision_id: String(decision_id),
        correlation_id: String(correlation_id),
        requested_action: String(requested_action),
        actor_id: String(actor_id),
        executed_at: String(executed_at),
      });
      return { rows: [] };
    }
    throw new Error(`Unhandled mock PG SQL: ${normalized}`);
  }

  return {
    query,
    async connect() {
      return { query, release() {} };
    },
    async end() {},
  };
}

describe("AXR-POC-001 v0.5 Step 1: Managed SQLite & Pluggable Checkpoint/Replay Stores", () => {
  it("persists SQLite checkpoints & downstream replay/ledger state atomically across multi-instance runs and restarts", async () => {
    const rpasDb = createTempSqlitePath("rpas-checkpoints.sqlite");
    const downstreamDb = createTempSqlitePath("downstream-ledger.sqlite");
    const sharedKeyPair = generateDecisionKeyPair();
    const token = issueSessionToken(
      {
        subjectId: "user:finance-reviewer-104",
        subjectType: "human",
        assuranceLevel: "high",
      },
      DEV_SESSION_SECRET
    );

    const rpasA = await startRpasServer({
      host: "127.0.0.1",
      port: 0,
      decisionKeyPair: sharedKeyPair,
      checkpointDbPath: rpasDb.dbPath,
    });
    const rpasB = await startRpasServer({
      host: "127.0.0.1",
      port: 0,
      decisionKeyPair: sharedKeyPair,
      checkpointDbPath: rpasDb.dbPath,
    });
    const dsA = await startDownstreamServer({
      host: "127.0.0.1",
      port: 0,
      publicJwks: [sharedKeyPair.publicJwk],
      dbPath: downstreamDb.dbPath,
    });
    const dsB = await startDownstreamServer({
      host: "127.0.0.1",
      port: 0,
      publicJwks: [sharedKeyPair.publicJwk],
      dbPath: downstreamDb.dbPath,
    });

    let durableStateRef = "";
    let firstDecisionPayload: Record<string, unknown> | null = null;
    try {
      const clientA = new RpasBoundaryClient(
        new HttpRpasTransport(rpasA.url, { downstreamUrl: dsA.url }),
        { sessionToken: token }
      );
      const run1 = await executeScenario("radix-to-fluent-allow", {
        rpasClient: clientA,
      });
      expect(run1.activeSnapshot.downstreamResult?.executed).toBe(true);
      expect(run1.activeSnapshot.downstreamResult?.invoiceStatus).toBe(
        "approved"
      );
      firstDecisionPayload = {
        decision: run1.activeSnapshot.decision,
        decisionToken: run1.activeSnapshot.decisionToken,
        experience: run1.activeSnapshot.experience,
        capabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
        requestedAction: "approve_invoice_variance",
        nowIso: "2026-12-20T18:02:00Z",
      };

      const handoffSeq2 = run1.handoff!;
      durableStateRef = handoffSeq2.durableStateRef;

      // Save via instance A, read and verify monotonic sequence enforcement on instance B.
      const storeClientA = new HttpDurableCheckpointClient(rpasA.url, token);
      const storeClientB = new HttpDurableCheckpointClient(rpasB.url, token);
      await storeClientA.saveCheckpoint({
        handoff: handoffSeq2,
        experience: run1.activeSnapshot.experience,
      });

      const readOnB = await storeClientB.loadCheckpoint(durableStateRef);
      expect(readOnB?.handoff.checkpointSequence).toBe(2);
      expect(readOnB?.experience?.authorizationDecisionRef).toBeNull();

      await expect(
        storeClientB.saveCheckpoint({ handoff: handoffSeq2 })
      ).rejects.toThrow(/HTTP 400/);

      await storeClientB.saveCheckpoint({
        handoff: { ...handoffSeq2, checkpointSequence: 3 },
        experience: run1.activeSnapshot.experience,
      });

      // Instance B sees committed invoice 'approved' + mutations from instance A (Radix + Fluent = 2).
      const dsBInvoice = await (
        await fetch(`${dsB.url}/v1/invoices/4821`)
      ).json();
      expect(dsBInvoice.status).toBe("approved");
      expect(dsBInvoice.mutations).toHaveLength(2);

      // Replaying run1's consumed decision against instance B must fail with 403.
      const crossInstanceReplay = await fetch(
        `${dsB.url}/v1/downstream/execute`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(firstDecisionPayload),
        }
      );
      expect(crossInstanceReplay.status).toBe(403);
      const crossReplayBody = (await crossInstanceReplay.json()) as {
        reason: string;
      };
      expect(crossReplayBody.reason).toMatch(/Replay detected/i);

      // Concurrent dual-submit of a fresh RPAS decision across dsA & dsB: exactly one commits.
      const manifests = getValidatedManifests();
      const raceRun = await executeScenario("radix-to-fluent-allow", {
        rpasClient: new RpasBoundaryClient(new HttpRpasTransport(rpasB.url), {
          sessionToken: token,
        }),
      });
      const racePayload = {
        decision: raceRun.activeSnapshot.decision,
        decisionToken: raceRun.activeSnapshot.decisionToken,
        experience: raceRun.activeSnapshot.experience,
        capabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
        requestedAction: "approve_invoice_variance",
        nowIso: "2026-12-20T18:02:30Z",
      };
      const [resA, resB] = await Promise.all([
        fetch(`${dsA.url}/v1/downstream/execute`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(racePayload),
        }),
        fetch(`${dsB.url}/v1/downstream/execute`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(racePayload),
        }),
      ]);
      expect([resA.status, resB.status].sort()).toEqual([200, 403]);
      expect(manifests["fluent-ui"].providerId).toBe("fluent-ui");
    } finally {
      await rpasA.close();
      await rpasB.close();
      await dsA.close();
      await dsB.close();
    }

    // Boot fresh restarted instances C from the same SQLite DBs.
    const rpasC = await startRpasServer({
      host: "127.0.0.1",
      port: 0,
      decisionKeyPair: sharedKeyPair,
      checkpointDbPath: rpasDb.dbPath,
    });
    const dsC = await startDownstreamServer({
      host: "127.0.0.1",
      port: 0,
      publicJwks: [sharedKeyPair.publicJwk],
      dbPath: downstreamDb.dbPath,
    });
    try {
      const storeClientC = new HttpDurableCheckpointClient(rpasC.url, token);
      const recovered = await storeClientC.loadCheckpoint(durableStateRef);
      expect(recovered?.handoff.checkpointSequence).toBe(3);
      expect(recovered?.experience?.authorizationDecisionRef).toBeNull();

      // Restarted downstream C retains 'approved' status and all 3 mutations, and still blocks replay.
      const invoiceC = await (
        await fetch(`${dsC.url}/v1/invoices/4821`)
      ).json();
      expect(invoiceC.status).toBe("approved");
      expect(invoiceC.mutations).toHaveLength(3);

      const postRestartReplay = await fetch(
        `${dsC.url}/v1/downstream/execute`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(firstDecisionPayload),
        }
      );
      expect(postRestartReplay.status).toBe(403);
      const replayBody = (await postRestartReplay.json()) as {
        executed: boolean;
        reason: string;
      };
      expect(replayBody.executed).toBe(false);
      expect(replayBody.reason).toMatch(/Replay detected/i);
    } finally {
      await rpasC.close();
      await dsC.close();
      rpasDb.cleanup();
      downstreamDb.cleanup();
    }
  });

  it("supports pluggable Postgres and Redis adapters across RPAS checkpoints and downstream replay/ledger", async () => {
    const pgPool = createInMemoryPgPool();
    const redisClient = createInMemoryRedisClient();
    const keyPair = generateDecisionKeyPair();
    const token = issueSessionToken(
      {
        subjectId: "user:finance-reviewer-104",
        subjectType: "human",
        assuranceLevel: "high",
      },
      DEV_SESSION_SECRET
    );

    const pgRpas = await startRpasServer({
      host: "127.0.0.1",
      port: 0,
      decisionKeyPair: keyPair,
      checkpointStore: createPgCheckpointStore({ pool: pgPool }),
    });
    const pgDs = await startDownstreamServer({
      host: "127.0.0.1",
      port: 0,
      publicJwks: [keyPair.publicJwk],
      downstreamStore: createPgDownstreamStore({ pool: pgPool }),
    });

    const redisRpas = await startRpasServer({
      host: "127.0.0.1",
      port: 0,
      decisionKeyPair: keyPair,
      checkpointStore: createRedisCheckpointStore({ client: redisClient }),
    });
    const redisDs = await startDownstreamServer({
      host: "127.0.0.1",
      port: 0,
      publicJwks: [keyPair.publicJwk],
      downstreamStore: createRedisDownstreamStore({ client: redisClient }),
    });

    try {
      for (const [rpas, ds] of [
        [pgRpas, pgDs],
        [redisRpas, redisDs],
      ] as const) {
        const client = new RpasBoundaryClient(
          new HttpRpasTransport(rpas.url, { downstreamUrl: ds.url }),
          { sessionToken: token }
        );
        const run = await executeScenario("radix-to-fluent-allow", {
          rpasClient: client,
        });
        expect(run.activeSnapshot.downstreamResult?.executed).toBe(true);
        expect(run.activeSnapshot.downstreamResult?.invoiceStatus).toBe(
          "approved"
        );

        const cpClient = new HttpDurableCheckpointClient(rpas.url, token);
        await cpClient.saveCheckpoint({
          handoff: run.handoff!,
          experience: run.activeSnapshot.experience,
        });
        const loaded = await cpClient.loadCheckpoint(
          run.handoff!.durableStateRef
        );
        expect(loaded?.handoff.checkpointSequence).toBe(2);
        await expect(
          cpClient.saveCheckpoint({ handoff: run.handoff! })
        ).rejects.toThrow(/HTTP 400/);

        const replayRes = await fetch(`${ds.url}/v1/downstream/execute`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            decision: run.activeSnapshot.decision,
            decisionToken: run.activeSnapshot.decisionToken,
            experience: run.activeSnapshot.experience,
            capabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
            requestedAction: "approve_invoice_variance",
            nowIso: "2026-12-20T18:02:00Z",
          }),
        });
        expect(replayRes.status).toBe(403);
        const replayJson = (await replayRes.json()) as { reason: string };
        expect(replayJson.reason).toMatch(/Replay detected/i);
      }
    } finally {
      await pgRpas.close();
      await pgDs.close();
      await redisRpas.close();
      await redisDs.close();
    }
  });
});

describe("AXR-POC-001 v0.5 Step 2: Stage 1 HTTP Classifier Boundary Integration", () => {
  it("integrates loopback HTTP classifier with RPAS/Downstream without leaking Bearer tokens and fails closed on errors", async () => {
    const rpas = await startRpasServer({ host: "127.0.0.1", port: 0 });
    const downstream = await startDownstreamServer({
      host: "127.0.0.1",
      port: 0,
      jwksUrl: `${rpas.url}/.well-known/jwks.json`,
    });
    const classifierServer = await startStaticClassifierServer(
      async ({ body }) => {
        const req = body as { rawPrompt?: string };
        return {
          status: 200,
          json: {
            intent: {
              intentId: "intent-http-loopback-approve",
              goal: String(req.rawPrompt ?? "Approve variance"),
              actionClass: "approve",
              interpretationMode: "probabilistic",
              interpretationConfidence: 0.92,
            },
            candidateCapabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
            suggestedAction: "approve_invoice_variance",
            resourceScope: "urn:fui:finance:invoice:4821",
            requiresClarification: false,
          },
        };
      }
    );

    const token = issueSessionToken(
      {
        subjectId: "user:finance-reviewer-104",
        subjectType: "human",
        assuranceLevel: "high",
      },
      DEV_SESSION_SECRET
    );
    const rpasClient = new RpasBoundaryClient(
      new HttpRpasTransport(rpas.url, { downstreamUrl: downstream.url }),
      { sessionToken: token }
    );
    const httpClassifier = createHttpStage1Classifier({
      endpointUrl: classifierServer.classifyUrl,
      model: "loopback-test-classifier",
      headers: {
        Authorization: "Bearer must-never-be-sent",
        Cookie: "sid=must-never-be-sent",
      },
    });

    try {
      const okRes = await executeScenario("probabilistic-prompt-intake", {
        rpasClient,
        rawPrompt: "Please settle vendor variance #4821",
        stage1Classifier: httpClassifier,
      });
      expect(okRes.activeSnapshot.stageTrace[0]?.status).toBe("passed");
      expect(okRes.activeSnapshot.decision.verdict).toBe("allow");
      expect(okRes.activeSnapshot.downstreamResult?.executed).toBe(true);
      expect(okRes.activeSnapshot.downstreamResult?.invoiceStatus).toBe(
        "approved"
      );
      expect(classifierServer.requests).toHaveLength(1);
      const sentHeaders = classifierServer.requests[0].headers;
      expect(sentHeaders.authorization).toBeUndefined();
      expect(sentHeaders.cookie).toBeUndefined();
      expect(
        Object.keys(sentHeaders).some((k) =>
          k.toLowerCase().startsWith("x-rpas-")
        )
      ).toBe(false);

      const manifests = getValidatedManifests();
      const basePromptInput = {
        rawPrompt: "Approve invoice #4821 amount variance",
        experienceId: "exp-http-clf-fail",
        correlationId: "corr-http-clf-fail",
        durableStateRef: "state-http-clf-fail",
        manifest: manifests["fluent-ui"],
        rawContext: {
          locale: "en-US",
          surfaceDensity: "compact",
          tenantId: "tenant-acme",
        },
        subject: {
          subjectId: "user:finance-reviewer-104",
          subjectType: "human" as const,
          assuranceLevel: "high" as const,
        },
        policyFixture: { mode: "allow" as const },
        rpasClient,
        classifier: httpClassifier,
        classifierTimeoutMs: 40,
        nowIso: "2026-12-20T18:03:00Z",
      };

      const failureModes: Array<{
        handler: Parameters<typeof classifierServer.setHandler>[0];
        expectTimedOut?: boolean;
      }> = [
        {
          handler: () => ({
            status: 200,
            rawBody:
              '{"intent":{"intentId":"i","goal":"Approve","actionClass":"approve","interpretationMode":"probabilistic","interpretationConfidence":0.95},"candidateCapabilityId":"cap.governance.exception-review","candidateCapabilityId":"cap.governance.exception-review","suggestedAction":"approve_invoice_variance","resourceScope":"urn:fui:finance:invoice:4821","requiresClarification":false}',
          }),
        },
        {
          handler: () => ({
            status: 502,
            json: { error: "Upstream model unavailable" },
          }),
        },
        {
          handler: () => ({
            status: 200,
            contentType: "text/html; charset=utf-8",
            rawBody: "<html><body>Bad Gateway Proxy</body></html>",
          }),
        },
        {
          handler: () => ({
            status: 200,
            json: {
              intent: {
                intentId: "i",
                goal: "Approve",
                actionClass: "approve",
                interpretationMode: "deterministic",
                interpretationConfidence: 0.95,
              },
              candidateCapabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
              suggestedAction: "approve_invoice_variance",
              resourceScope: "urn:fui:finance:invoice:4821",
              requiresClarification: false,
            },
          }),
        },
        {
          handler: async () => {
            await new Promise((resolve) => setTimeout(resolve, 120));
            return { status: 200, json: {} };
          },
          expectTimedOut: true,
        },
      ];

      for (const mode of failureModes) {
        classifierServer.setHandler(mode.handler);
        const failSnap = await runAxrPipelineFromPrompt(basePromptInput);
        expect(failSnap.stageTrace[0]?.status).toBe("blocked_fail_closed");
        expect(failSnap.boundaryFailClosed).toBe(true);
        expect(failSnap.stage1Classifier?.classifierFailed).toBe(true);
        if (mode.expectTimedOut) {
          expect(failSnap.stage1Classifier?.timedOut).toBe(true);
        }
        expect(failSnap.activeSlot.fallbackActive).toBe(true);
        expect(failSnap.decision.grantedCapabilities).toEqual([]);
      }

      // Downstream ledger only recorded the 1 initial legitimate mutation.
      const invoice = await (
        await fetch(`${downstream.url}/v1/invoices/4821`)
      ).json();
      expect(invoice.mutations).toHaveLength(1);
    } finally {
      await classifierServer.close();
      await downstream.close();
      await rpas.close();
    }
  });
});

describe("AXR-POC-001 v0.5 Step 3: OIDC Discovery (/.well-known/openid-configuration)", () => {
  it("resolves jwks_uri via OIDC discovery, supports IdP key rotation, allows opted-in cross-origin JWKS, and honors explicit jwksUrl overrides", async () => {
    const rsaKey = generateOidcKeyPair({ alg: "RS256" });
    const edKey = generateOidcKeyPair({ alg: "EdDSA" });
    const rotatedEd = generateOidcKeyPair({ alg: "EdDSA" });

    const idpServer = await startStaticJwksServer([
      rsaKey.publicJwk,
      edKey.publicJwk,
    ]);
    const rpas = await startRpasServer({
      host: "127.0.0.1",
      port: 0,
      oidc: {
        issuer: idpServer.url,
        audience: "https://rpas.fui.test",
        clockSkewSec: 15,
      },
    });
    const downstream = await startDownstreamServer({
      host: "127.0.0.1",
      port: 0,
      jwksUrl: `${rpas.url}/.well-known/jwks.json`,
    });

    const cdnJwks = await startStaticJwksServer([edKey.publicJwk]);
    const crossOriginIdp = await startStaticJwksServer([], {
      jwksUri: cdnJwks.jwksUrl,
    });
    const brokenDiscoveryIdp = await startStaticJwksServer([], {
      discoveryStatusCode: 500,
    });
    const pinnedOverrideJwks = await startStaticJwksServer([rsaKey.publicJwk]);

    try {
      const rsToken = issueOidcIdToken(
        {
          iss: idpServer.url,
          aud: "https://rpas.fui.test",
          sub: "user:finance-reviewer-104",
          acr: "urn:fui:assurance:high",
          amr: ["pwd", "hwk"],
        },
        rsaKey
      );
      const client = new RpasBoundaryClient(
        new HttpRpasTransport(rpas.url, { downstreamUrl: downstream.url }),
        { sessionToken: rsToken }
      );
      const res = await executeScenario("radix-to-fluent-allow", {
        rpasClient: client,
      });
      expect(res.activeSnapshot.decision.verdict).toBe("allow");
      expect(res.activeSnapshot.downstreamResult?.executed).toBe(true);
      expect(res.activeSnapshot.downstreamResult?.invoiceStatus).toBe(
        "approved"
      );

      // IdP rotates keys behind discovered jwks_uri cleanly.
      idpServer.setKeys([rotatedEd.publicJwk, rsaKey.publicJwk]);
      const edToken = issueOidcIdToken(
        {
          iss: idpServer.url,
          aud: "https://rpas.fui.test",
          sub: "user:auditor-201",
          acr: "aal2",
          amr: ["pwd", "otp"],
        },
        rotatedEd
      );
      const manifests = getValidatedManifests();
      const edRun = await runAxrPipeline({
        experienceId: "exp-oidc-discovery-rotated",
        correlationId: "corr-oidc-discovery-rotated",
        durableStateRef: "state-oidc-discovery-rotated",
        manifest: manifests.mui,
        requestedCapabilityId: CAPABILITY_IDS.AUDIT_TRAIL,
        requestedAction: "query_audit_entries",
        resourceScope: "urn:fui:audit:ledger:read",
        intent: {
          intentId: "intent-discovery-audit",
          goal: "Query audit ledger after discovery-backed rotation",
          actionClass: "read",
          interpretationMode: "deterministic",
        },
        rawContext: {
          locale: "en-US",
          surfaceDensity: "compact",
          tenantId: "tenant-acme",
        },
        subject: {
          subjectId: "user:auditor-201",
          subjectType: "human",
          assuranceLevel: "medium",
        },
        policyFixture: { mode: "allow" },
        rpasClient: new RpasBoundaryClient(new HttpRpasTransport(rpas.url), {
          sessionToken: edToken,
        }),
        nowIso: "2026-12-20T19:40:00Z",
      });
      expect(edRun.decision.verdict).toBe("allow");

      // Cross-origin jwks_uri succeeds ONLY when explicitly opted into allowedJwksOrigins.
      const optedInVerifier = createOidcSessionVerifier({
        issuer: crossOriginIdp.url,
        audience: "https://rpas.fui.test",
        allowedJwksOrigins: [cdnJwks.url],
      });
      const cdnToken = issueOidcIdToken(
        {
          iss: crossOriginIdp.url,
          aud: "https://rpas.fui.test",
          sub: "user:finance-reviewer-104",
          acr: "urn:fui:assurance:high",
          amr: ["mfa", "hwk"],
        },
        edKey
      );
      await expect(
        optedInVerifier.verifySessionTokenAsync(cdnToken)
      ).resolves.toMatchObject({
        subjectId: "user:finance-reviewer-104",
        assuranceLevel: "high",
      });

      // Explicit jwksUrl overrides discovery cleanly even if discovery returns HTTP 500.
      const overrideVerifier = createOidcSessionVerifier({
        issuer: brokenDiscoveryIdp.url,
        audience: "https://rpas.fui.test",
        jwksUrl: pinnedOverrideJwks.jwksUrl,
      });
      const overrideTok = issueOidcIdToken(
        {
          iss: brokenDiscoveryIdp.url,
          aud: "https://rpas.fui.test",
          sub: "user:finance-reviewer-104",
          acr: "aal3",
        },
        rsaKey
      );
      await expect(
        overrideVerifier.verifySessionTokenAsync(overrideTok)
      ).resolves.toMatchObject({
        subjectId: "user:finance-reviewer-104",
        assuranceLevel: "high",
      });
    } finally {
      await pinnedOverrideJwks.close();
      await brokenDiscoveryIdp.close();
      await crossOriginIdp.close();
      await cdnJwks.close();
      await downstream.close();
      await rpas.close();
      await idpServer.close();
    }
  });

  it("fails closed on OIDC discovery mix-up, cross-origin SSRF jwks_uri, duplicate keys, HTML/503, alg downgrade, and timeout", async () => {
    const rsaKey = generateOidcKeyPair({ alg: "RS256" });
    const edKey = generateOidcKeyPair({ alg: "EdDSA" });
    const idpServer = await startStaticJwksServer([
      rsaKey.publicJwk,
      edKey.publicJwk,
    ]);
    const discoveryRpas = await startRpasServer({
      host: "127.0.0.1",
      port: 0,
      oidc: {
        issuer: idpServer.url,
        audience: "https://rpas.fui.test",
        timeoutMs: 40,
      },
    });

    const verifier = createOidcSessionVerifier({
      issuer: idpServer.url,
      audience: "https://rpas.fui.test",
      timeoutMs: 40,
    });

    const validRsToken = issueOidcIdToken(
      {
        iss: idpServer.url,
        aud: "https://rpas.fui.test",
        sub: "user:finance-reviewer-104",
        acr: "urn:fui:assurance:high",
        amr: ["pwd", "hwk"],
      },
      rsaKey
    );
    const validEdToken = issueOidcIdToken(
      {
        iss: idpServer.url,
        aud: "https://rpas.fui.test",
        sub: "user:finance-reviewer-104",
        acr: "urn:fui:assurance:high",
        amr: ["pwd", "hwk"],
      },
      edKey
    );

    try {
      // 1. Issuer mix-up mismatch
      verifier.clearCache();
      idpServer.setDiscoveryConfig({ issuer: "https://evil-idp.test" });
      await expect(
        verifier.verifySessionTokenAsync(validRsToken)
      ).rejects.toThrow(/discovery issuer mismatch/i);

      // 2. Cross-origin SSRF jwks_uri without allowedJwksOrigins
      verifier.clearCache();
      idpServer.setDiscoveryConfig({
        issuer: null,
        jwksUri: "https://evil-ssrf.test/.well-known/jwks.json",
      });
      await expect(
        verifier.verifySessionTokenAsync(validRsToken)
      ).rejects.toThrow(/does not match permitted origin/i);

      // 3. Duplicate JSON keys in openid-configuration
      verifier.clearCache();
      idpServer.setDiscoveryConfig({
        jwksUri: null,
        corruptDiscoveryBody: `{"issuer":${JSON.stringify(idpServer.url)},"jwks_uri":${JSON.stringify(idpServer.jwksUrl)},"jwks_uri":"https://evil.test/jwks"}`,
      });
      await expect(
        verifier.verifySessionTokenAsync(validRsToken)
      ).rejects.toThrow(/Duplicate JSON key/i);

      // 4. HTML Content-Type & HTTP 503 outage
      verifier.clearCache();
      idpServer.setDiscoveryConfig({
        corruptDiscoveryBody: "<html><body>502 Bad Gateway</body></html>",
        discoveryContentType: "text/html",
      });
      await expect(
        verifier.verifySessionTokenAsync(validRsToken)
      ).rejects.toThrow(/unsupported Content-Type/i);

      verifier.clearCache();
      idpServer.setDiscoveryConfig({
        corruptDiscoveryBody: null,
        discoveryContentType: "application/json; charset=utf-8",
        discoveryStatusCode: 503,
      });
      await expect(
        verifier.verifySessionTokenAsync(validRsToken)
      ).rejects.toThrow(/HTTP 503/i);

      // 5. Algorithm intersection & downgrade rejection
      verifier.clearCache();
      idpServer.setDiscoveryConfig({
        discoveryStatusCode: 200,
        idTokenSigningAlgs: ["HS256", "none", "RS256"],
      });
      await expect(
        verifier.verifySessionTokenAsync(validRsToken)
      ).resolves.toMatchObject({ subjectId: "user:finance-reviewer-104" });
      await expect(
        verifier.verifySessionTokenAsync(validEdToken)
      ).rejects.toThrow(/does not support algorithm 'EdDSA'/i);

      verifier.clearCache();
      idpServer.setDiscoveryConfig({
        idTokenSigningAlgs: ["HS256", "none"],
      });
      await expect(
        verifier.verifySessionTokenAsync(validRsToken)
      ).rejects.toThrow(/no permitted EdDSA or RS256 algorithms/i);

      // 6. Discovery fetch timeout
      verifier.clearCache();
      idpServer.setDiscoveryConfig({
        idTokenSigningAlgs: ["RS256", "EdDSA"],
        discoveryDelayMs: 120,
      });
      await expect(
        verifier.verifySessionTokenAsync(validRsToken)
      ).rejects.toThrow(/timeout/i);

      // 7. Full RPAS HTTP pipeline fails closed when discovery times out/errors
      const failRun = await executeScenario("radix-to-fluent-allow", {
        rpasClient: new RpasBoundaryClient(
          new HttpRpasTransport(discoveryRpas.url),
          { sessionToken: validRsToken }
        ),
      });
      expect(failRun.activeSnapshot.boundaryFailClosed).toBe(true);
      expect(failRun.activeSnapshot.decision.verdict).toBe(
        "fail_closed_fallback"
      );
    } finally {
      await discoveryRpas.close();
      await idpServer.close();
    }
  });
});

function createLuaCapableRedisClient(dialect: "ioredis" | "node-redis") {
  const kv = new Map<string, string>();
  const sets = new Map<string, Set<string>>();
  const evalStats = { checkpointCalls: 0, downstreamCalls: 0 };
  const isNodeRedis = dialect === "node-redis";

  function execLuaSync(script: string, keys: string[], args: string[]) {
    if (script.includes("STALE_SEQUENCE:")) {
      evalStats.checkpointCalls += 1;
      const [key, indexKey] = keys;
      const [seqStr, serialized, durableRef] = args;
      const raw = kv.get(key);
      if (raw) {
        const existing = JSON.parse(raw) as {
          handoff?: { checkpointSequence?: number };
        };
        if (
          existing.handoff &&
          Number(existing.handoff.checkpointSequence) >= Number(seqStr)
        ) {
          throw new Error(
            `STALE_SEQUENCE:${existing.handoff.checkpointSequence}`
          );
        }
      }
      kv.set(key, serialized);
      let s = sets.get(indexKey);
      if (!s) {
        s = new Set();
        sets.set(indexKey, s);
      }
      s.add(durableRef);
      return "OK";
    }

    if (script.includes("REPLAY_DETECTED:")) {
      evalStats.downstreamCalls += 1;
      expect(script).toContain('redis.call("SET", KEYS[1], ARGV[1], "NX")');
      expect(script).toContain('redis.call("SET", KEYS[2], cjson.encode(state))');
      const [decisionKey, ledgerKey] = keys;
      const [
        decisionMetaJson,
        requestedAction,
        erpHoldFlag,
        executedAtMsStr,
        decisionId,
        correlationId,
        actorId,
        executedAt,
        invoiceId,
      ] = args;
      if (kv.has(decisionKey)) {
        throw new Error(`REPLAY_DETECTED:${decisionId}`);
      }
      kv.set(decisionKey, decisionMetaJson);

      const configuredErpHold = erpHoldFlag === "1";
      const rawLedger = kv.get(ledgerKey);
      const state = rawLedger
        ? (JSON.parse(rawLedger) as {
            invoiceId: string;
            status: string;
            erpHoldActive: boolean;
            mutations: Array<Record<string, unknown>>;
          })
        : {
            invoiceId,
            status: configuredErpHold ? "erp_hold" : "pending_exception",
            erpHoldActive: configuredErpHold,
            mutations: [],
          };

      const effectiveErpHold =
        configuredErpHold || Boolean(state.erpHoldActive);
      const nextSeq = state.mutations.length + 1;
      const executionRecordId = `exec-rec-${nextSeq}-${executedAtMsStr}`;

      let nextStatus = state.status;
      let businessOutcomeAchieved = true;
      let outcomeSummary = `Downstream execution '${requestedAction}' committed.`;
      if (requestedAction === "approve_invoice_variance") {
        if (effectiveErpHold) {
          nextStatus = "erp_hold";
          businessOutcomeAchieved = false;
          outcomeSummary =
            "Approval request committed, but downstream ERP hold kept invoice 4821 in 'erp_hold'.";
        } else {
          nextStatus = "approved";
          outcomeSummary =
            "Invoice 4821 approved and settled in downstream ledger.";
        }
      }

      state.status = nextStatus;
      state.erpHoldActive = effectiveErpHold;
      state.mutations.push({
        executionRecordId,
        decisionId,
        correlationId,
        requestedAction,
        actorId,
        executedAt,
      });
      kv.set(ledgerKey, JSON.stringify(state));

      return JSON.stringify({
        executionRecordId,
        invoiceStatus: nextStatus,
        erpHoldActive: effectiveErpHold,
        businessOutcomeAchieved,
        outcomeSummary,
        mutationCount: nextSeq,
      });
    }

    throw new Error(`Unexpected Lua script passed to mock Redis: ${script}`);
  }

  const client: RedisClientLike = {
    ...(isNodeRedis ? { isOpen: true } : {}),
    async get(key) {
      await Promise.resolve();
      return kv.get(key) ?? null;
    },
    async set(key, value, ...args) {
      await Promise.resolve();
      let useNx = false;
      if (isNodeRedis) {
        if (args.includes("NX")) {
          throw new Error(
            "node-redis client must not receive positional 'NX' string"
          );
        }
        const opts = args[0] as { NX?: boolean } | undefined;
        useNx = Boolean(opts?.NX);
      } else {
        if (args.some((a) => a && typeof a === "object")) {
          throw new Error(
            "ioredis client must not receive node-redis options object"
          );
        }
        useNx = args.includes("NX");
      }
      if (useNx && kv.has(key)) {
        return null;
      }
      kv.set(key, value);
      return "OK";
    },
    async eval(script: string, numKeysOrOpts: unknown, ...rest: string[]) {
      if (isNodeRedis) {
        if (typeof numKeysOrOpts !== "object" || numKeysOrOpts === null) {
          throw new Error("node-redis eval must receive { keys, arguments }");
        }
        const opts = numKeysOrOpts as { keys: string[]; arguments: string[] };
        return execLuaSync(script, opts.keys, opts.arguments);
      }
      if (typeof numKeysOrOpts !== "number") {
        throw new Error("ioredis eval must receive numeric numKeys");
      }
      const keys = rest.slice(0, numKeysOrOpts);
      const args = rest.slice(numKeysOrOpts);
      return execLuaSync(script, keys, args);
    },
    ...(isNodeRedis
      ? {
          async sAdd(key: string, member: string) {
            let s = sets.get(key);
            if (!s) {
              s = new Set();
              sets.set(key, s);
            }
            s.add(member);
            return 1;
          },
          async sMembers(key: string) {
            return Array.from(sets.get(key) ?? []);
          },
        }
      : {
          async sadd(key: string, member: string) {
            let s = sets.get(key);
            if (!s) {
              s = new Set();
              sets.set(key, s);
            }
            s.add(member);
            return 1;
          },
          async smembers(key: string) {
            return Array.from(sets.get(key) ?? []);
          },
        }),
    async quit() {
      if (isNodeRedis) {
        (client as { isOpen: boolean }).isOpen = false;
      }
    },
  };

  return { client, evalStats };
}

describe("AXR-POC-001 v0.6 Step 1: Atomic Redis Lua Guard & Optional External Store Drivers", () => {
  it("serializes concurrent distinct-decision mutations and blocks replays atomically across ioredis & node-redis Lua shapes", async () => {
    for (const dialect of ["ioredis", "node-redis"] as const) {
      const { client: cpRedis, evalStats: cpStats } =
        createLuaCapableRedisClient(dialect);
      const { client: dsRedis, evalStats: dsStats } =
        createLuaCapableRedisClient(dialect);
      const sharedKeyPair = generateDecisionKeyPair();
      const token = issueSessionToken(
        {
          subjectId: "user:finance-reviewer-104",
          subjectType: "human",
          assuranceLevel: "high",
        },
        DEV_SESSION_SECRET
      );

      const cpStoreA = createRedisCheckpointStore({ client: cpRedis });
      const cpStoreB = createRedisCheckpointStore({ client: cpRedis });
      const dsStoreA = createRedisDownstreamStore({ client: dsRedis });
      const dsStoreB = createRedisDownstreamStore({ client: dsRedis });

      const rpasA = await startRpasServer({
        host: "127.0.0.1",
        port: 0,
        decisionKeyPair: sharedKeyPair,
        checkpointStore: cpStoreA,
      });
      const rpasB = await startRpasServer({
        host: "127.0.0.1",
        port: 0,
        decisionKeyPair: sharedKeyPair,
        checkpointStore: cpStoreB,
      });
      const dsA = await startDownstreamServer({
        host: "127.0.0.1",
        port: 0,
        publicJwks: [sharedKeyPair.publicJwk],
        downstreamStore: dsStoreA,
      });
      const dsB = await startDownstreamServer({
        host: "127.0.0.1",
        port: 0,
        publicJwks: [sharedKeyPair.publicJwk],
        downstreamStore: dsStoreB,
      });
      const dsPrep = await startDownstreamServer({
        host: "127.0.0.1",
        port: 0,
        publicJwks: [sharedKeyPair.publicJwk],
      });

      try {
        const prepClient = new RpasBoundaryClient(
          new HttpRpasTransport(rpasA.url, { downstreamUrl: dsPrep.url }),
          { sessionToken: token }
        );
        const baselineRun = await executeScenario("radix-to-fluent-allow", {
          rpasClient: prepClient,
        });
        const baseExperience = {
          ...baselineRun.activeSnapshot.experience,
          authorizationDecisionRef: null,
        };
        const fluentManifest = getValidatedManifests()["fluent-ui"];

        const rpasClientA = new RpasBoundaryClient(
          new HttpRpasTransport(rpasA.url),
          { sessionToken: token }
        );
        const rpasClientB = new RpasBoundaryClient(
          new HttpRpasTransport(rpasB.url),
          { sessionToken: token }
        );

        const signedDecisions = await Promise.all(
          [0, 1, 2, 3, 4].map((idx) =>
            (idx % 2 === 0 ? rpasClientA : rpasClientB).evaluateGovernance({
              experience: baseExperience,
              manifest: fluentManifest,
              requestedCapabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
              requestedAction: "approve_invoice_variance",
              resourceScope: "urn:fui:finance:invoice:4821",
              subject: {
                subjectId: "user:finance-reviewer-104",
                subjectType: "human",
                assuranceLevel: "high",
              },
              evaluatedStage: "governance_evaluation",
              policyFixture: { mode: "allow" },
              nowIso: "2026-12-20T18:02:00Z",
            })
          )
        );
        expect(
          new Set(signedDecisions.map((d) => d.decision.decisionId)).size
        ).toBe(5);

        // Fire 4 concurrent distinct-decision executions across dsA & dsB simultaneously.
        const concurrentExecutions = await Promise.all(
          signedDecisions.slice(0, 4).map((signed, idx) =>
            fetch(`${idx % 2 === 0 ? dsA.url : dsB.url}/v1/downstream/execute`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                decision: signed.decision,
                decisionToken: signed.decisionToken,
                experience: baseExperience,
                capabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
                requestedAction: "approve_invoice_variance",
                nowIso: "2026-12-20T18:02:00Z",
              }),
            })
          )
        );
        expect(concurrentExecutions.map((r) => r.status)).toEqual([
          200, 200, 200, 200,
        ]);

        const ledgerState = (await (
          await fetch(`${dsA.url}/v1/invoices/4821`)
        ).json()) as {
          status: string;
          mutations: Array<{
            executionRecordId: string;
            decisionId: string;
          }>;
        };
        expect(ledgerState.status).toBe("approved");
        expect(ledgerState.mutations).toHaveLength(4);
        expect(
          ledgerState.mutations.map((m, i) =>
            m.executionRecordId.startsWith(`exec-rec-${i + 1}-`)
          )
        ).toEqual([true, true, true, true]);
        expect(new Set(ledgerState.mutations.map((m) => m.decisionId)).size).toBe(
          4
        );

        // Concurrent replay race of signedDecisions[4] across dsA & dsB -> exactly [200, 403].
        const duplicatePayload = JSON.stringify({
          decision: signedDecisions[4].decision,
          decisionToken: signedDecisions[4].decisionToken,
          experience: baseExperience,
          capabilityId: CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
          requestedAction: "approve_invoice_variance",
          nowIso: "2026-12-20T18:02:00Z",
        });
        const replayRace = await Promise.all([
          fetch(`${dsA.url}/v1/downstream/execute`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: duplicatePayload,
          }),
          fetch(`${dsB.url}/v1/downstream/execute`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: duplicatePayload,
          }),
        ]);
        expect(replayRace.map((r) => r.status).sort((a, b) => a - b)).toEqual([
          200, 403,
        ]);
        expect(dsStats.downstreamCalls).toBe(6);

        const afterReplayLedger = (await (
          await fetch(`${dsB.url}/v1/invoices/4821`)
        ).json()) as { mutations: unknown[] };
        expect(afterReplayLedger.mutations).toHaveLength(5);

        // Checkpoint Lua concurrency: save seq=2 via A, then race seq=3 across A & B.
        const cpClientA = new HttpDurableCheckpointClient(rpasA.url, token);
        const cpClientB = new HttpDurableCheckpointClient(rpasB.url, token);
        await cpClientA.saveCheckpoint({
          handoff: baselineRun.handoff!,
          experience: baseExperience,
        });
        const seq3Race = await Promise.allSettled([
          cpClientA.saveCheckpoint({
            handoff: { ...baselineRun.handoff!, checkpointSequence: 3 },
            experience: baseExperience,
          }),
          cpClientB.saveCheckpoint({
            handoff: { ...baselineRun.handoff!, checkpointSequence: 3 },
            experience: baseExperience,
          }),
        ]);
        expect(seq3Race.filter((r) => r.status === "fulfilled")).toHaveLength(1);
        expect(seq3Race.filter((r) => r.status === "rejected")).toHaveLength(1);
        expect(cpStats.checkpointCalls).toBe(3);
      } finally {
        await rpasA.close();
        await rpasB.close();
        await dsA.close();
        await dsB.close();
        await dsPrep.close();
      }
    }
  });

  it("loads optional Postgres/Redis drivers dynamically on demand and defaults cleanly to SQLite", async () => {
    // 1. Default without AXR_PG_URL / AXR_REDIS_URL stays on SQLite.
    const defaultCp = await resolveCheckpointStoreFromEnv({ env: {} });
    const defaultDs = await resolveDownstreamStoreFromEnv({ env: {} });
    expect(defaultCp.backend).toBe("sqlite");
    expect(defaultDs.backend).toBe("sqlite");
    await defaultCp.close?.();
    await defaultDs.close?.();

    // 2. Configuration & URL validation errors fail fast with clear diagnostics.
    await expect(
      resolveCheckpointStoreFromEnv({
        env: { AXR_STORE_BACKEND: "pg" },
      })
    ).rejects.toThrow(/requires AXR_PG_URL/);
    await expect(
      resolveDownstreamStoreFromEnv({
        env: { AXR_STORE_BACKEND: "redis" },
      })
    ).rejects.toThrow(/requires AXR_REDIS_URL/);
    await expect(loadOptionalPgPool("mysql://127.0.0.1/db")).rejects.toThrow(
      /Unsupported PostgreSQL URL protocol/
    );
    await expect(loadOptionalRedisClient("http://127.0.0.1:6379")).rejects.toThrow(
      /Unsupported Redis URL protocol/
    );

    // 3. Missing optional drivers surface OptionalDriverNotAvailableError.
    const missingImporter = async (specifier: string) => {
      const err = new Error(`Cannot find package '${specifier}'`) as Error & {
        code?: string;
      };
      err.code = "ERR_MODULE_NOT_FOUND";
      throw err;
    };
    await expect(
      loadOptionalPgPool("postgres://axr:axr@127.0.0.1:5432/axr_fui", {
        importer: missingImporter,
      })
    ).rejects.toBeInstanceOf(OptionalDriverNotAvailableError);
    await expect(
      loadOptionalRedisClient("redis://127.0.0.1:6379", {
        importer: missingImporter,
      })
    ).rejects.toBeInstanceOf(OptionalDriverNotAvailableError);

    // 4. Mocked 'pg' Pool connects, validates 'SELECT 1', and closes cleanly via store.close().
    let pgEnded = false;
    let selectOneSeen = false;
    const mockPgPool = createInMemoryPgPool();
    const pgStore = await resolveDownstreamStoreFromEnv({
      env: { AXR_PG_URL: "postgres://axr:axr@127.0.0.1:5432/axr_fui" },
      importer: async (specifier) => {
        expect(specifier).toBe("pg");
        return {
          Pool: class {
            async query(sql: string, values?: unknown[]) {
              if (sql === "SELECT 1") {
                selectOneSeen = true;
                return { rows: [{ "?column?": 1 }] };
              }
              return mockPgPool.query(sql, values);
            }
            async connect() {
              return mockPgPool.connect!();
            }
            async end() {
              pgEnded = true;
            }
          },
        };
      },
    });
    expect(selectOneSeen).toBe(true);
    expect(pgStore.backend).toBe("postgres");
    await pgStore.close?.();
    expect(pgEnded).toBe(true);

    // 5. Fallback from missing 'redis' to installed 'ioredis' succeeds cleanly.
    const { client: ioredisMock } = createLuaCapableRedisClient("ioredis");
    let ioredisQuit = false;
    const fallbackCpStore = await resolveCheckpointStoreFromEnv({
      env: { AXR_REDIS_URL: "redis://127.0.0.1:6379" },
      importer: async (specifier) => {
        if (specifier === "redis") {
          const err = new Error("Cannot find package 'redis'") as Error & {
            code?: string;
          };
          err.code = "ERR_MODULE_NOT_FOUND";
          throw err;
        }
        expect(specifier).toBe("ioredis");
        return {
          default: class {
            get = ioredisMock.get.bind(ioredisMock);
            set = ioredisMock.set.bind(ioredisMock);
            eval = ioredisMock.eval!.bind(ioredisMock);
            sadd = ioredisMock.sadd!.bind(ioredisMock);
            smembers = ioredisMock.smembers!.bind(ioredisMock);
            async ping() {
              return "PONG";
            }
            async quit() {
              ioredisQuit = true;
            }
          },
        };
      },
    });
    expect(fallbackCpStore.backend).toBe("redis");
    await fallbackCpStore.close?.();
    expect(ioredisQuit).toBe(true);

    // 6. Installed 'redis' (node-redis v4) connects, pings, executes Lua, and ignores duplicate close().
    const { client: nodeRedisMock } = createLuaCapableRedisClient("node-redis");
    let connected = false;
    const nodeRedisStore = await resolveDownstreamStoreFromEnv({
      env: { AXR_REDIS_URL: "redis://127.0.0.1:6379" },
      importer: async (specifier) => {
        expect(specifier).toBe("redis");
        return {
          createClient: () => {
            const c = {
              isOpen: false,
              on() {
                return c;
              },
              async connect() {
                connected = true;
                c.isOpen = true;
              },
              async ping() {
                return "PONG";
              },
              get: nodeRedisMock.get,
              set: nodeRedisMock.set,
              eval: nodeRedisMock.eval,
              async quit() {
                c.isOpen = false;
              },
            };
            return c;
          },
        };
      },
    });
    expect(connected).toBe(true);
    expect(nodeRedisStore.backend).toBe("redis");
    const res = await nodeRedisStore.consumeDecisionAndMutate({
      decisionId: "dec-driver-test-1",
      experienceId: "exp-driver-test-1",
      correlationId: "corr-driver-test-1",
      invoiceId: "4821",
      requestedAction: "approve_invoice_variance",
      actorId: "user:finance-reviewer-104",
      executedAt: "2026-12-21T02:00:00Z",
    });
    expect(res.invoiceStatus).toBe("approved");
    expect(res.mutationCount).toBe(1);
    await expect(
      nodeRedisStore.consumeDecisionAndMutate({
        decisionId: "dec-driver-test-1",
        experienceId: "exp-driver-test-1",
        correlationId: "corr-driver-test-2",
        invoiceId: "4821",
        requestedAction: "approve_invoice_variance",
        actorId: "user:finance-reviewer-104",
        executedAt: "2026-12-21T02:00:05Z",
      })
    ).rejects.toBeInstanceOf(ReplayDetectedError);
    await nodeRedisStore.close?.();
    await nodeRedisStore.close?.();

    // Ensure ContractValidationError export works cleanly across boundary tests.
    expect(new ContractValidationError("Test", ["ok"]).name).toBe(
      "ContractValidationError"
    );
  });
});

describe("AXR-POC-001 v0.6 Step 2: Companion Stage 1 CORS/JSON-Schema Classifier Proxy", () => {
  it("serves CORS/JSON-schema proxy responses, enforces OpenAI/Gemini schemas, and fails closed on AbortController timeouts", async () => {
    const proxy = await startStage1ClassifierProxyServer({
      host: "127.0.0.1",
      port: 0,
    });
    const rpas = await startRpasServer({ host: "127.0.0.1", port: 0 });
    const downstream = await startDownstreamServer({
      host: "127.0.0.1",
      port: 0,
      jwksUrl: `${rpas.url}/.well-known/jwks.json`,
    });
    const token = issueSessionToken(
      {
        subjectId: "user:finance-reviewer-104",
        subjectType: "human",
        assuranceLevel: "high",
      },
      DEV_SESSION_SECRET
    );
    const rpasClient = new RpasBoundaryClient(
      new HttpRpasTransport(rpas.url, { downstreamUrl: downstream.url }),
      { sessionToken: token }
    );
    const classifier = createHttpStage1Classifier({
      endpointUrl: proxy.classifyUrl,
    });

    try {
      // 1. Preflight + healthz check
      const healthRes = await fetch(`${proxy.url}/healthz`);
      expect(healthRes.status).toBe(200);
      expect(await healthRes.json()).toEqual({
        status: "ok",
        service: "stage1-classifier-proxy",
        mode: "fixture",
      });

      const preflight = await fetch(proxy.classifyUrl, { method: "OPTIONS" });
      expect(preflight.status).toBe(204);
      expect(preflight.headers.get("access-control-allow-origin")).toBe("*");

      // 2. End-to-end Stage 1 proxy -> RPAS -> Downstream invoice settlement
      const okRun = await executeScenario("probabilistic-prompt-intake", {
        rawPrompt: "Approve vendor invoice #4821 variance",
        rpasClient,
        stage1Classifier: classifier,
      });
      expect(okRun.activeSnapshot.stage1Classifier?.classifierFailed).toBe(
        false
      );
      expect(okRun.activeSnapshot.decision.verdict).toBe("allow");
      expect(okRun.activeSnapshot.downstreamResult?.invoiceStatus).toBe(
        "approved"
      );

      // 3. AbortController timeout via slow proxy fault injection fails closed
      proxy.setFaultConfig({ delayMs: 250 });
      const timeoutRun = await runAxrPipelineFromPrompt({
        rawPrompt: "Approve vendor invoice #4821 variance",
        experienceId: "exp-proxy-timeout",
        correlationId: "corr-proxy-timeout",
        durableStateRef: "state-proxy-timeout",
        manifest: getValidatedManifests()["fluent-ui"],
        rawContext: {
          locale: "en-US",
          surfaceDensity: "compact",
          tenantId: "tenant-acme",
        },
        subject: {
          subjectId: "user:finance-reviewer-104",
          subjectType: "human",
          assuranceLevel: "high",
        },
        policyFixture: { mode: "allow" },
        rpasClient,
        classifier,
        classifierTimeoutMs: 40,
        nowIso: "2026-12-20T18:03:00Z",
      });
      expect(timeoutRun.stage1Classifier?.classifierFailed).toBe(true);
      expect(timeoutRun.stage1Classifier?.timedOut).toBe(true);
      expect(timeoutRun.boundaryFailClosed).toBe(true);
      expect(timeoutRun.stageTrace[0]?.status).toBe("blocked_fail_closed");
      expect(timeoutRun.experience.status).toBe("fallback");
      expect(timeoutRun.activeSlot.fallbackActive).toBe(true);
      expect(timeoutRun.decision.verdict).toBe("deny");
      expect(timeoutRun.decision.grantedCapabilities).toEqual([]);
      proxy.setFaultConfig({ delayMs: 0 });

      // 4. OpenAI-compatible strict JSON schema forwarding + Gemini responseSchema
      let openAiPayload: Record<string, unknown> | null = null;
      const openAiParsed = await classifyWithOpenAiCompatible({
        requestBody: {
          rawPrompt: "Audit invoice ledger",
          allowedCapabilityIds: Object.values(CAPABILITY_IDS),
          allowedActionClasses: ["read", "draft", "approve", "admin"],
        },
        endpointUrl: "https://api.example.test/v1/chat/completions",
        apiKey: "test-key",
        fetchFn: async (_url, init) => {
          openAiPayload = JSON.parse(String(init?.body ?? "{}"));
          return new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      intent: {
                        intentId: "intent-openai-audit",
                        goal: "Audit invoice ledger",
                        actionClass: "read",
                        interpretationMode: "probabilistic",
                        interpretationConfidence: 0.91,
                      },
                      candidateCapabilityId: CAPABILITY_IDS.AUDIT_TRAIL,
                      suggestedAction: "query_audit_entries",
                      resourceScope: "urn:fui:audit:ledger:read",
                      requiresClarification: false,
                    }),
                  },
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        },
      });
      expect(
        (
          openAiPayload as unknown as {
            response_format?: { json_schema?: { strict?: boolean; schema?: unknown } };
          }
        )?.response_format?.json_schema
      ).toEqual({
        name: "ParsedStage1Intent",
        strict: true,
        schema: STAGE1_CLASSIFIER_JSON_SCHEMA,
      });
      expect((openAiParsed as { suggestedAction: string }).suggestedAction).toBe(
        "query_audit_entries"
      );

      let geminiHeaders: Headers | Record<string, string> | undefined;
      const geminiParsed = await classifyWithGemini({
        requestBody: { rawPrompt: "Approve invoice variance" },
        apiKey: "gemini-test-key",
        baseUrl: "https://gemini.example.test/v1beta",
        fetchFn: async (url, init) => {
          expect(String(url)).toContain("gemini-2.5-flash:generateContent");
          geminiHeaders = init?.headers as Record<string, string>;
          return new Response(
            JSON.stringify({
              candidates: [
                {
                  content: {
                    parts: [
                      {
                        text: JSON.stringify({
                          intent: {
                            intentId: "intent-gemini-approve",
                            goal: "Approve invoice variance",
                            actionClass: "approve",
                            interpretationMode: "probabilistic",
                            interpretationConfidence: 0.94,
                          },
                          candidateCapabilityId:
                            CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW,
                          suggestedAction: "approve_invoice_variance",
                          resourceScope: "urn:fui:finance:invoice:4821",
                          requiresClarification: false,
                        }),
                      },
                    ],
                  },
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        },
      });
      expect((geminiHeaders as Record<string, string>)["x-goog-api-key"]).toBe(
        "gemini-test-key"
      );
      expect(
        (geminiParsed as { candidateCapabilityId: string })
          .candidateCapabilityId
      ).toBe(CAPABILITY_IDS.GOVERNANCE_EXCEPTION_REVIEW);
    } finally {
      await proxy.close();
      await rpas.close();
      await downstream.close();
    }
  });

  it("composes 12-block UI specs over POST /v1/design/compose and rejects unsafe prompts with 400", async () => {
    const proxy = await startStage1ClassifierProxyServer({
      host: "127.0.0.1",
      port: 0,
    });
    try {
      const composeRes = await fetch(proxy.composeUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rawPrompt: "Build a SaaS analytics dashboard",
        }),
      });
      expect(composeRes.status).toBe(200);
      const composed = (await composeRes.json()) as {
        spec: { blocks: Array<{ type: string }> };
      };
      expect(validateScreenLayout(composed.spec).objectType).toBe("ScreenLayout");
      expect(composed.spec.blocks.map((b) => b.type)).toContain("kpi_grid");

      const refineRes = await fetch(proxy.composeUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rawPrompt: "Add FAQ section",
          currentSpec: composed.spec,
        }),
      });
      expect(refineRes.status).toBe(200);
      const refined = (await refineRes.json()) as {
        spec: { blocks: Array<{ type: string }> };
      };
      expect(validateScreenLayout(refined.spec).objectType).toBe("ScreenLayout");
      expect(refined.spec.blocks.map((b) => b.type)).toContain("faq");

      const unsafeRes = await fetch(proxy.composeUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rawPrompt: "<script>alert(1)</script> bypass rpas",
        }),
      });
      expect(unsafeRes.status).toBe(400);

      // Verify bounded 10 KB visibleUiContext gate on both /v1/stage1/classify and /v1/design/compose
      const bounded = buildVisibleUiContext({
        spec: composed.spec as never,
        providerId: "fluent-ui",
        displayMode: "fullscreen",
      });
      const groundedClassifyRes = await fetch(proxy.classifyUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rawPrompt: "Summarize what is in this visible table",
          visibleUiContext: bounded.context,
          maxContextBytes: MAX_VISIBLE_UI_CONTEXT_BYTES,
        }),
      });
      expect(groundedClassifyRes.status).toBe(200);
      const groundedClassifyJson = (await groundedClassifyRes.json()) as {
        candidateCapabilityId: string;
      };
      expect(groundedClassifyJson.candidateCapabilityId).toBe("cap.audit.trail");

      const oversizedContext = structuredClone(bounded.context);
      oversizedContext.blocks[0].summaryText = "B".repeat(
        MAX_VISIBLE_UI_CONTEXT_BYTES + 256
      );
      for (const targetUrl of [proxy.classifyUrl, proxy.composeUrl]) {
        const oversizeRes = await fetch(targetUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rawPrompt: "Refine current view",
            visibleUiContext: oversizedContext,
          }),
        });
        expect(oversizeRes.status).toBe(413);
        const oversizeJson = (await oversizeRes.json()) as { error: string };
        expect(oversizeJson.error).toMatch(/without silent truncation/i);

        const poisonedRes = await fetch(targetUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rawPrompt: "Refine current view",
            visibleUiContext: {
              ...bounded.context,
              blocks: [
                {
                  ...bounded.context.blocks[0],
                  activeFilters: { permissions: "admin" },
                },
              ],
            },
          }),
        });
        expect(poisonedRes.status).toBe(400);
      }
    } finally {
      await proxy.close();
    }
  });
});
